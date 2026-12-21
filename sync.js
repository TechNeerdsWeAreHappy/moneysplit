// Wi-Fi sync with the Budget Split Mac app. Loaded first: SyncMeta is used by script.js and
// tracker.js to remember when each record changed; SyncClient (started at the end of the page)
// talks to the Mac. The data format and merge rules live in the Mac app (SyncDoc.swift).
(function () {
  var META_KEY = "tracker-sync-v1";
  var CFG_KEY = "sync-config";

  // ---------- change stamps ----------

  function emptyMeta() { return { stamps: {}, tombs: {}, resets: { earnings: 0, card: 0, full: 0 } }; }
  var meta;
  try { meta = JSON.parse(localStorage.getItem(META_KEY)); } catch (e) {}
  if (!meta || typeof meta !== "object") meta = emptyMeta();
  meta.stamps = meta.stamps || {};
  meta.tombs = meta.tombs || {};
  meta.resets = meta.resets || { earnings: 0, card: 0, full: 0 };

  var rev = 0, applying = false, override = null, changeListeners = [];

  window.SyncMeta = {
    get: function () { return meta; },
    set: function (m) { meta = m; this.save(); },
    save: function () { try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch (e) {} },
    now: function () { return override != null ? override : Date.now(); },
    /// Changes made inside fn are dated `stamp` (used when a week closes).
    withStamp: function (stamp, fn) { var old = override; override = stamp; try { fn(); } finally { override = old; } },
    isApplying: function () { return applying; },
    applying: function (fn) { applying = true; try { fn(); } finally { applying = false; } },
    touch: function (key) {
      if (applying) return;
      meta.stamps[key] = this.now();
      delete meta.tombs[key];
    },
    tomb: function (key) {
      if (applying) return;
      delete meta.stamps[key];
      meta.tombs[key] = this.now();
    },
    /// Something the user changed: count it and let sync know.
    changed: function () {
      rev++;
      if (!applying) changeListeners.forEach(function (fn) { fn(); });
    },
    rev: function () { return rev; },
    onLocalChange: function (fn) { changeListeners.push(fn); }
  };

  // ---------- client ----------

  var cfg = {};
  try { cfg = JSON.parse(localStorage.getItem(CFG_KEY)) || {}; } catch (e) {}
  function saveCfg() { try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch (e) {} }

  var busy = false, timer = null, debounce = null, statusListeners = [];

  function deviceName() {
    var ua = navigator.userAgent;
    if (/iPhone/.test(ua)) return "iPhone";
    if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "iPad";
    if (/Macintosh/.test(ua)) return "Browser on this Mac";
    if (/Android/.test(ua)) return "Android phone";
    return "Browser";
  }

  function cleanHost(text) {
    return String(text || "").trim().replace(/^https?:\/\//i, "").replace(/\/.*$/, "").replace(/:\d+$/, "");
  }
  function cleanCode(text) { return String(text || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); }

  function request(host, code, path, body) {
    var ctl = window.AbortController ? new AbortController() : null;
    var t = setTimeout(function () { if (ctl) ctl.abort(); }, 8000);
    return fetch("https://" + host + ":8723" + path, {
      method: body ? "POST" : "GET",
      headers: body ? { "Authorization": "Bearer " + code, "Content-Type": "application/json" } : { "Authorization": "Bearer " + code },
      body: body ? JSON.stringify(body) : undefined,
      signal: ctl ? ctl.signal : undefined,
      cache: "no-store"
    }).then(function (res) {
      clearTimeout(t);
      if (res.status === 401) throw new Error("code");
      if (!res.ok) throw new Error("status " + res.status);
      return res.json();
    }, function (e) { clearTimeout(t); throw new Error("reach"); });
  }

  function explain(e) {
    if (e.message === "code") return "The pairing code is wrong. Check it in Budget Split on the Mac, under Settings → Sync.";
    if (e.message === "reach") return "Can't reach the laptop. Budget Split needs to be open on it with sync on, you need to be on the same Wi-Fi, and the certificate needs to be installed and trusted.";
    return "Sync didn't work (" + e.message + ").";
  }

  /// opts.replace: this device's data becomes everyone's. opts.adopt: take the laptop's data.
  function syncNow(opts) {
    opts = opts || {};
    if (!cfg.host || !window.Tracker) return Promise.resolve();
    if (busy) return Promise.resolve();
    busy = true;
    notify();
    var attempt = 0;
    function once() {
      var before = SyncMeta.rev();
      var doc = window.Tracker.exportDoc();
      return request(cfg.host, cfg.code, "/sync", {
        device: deviceName(),
        epoch: opts.adopt ? null : cfg.epoch || null,
        replace: !!opts.replace,
        doc: doc
      }).then(function (res) {
        // Something changed here while we waited: send again so it isn't lost.
        if (SyncMeta.rev() !== before && attempt++ < 3 && !opts.replace) return once();
        window.Tracker.applyDoc(res.doc);
        cfg.epoch = res.epoch;
        cfg.name = res.name || cfg.name;
        cfg.last = Date.now();
        cfg.error = null;
        saveCfg();
      });
    }
    return once().catch(function (e) {
      cfg.error = explain(e);
      saveCfg();
      throw e;
    }).finally(function () { busy = false; notify(); });
  }

  function quiet() { return syncNow().catch(function () {}); }

  function notify() { statusListeners.forEach(function (fn) { fn(); }); }

  window.SyncClient = {
    config: function () { return cfg; },
    busy: function () { return busy; },
    onStatus: function (fn) { statusListeners.push(fn); },
    /// Checks the address and code without changing anything.
    test: function (host, code) {
      return request(cleanHost(host), cleanCode(code), "/hello").catch(function (e) { throw new Error(explain(e)); });
    },
    /// First sync with a laptop. keep: "laptop" or "here".
    pair: function (host, code, keep) {
      cfg = { host: cleanHost(host), code: cleanCode(code), epoch: null };
      saveCfg();
      return syncNow(keep === "here" ? { replace: true } : { adopt: true }).catch(function (e) {
        cfg = {};
        saveCfg();
        throw new Error(explain(e));
      });
    },
    syncNow: function () { return syncNow().catch(function () {}); },
    disconnect: function () { cfg = {}; saveCfg(); notify(); },
    start: function () {
      if (cfg.host) setTimeout(quiet, 400);
      document.addEventListener("visibilitychange", function () {
        if (document.visibilityState === "visible") quiet();
      });
      window.addEventListener("online", quiet);
      SyncMeta.onLocalChange(function () {
        if (!cfg.host) return;
        clearTimeout(debounce);
        debounce = setTimeout(quiet, 1500);
      });
      timer = setInterval(function () {
        if (cfg.host && document.visibilityState === "visible") quiet();
      }, 30000);
    }
  };
})();
