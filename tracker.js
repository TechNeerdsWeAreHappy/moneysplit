// Week tracker: chores you get paid for, planned spending, a balance you can pay out,
// and the Home page stats. Mirrors the Swift app's TrackerStore. Talks to the budget
// calculator (script.js) through window.BudgetSplit.
(function () {
  var KEY = "tracker-v1";
  var KEYS_ALL = ["budget-split-v3", "tracker-v1", "appearance", "homeShowsWholeWeek"];
  var B = window.BudgetSplit;
  var DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  var PERIODS = ["day", "week", "month", "year", "life"];
  var PERIOD_TITLE = { day: "Today", week: "This week", month: "This month", year: "This year", life: "Life" };
  var PERIOD_TAG = { day: "Day", week: "Week", month: "Month", year: "Year", life: "Life" };
  var $ = function (id) { return document.getElementById(id); };

  // ---------- small DOM helpers (text always goes in as text, never as HTML) ----------

  function h(tag, attrs) {
    var el = document.createElement(tag);
    setAttrs(el, attrs);
    appendKids(el, Array.prototype.slice.call(arguments, 2));
    return el;
  }
  function s(tag, attrs) {
    var el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    setAttrs(el, attrs);
    appendKids(el, Array.prototype.slice.call(arguments, 2));
    return el;
  }
  function setAttrs(el, attrs) {
    if (!attrs) return;
    Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === "class") el.setAttribute("class", v);
      else if (k === "text") el.textContent = v;
      else if (k === "style") el.style.cssText = v;
      else if (k.indexOf("on") === 0) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    });
  }
  function appendKids(el, kids) {
    kids.forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      if (Array.isArray(c)) appendKids(el, c);
      else el.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
  }
  function icon(path, size) {
    return s("svg", { width: size || 18, height: size || 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
      "stroke-width": "1.8", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" },
      s("path", { d: path }));
  }
  var ICON = {
    gear: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
    check: "M5 12.5l4.5 4.5L19 7.5",
    pencil: "M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4",
    cross: "M6 6l12 12M18 6L6 18",
    plus: "M12 5v14M5 12h14",
    down: "M6 9l6 6 6-6",
    up: "M6 15l6-6 6 6",
    repeat: "M17 2l4 4-4 4M3 11V10a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v1a4 4 0 0 1-4 4H3",
    undo: "M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11",
    target: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12.5a.5.5 0 1 0 0-1 .5.5 0 0 0 0 1z"
  };
  function color(i) { return "var(--c" + ((i % 8) + 1) + ")"; }
  function money(n) { return B.withUnit(B.fmt(n)); }

  // ---------- dates (weeks start on Monday, local time) ----------

  function ymd(d) {
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function parseYmd(str) { var p = str.split("-").map(Number); return new Date(p[0], p[1] - 1, p[2]); }
  function addDays(d, n) { var c = new Date(d.getFullYear(), d.getMonth(), d.getDate()); c.setDate(c.getDate() + n); return c; }
  function mondayOf(d) { return addDays(d, -((d.getDay() + 6) % 7)); }
  function todayIndex() { return (new Date().getDay() + 6) % 7; }
  function isoWeek(str) {
    var d = parseYmd(str);
    var t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    t.setUTCDate(t.getUTCDate() + 3 - ((t.getUTCDay() + 6) % 7));
    var jan4 = new Date(Date.UTC(t.getUTCFullYear(), 0, 4));
    return 1 + Math.round(((t - jan4) / 864e5 - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7);
  }

  // ---------- data ----------

  // Ids are uppercase UUIDs, the same kind the Mac app uses, so records match up when syncing.
  function newId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID().toUpperCase();
    var b = new Uint8Array(16);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(b); else for (var i = 0; i < 16; i++) b[i] = Math.random() * 256 | 0;
    b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
    return uuidFromBytes(b);
  }
  function uuidFromBytes(b) {
    var hex = Array.prototype.map.call(b, function (x) { return (x < 16 ? "0" : "") + x.toString(16); }).join("").toUpperCase();
    return hex.slice(0, 8) + "-" + hex.slice(8, 12) + "-" + hex.slice(12, 16) + "-" + hex.slice(16, 20) + "-" + hex.slice(20);
  }
  /// A UUID made from a string: two devices closing the same week give its records the same id.
  /// Must match SyncIDs.derived in the Mac app.
  function derivedId(text) {
    var bytes = new TextEncoder().encode(text), out = new Uint8Array(16);
    for (var i = 0; i < 4; i++) {
      var h = (2166136261 ^ Math.imul(i, 0x9E3779B9)) >>> 0;
      for (var j = 0; j < bytes.length; j++) { h ^= bytes[j]; h = Math.imul(h, 16777619) >>> 0; }
      out[i * 4] = h >>> 24; out[i * 4 + 1] = (h >>> 16) & 255; out[i * 4 + 2] = (h >>> 8) & 255; out[i * 4 + 3] = h & 255;
    }
    out[6] = (out[6] & 0x0f) | 0x80; out[8] = (out[8] & 0x3f) | 0x80;
    return uuidFromBytes(out);
  }
  var UUID_RE = /^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/;
  function swiftNumber(n) { return Number.isInteger(n) ? n.toFixed(1) : String(n); }

  function emptyData() {
    return { chores: [], spends: [], history: [], weekStart: ymd(mondayOf(new Date())), carriedBalance: 0, payouts: [], log: [], card: [], goal: null, goals: [], pots: [], potMoves: [], regulars: [], balanceModel: 2 };
  }

  function load() {
    var d = emptyData();
    try {
      var saved = JSON.parse(localStorage.getItem(KEY));
      if (saved && typeof saved === "object") {
        var num = function (v) { v = Number(v); return isFinite(v) && v >= 0 ? v : 0; };
        var day = function (v) { v = Math.round(Number(v)); return v >= 0 && v <= 6 ? v : 0; };
        if (Array.isArray(saved.chores)) d.chores = saved.chores.map(function (c) {
          var r = { id: String(c.id || newId()), day: day(c.day), name: String(c.name || "").slice(0, 60), pay: num(c.pay), done: c.done === true, paid: c.paid === true };
          if (c.group) r.group = String(c.group);
          return r;
        });
        if (Array.isArray(saved.spends)) d.spends = saved.spends.map(function (x) {
          return { id: String(x.id || newId()), day: day(x.day), name: String(x.name || "").slice(0, 60), amount: num(x.amount), category: String(x.category || "") };
        });
        if (Array.isArray(saved.history)) d.history = saved.history.filter(function (r) { return r && typeof r.start === "string"; });
        if (typeof saved.weekStart === "string" && /^\d{4}-\d{2}-\d{2}$/.test(saved.weekStart)) d.weekStart = saved.weekStart;
        d.carriedBalance = num(saved.carriedBalance);
        if (Array.isArray(saved.payouts)) d.payouts = saved.payouts.filter(function (p) { return p && typeof p.date === "string"; })
          .map(function (p) { return { id: p.id ? String(p.id) : derivedId("payout|" + Date.parse(p.date) + "|" + swiftNumber(num(p.amount))), date: p.date, amount: num(p.amount) }; });
        d.balanceModel = saved.balanceModel;
        if (Array.isArray(saved.card)) {
          d.card = saved.card.filter(function (t) { return t && typeof t.date === "string" && /^(payout|purchase|deposit|adjustment)$/.test(t.kind) && isFinite(Number(t.amount)); })
            .map(function (t) { return { id: String(t.id || newId()), date: t.date, kind: t.kind, name: String(t.name || "").slice(0, 60), amount: Number(t.amount), category: String(t.category || "") }; });
        }
        if (saved.goal && num(saved.goal.target) > 0) {
          d.goal = { name: String(saved.goal.name || "").slice(0, 40), target: num(saved.goal.target) };
        }
        if (Array.isArray(saved.goals)) {
          d.goals = saved.goals.filter(function (g) { return g && PERIODS.indexOf(g.period) >= 0; }).map(function (g) {
            return { id: String(g.id || newId()), text: String(g.text || "").slice(0, 120), period: g.period, repeats: g.repeats === true && g.period !== "life",
              done: typeof g.done === "string" ? g.done : null, created: Number(g.created) || Date.now(), reward: num(g.reward) };
          });
        }
        if (Array.isArray(saved.pots)) {
          d.pots = saved.pots.filter(function (x) { return x && x.id && num(x.target) > 0; }).map(function (x) {
            return { id: String(x.id), name: String(x.name || "").slice(0, 40), target: num(x.target), created: Number(x.created) || Date.now() };
          });
        }
        if (Array.isArray(saved.potMoves)) {
          d.potMoves = saved.potMoves.filter(function (x) { return x && x.id && x.pot && typeof x.date === "string" && isFinite(Number(x.amount)); }).map(function (x) {
            return { id: String(x.id), date: x.date, pot: String(x.pot), amount: Number(x.amount) };
          });
        }
        if (Array.isArray(saved.regulars)) {
          d.regulars = saved.regulars.filter(function (x) { return x && x.id && (x.every === "week" || x.every === "month"); }).map(function (x) {
            return { id: String(x.id), name: String(x.name || "").slice(0, 60), amount: num(x.amount), moneyIn: x.moneyIn === true,
              category: String(x.category || ""), every: x.every, day: Math.round(Number(x.day)) || 0, start: Number(x.start) || Date.now() };
          });
        }
        if (Array.isArray(saved.log)) {
          d.log = saved.log.filter(function (e) { return e && typeof e.date === "string" && /^(chore|spend|goal)$/.test(e.kind); })
            .map(function (e) {
              var r = { id: String(e.id || newId()), date: e.date, kind: e.kind, name: String(e.name || ""), amount: num(e.amount), choreId: e.choreId || null };
              if (e.goalId) r.goalId = e.goalId;
              if (e.category) r.category = String(e.category);
              return r;
            });
        } else {
          // Data from before the calendar: log what is ticked now on its planned day (never in the future).
          d.log = d.chores.filter(function (c) { return c.done; }).map(function (c) {
            var planned = addDays(parseYmd(d.weekStart), c.day); planned.setHours(12);
            return { id: newId(), date: new Date(Math.min(planned, Date.now())).toISOString(), kind: "chore", name: c.name, amount: c.pay, choreId: c.id };
          });
        }
      }
    } catch (e) {}
    migrate(d);
    return d;
  }

  /// Older saves: short ids become UUIDs, and the balance starts coming from the log.
  function migrate(d) {
    var map = {};
    function fix(x) {
      if (UUID_RE.test(x.id)) return;
      var id = newId(); map[x.id] = id; x.id = id;
    }
    d.chores.forEach(fix); d.spends.forEach(fix); d.log.forEach(fix); d.card.forEach(fix); d.goals.forEach(fix);
    d.log.forEach(function (e) { if (e.choreId && map[e.choreId]) e.choreId = map[e.choreId]; });
    if (d.balanceModel !== 2) {
      var owed = d.carriedBalance + sum(d.chores, function (c) { return c.done && !c.paid ? c.pay : 0; });
      var fromLog = sum(d.log, function (e) { return e.kind === "chore" ? e.amount : 0; }) - sum(d.payouts, function (p) { return p.amount; });
      d.carriedBalance = owed - fromLog;
      d.balanceModel = 2;
      if (Object.keys(map).length || owed !== 0 || d.payouts.length) d.migrated = true;
    }
  }

  var data = load();
  var ui = { day: null, showAll: false };
  try { ui.showAll = localStorage.getItem("homeShowsWholeWeek") === "1"; } catch (e) {}

  // What was last saved, to see which records a change touched.
  var snapshot = JSON.parse(JSON.stringify(data));

  var LISTS = { chores: "id", spends: "id", log: "id", payouts: "id", card: "id", history: "start", goals: "id", pots: "id", potMoves: "id", regulars: "id" };
  function stampChanges() {
    Object.keys(LISTS).forEach(function (kind) {
      var key = LISTS[kind], before = {};
      (snapshot[kind] || []).forEach(function (x) { before[x[key]] = JSON.stringify(x); });
      var seen = {};
      data[kind].forEach(function (x) {
        var k = x[key]; seen[k] = true;
        if (before[k] !== JSON.stringify(x)) SyncMeta.touch(kind + "/" + k);
      });
      Object.keys(before).forEach(function (k) { if (!seen[k]) SyncMeta.tomb(kind + "/" + k); });
    });
    if (snapshot.weekStart !== data.weekStart) SyncMeta.touch("week");
    if (snapshot.carriedBalance !== data.carriedBalance) SyncMeta.touch("adjust");
    if (JSON.stringify(snapshot.goal) !== JSON.stringify(data.goal)) SyncMeta.touch("goal");
  }

  function save() {
    if (!SyncMeta.isApplying()) stampChanges();
    snapshot = JSON.parse(JSON.stringify(data));
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {}
    SyncMeta.save();
    SyncMeta.changed();
  }
  if (data.migrated) { delete data.migrated; SyncMeta.touch("adjust"); save(); }

  // ---------- totals ----------

  function sum(list, f) { return list.reduce(function (a, x) { return a + f(x); }, 0); }
  function choresOn(d) { return data.chores.filter(function (c) { return c.day === d; }); }
  function spendsOn(d) { return data.spends.filter(function (x) { return x.day === d; }); }
  function ordered() {
    return data.chores.map(function (c, i) { return [c, i]; })
      .sort(function (a, b) { return a[0].day - b[0].day || a[1] - b[1]; })
      .map(function (p) { return p[0]; });
  }
  function possible() { return sum(data.chores, function (c) { return c.pay; }); }
  function earned() { return sum(data.chores, function (c) { return c.done ? c.pay : 0; }); }
  function doneCount() { return data.chores.filter(function (c) { return c.done; }).length; }
  function spent() { var t = todayIndex(); return sum(data.spends, function (x) { return x.day <= t ? x.amount : 0; }); }
  /// Adds to the balance: a chore done or a goal with a reward.
  function earns(e) { return e.kind === "chore" || e.kind === "goal"; }
  /// What you have earned and not been paid yet: every chore and goal reward in the log minus every payout.
  /// Worked out from the log, so devices that sync can't lose or double money.
  function balance() {
    return data.carriedBalance + sum(data.log, function (e) { return earns(e) ? e.amount : 0; })
      - sum(data.payouts, function (p) { return p.amount; });
  }
  /// A reward already covered by a payout: unticking its goal doesn't take the money back.
  function paidOut(e) { return e.amount > 0 && data.payouts.some(function (p) { return p.date >= e.date; }); }

  function lastWeek() {
    var last = data.history[data.history.length - 1];
    return last && last.start === ymd(addDays(parseYmd(data.weekStart), -7)) ? last : null;
  }

  function savingsSeries() {
    var shown = data.history.slice(-11);
    var hidden = sum(data.history.slice(0, data.history.length - shown.length), function (r) { return r.saved || 0; });
    var total = hidden;
    var points = shown.map(function (r) { total += r.saved || 0; return { week: isoWeek(r.start), total: total }; });
    points.push({ week: isoWeek(data.weekStart), total: total + earned() * B.savingsRate() });
    return points;
  }

  // ---------- actions ----------

  function rollOverIfNeeded() {
    migrateLegacyGoal();
    runRegulars();
    var mondayDate = mondayOf(new Date()), monday = ymd(mondayDate);
    if (monday <= data.weekStart) return false;
    // Changes made while closing the week are dated to the start of the new week, so a chore
    // ticked early on Monday on another device still wins.
    SyncMeta.withStamp(mondayDate.getTime(), function () { closeWeek(monday); save(); });
    return true;
  }
  function closeWeek(monday) {
    data.history.push({
      start: data.weekStart, earned: earned(), spent: sum(data.spends, function (x) { return x.amount; }),
      done: doneCount(), total: data.chores.length, saved: earned() * B.savingsRate()
    });
    data.history = data.history.slice(-104);
    // Planned spending becomes part of the record, on the day it was for.
    data.spends.forEach(function (x) {
      var day = addDays(parseYmd(data.weekStart), x.day); day.setHours(12);
      // Same id on every device that closes this week.
      data.log.push({ id: derivedId("spend|" + data.weekStart + "|" + x.id), date: day.toISOString(), kind: "spend", name: x.name, amount: x.amount, choreId: null, category: x.category || "" });
    });
    data.chores.forEach(function (c) { c.done = false; c.paid = false; });
    data.weekStart = monday;
  }

  function change(fn) { fn(); save(); render(); }

  function toggle(id) {
    change(function () { data.chores.forEach(function (c) { if (c.id === id) { c.done = !c.done; logDone(c, !c.done); } }); });
  }
  // Ticking adds a calendar entry for now; unticking removes this week's latest one for that chore.
  // A chore already paid out this week keeps its entry, and ticking it again doesn't pay it twice.
  function logDone(c, wasDone) {
    if (c.paid) return;
    if (c.done && !wasDone) {
      data.log.push({ id: newId(), date: new Date().toISOString(), kind: "chore", name: c.name, amount: c.pay, choreId: c.id });
    } else if (!c.done && wasDone) {
      var weekStart = parseYmd(data.weekStart);
      for (var i = data.log.length - 1; i >= 0; i--) {
        if (data.log[i].choreId === c.id && new Date(data.log[i].date) >= weekStart) { data.log.splice(i, 1); break; }
      }
    }
  }
  function payOut() {
    var amount = balance();
    if (amount <= 0) return;
    if (!window.confirm("Pay out " + money(amount) + "?\n\nThe balance goes back to 0. Chores you tick off after this add to it again.")) return;
    change(function () {
      data.payouts.push({ id: newId(), date: new Date().toISOString(), amount: amount });
      data.card.push({ id: newId(), date: new Date().toISOString(), kind: "payout", name: "Chore payout", amount: amount, category: "" });
      data.chores.forEach(function (c) { if (c.done) c.paid = true; });
    });
  }
  function resetChores() {
    if (!window.confirm("Untick all chores?\n\nEvery chore becomes not done, so you can do the list again. Money you have earned stays in To be paid.")) return;
    change(function () {
      data.chores.forEach(function (c) { c.done = false; c.paid = false; });
    });
  }
  function resetEarnings() {
    if (!window.confirm("Reset earnings?\n\nClears the balance, the payout log, the calendar, this week's ticks and past weeks' stats. Your chores, spending plan, card and budget split stay.")) return false;
    SyncMeta.get().resets.earnings = Date.now();
    change(function () {
      data.carriedBalance = 0;
      data.payouts = [];
      data.history = [];
      data.log = [];
      data.chores.forEach(function (c) { c.done = false; c.paid = false; });
    });
    return true;
  }
  function fullReset() {
    if (!window.confirm("Full reset?\n\nThis clears everything: your split and income, all chores and spending, the balance, payouts and past weeks. It cannot be undone.")) return;
    KEYS_ALL.forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} });
    // Tell synced devices: everything older than now is gone, and the fresh defaults are newest.
    var now = Date.now();
    SyncMeta.set({ stamps: { budget: now, week: now, adjust: now, goal: now }, tombs: {}, resets: { earnings: now, card: now, full: now } });
    location.hash = "#home";
    location.reload();
  }
  // ---------- goals: for the day, week, month, year and life ----------

  /// Which day, week, month or year a date falls in, as text: "2026-12-22", the week's Monday
  /// "2026-12-21", "2026-12", "2026", or "life". Must match TrackerStore.periodKey in the Swift app.
  function periodKey(period, d) {
    d = d || new Date();
    if (period === "day") return ymd(d);
    if (period === "week") return ymd(mondayOf(d));
    if (period === "month") return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
    if (period === "year") return String(d.getFullYear()).padStart(4, "0");
    return "life";
  }
  /// Ticked off in the period we are in now.
  function goalDone(g) { return g.done === periodKey(g.period); }
  /// A one-off goal finished in an earlier period: it moves to "Done earlier".
  function doneEarlier(g) { return !g.repeats && !!g.done && !goalDone(g); }
  /// What to work on now. One-off goals not done yet carry over until they are.
  function goalsFor(period) { return data.goals.filter(function (g) { return g.period === period && !doneEarlier(g); }); }
  function currentGoals() { return PERIODS.reduce(function (all, p) { return all.concat(goalsFor(p)); }, []); }
  function goalsDoneEarlier() {
    return data.goals.filter(doneEarlier).sort(function (a, b) { return a.done < b.done ? 1 : a.done > b.done ? -1 : b.created - a.created; });
  }
  /// Same id on every device that ticks this goal in this period. Must match TrackerStore.goalLogID.
  function goalLogId(goalId, key) { return derivedId("goal|" + goalId + "|" + key); }
  /// Crosses a goal off (it shows on the calendar that day), or takes the tick back, also for a goal in "Done earlier".
  function toggleGoal(id) {
    change(function () {
      var g = data.goals.filter(function (x) { return x.id === id; })[0];
      if (!g) return;
      if (g.done && (goalDone(g) || doneEarlier(g))) {
        var logId = goalLogId(g.id, g.done), at = -1;
        for (var i = data.log.length - 1; i >= 0; i--) { if (data.log[i].id === logId) { at = i; break; } }
        if (at < 0) for (var j = data.log.length - 1; j >= 0; j--) { if (data.log[j].goalId === g.id) { at = j; break; } }
        if (at >= 0 && !paidOut(data.log[at])) data.log.splice(at, 1);
        g.done = null;
      } else {
        var key = periodKey(g.period), entryId = goalLogId(g.id, key);
        g.done = key;
        // Ticked again after a payout kept the entry: it's still there, and pays only once.
        if (!data.log.some(function (e) { return e.id === entryId; })) {
          data.log.push({ id: entryId, date: new Date().toISOString(), kind: "goal", name: g.text, amount: g.reward || 0, choreId: null, goalId: g.id });
        }
      }
    });
  }
  function removeGoal(id) { change(function () { data.goals = data.goals.filter(function (g) { return g.id !== id; }); }); }
  /// "Mon 21 Dec", "Week 51", "November 2026", "2025": when a goal was done.
  function periodLabel(period, key) {
    if (!key) return "";
    if (period === "day") return parseYmd(key).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
    if (period === "week") return "Week " + isoWeek(key);
    if (period === "month") return parseYmd(key + "-01").toLocaleDateString(undefined, { month: "long", year: "numeric" });
    return key === "life" ? "Life" : key;
  }

  function removeChore(id) { change(function () { data.chores = data.chores.filter(function (c) { return c.id !== id; }); }); }

  // ---------- chores on several days: one chore per day, sharing a group ----------

  function groupOf(c) {
    return data.chores.filter(function (x) { return c.group ? x.group === c.group : x.id === c.id; });
  }
  function daysOf(c) {
    var seen = {};
    groupOf(c).forEach(function (x) { seen[x.day] = true; });
    return Object.keys(seen).map(Number).sort();
  }
  /// "Every day", "Mo, We, Fr": for a chore on several days, null otherwise.
  function daysNote(c) {
    if (!c.group) return null;
    var days = daysOf(c);
    if (days.length < 2) return null;
    return days.length === 7 ? "Every day" : days.map(function (d) { return DAYS[d].slice(0, 2); }).join(", ");
  }
  function setGroup(c, g) { if (g) c.group = g; else delete c.group; }
  /// Changes a chore's name, pay and tick, keeping the calendar and balance right.
  function updateChore(c, name, pay, done) {
    var was = c.done, oldPay = c.pay;
    c.name = name; c.pay = pay; c.done = done;
    logDone(c, was);
    // Changing what a ticked, unpaid chore pays changes what it earned this week.
    if (c.done && was && !c.paid && oldPay !== pay) {
      for (var i = data.log.length - 1; i >= 0; i--) {
        if (data.log[i].choreId === c.id && new Date(data.log[i].date) >= parseYmd(data.weekStart)) { data.log[i].amount = pay; break; }
      }
    }
  }
  /// Saves a chore on the chosen days. Name and pay change on every day; done only on the one being
  /// edited, which keeps its id (and ticks) when it moves day. Days no longer chosen lose their copy.
  /// Mirrors TrackerStore.saveChore.
  function saveChore(id, name, pay, done, days) {
    if (!days.length) return;
    var c = data.chores.filter(function (x) { return x.id === id; })[0];
    var members = c ? groupOf(c) : [];
    var group = days.length > 1 ? ((c && c.group) || newId()) : null;
    var covered = {}, remove = {};
    if (c) {
      var taken = {};
      members.forEach(function (m) { if (m.id !== c.id) taken[m.day] = true; });
      var day = days.indexOf(c.day) >= 0 ? c.day : days.filter(function (d) { return !taken[d]; })[0];
      if (day === undefined) remove[c.id] = true;
      else { c.day = day; setGroup(c, group); updateChore(c, name, pay, done); covered[day] = true; }
    }
    members.forEach(function (m) {
      if (c && m.id === c.id) return;
      if (days.indexOf(m.day) >= 0 && !covered[m.day]) { covered[m.day] = true; setGroup(m, group); updateChore(m, name, pay, m.done); }
      else remove[m.id] = true;
    });
    days.forEach(function (d) {
      if (covered[d]) return;
      var n = { id: newId(), day: d, name: name, pay: pay, done: false, paid: false };
      setGroup(n, group);
      data.chores.push(n);
    });
    data.chores = data.chores.filter(function (x) { return !remove[x.id]; });
  }

  // ---------- savings goals: money set aside on the card ----------

  function saved(potId) { return sum(data.potMoves, function (x) { return x.pot === potId ? x.amount : 0; }); }
  function setAside() { return sum(data.pots, function (p) { return Math.max(saved(p.id), 0); }); }
  function freeMoney() { return cardBalance() - setAside(); }
  function potLeft(p) { return Math.max(p.target - Math.max(saved(p.id), 0), 0); }
  function weeksToGo(p) {
    var left = potLeft(p), week = possible();
    return left > 0 && week > 0 ? Math.ceil(left / week) : null;
  }
  function deletePot(id) {
    data.pots = data.pots.filter(function (p) { return p.id !== id; });
    data.potMoves = data.potMoves.filter(function (x) { return x.pot !== id; });
  }
  /// The single savings goal from before becomes one of the list, with the card balance (up to the
  /// target) set aside for it. Same ids as the Mac app, so both devices agree.
  function migrateLegacyGoal() {
    var g = data.goal;
    if (!g) return;
    var id = derivedId("pot|legacy|" + g.name + "|" + swiftNumber(g.target));
    if (g.target > 0 && !data.pots.some(function (p) { return p.id === id; })) {
      data.pots.push({ id: id, name: g.name, target: g.target, created: Date.now() });
      var amount = Math.min(Math.max(cardBalance(), 0), g.target);
      if (amount > 0) data.potMoves.push({ id: derivedId("potmove|legacy|" + id), date: new Date().toISOString(), pot: id, amount: amount });
    }
    data.goal = null;
    save();
  }

  // ---------- regular payments: added to the card on their day ----------

  /// Same id on every device that adds this payment for this day. Must match TrackerStore.regularID.
  function regularId(id, day) { return derivedId("regular|" + id + "|" + ymd(day)); }
  function isPaymentDay(r, d) {
    if (r.every === "week") return (d.getDay() + 6) % 7 === r.day;
    var last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    return d.getDate() === Math.min(r.day, last);
  }
  /// Days the payment is due from `from` through `through`, never before it started.
  function paymentDays(r, from, through) {
    var out = [], first = startOfDay(from), started = startOfDay(new Date(r.start)), last = startOfDay(through);
    for (var day = first > started ? first : started; day <= last; day = addDays(day, 1)) if (isPaymentDay(r, day)) out.push(day);
    return out;
  }
  function nextPaymentDay(r) {
    var tomorrow = addDays(startOfDay(new Date()), 1), started = startOfDay(new Date(r.start));
    return paymentDays(r, tomorrow > started ? tomorrow : started, addDays(tomorrow, 62))[0] || null;
  }
  /// Adds every payment that is due (up to 90 days back) and not on the card yet. A payment deleted
  /// from the statement isn't added again, and nothing comes back from before a reset.
  function runRegulars(now) {
    if (!data.regulars.length) return false;
    now = now || new Date();
    var today = startOfDay(now), meta = SyncMeta.get();
    var floor = Math.max(meta.resets.card || 0, meta.resets.full || 0), have = {}, added = false;
    data.card.forEach(function (t) { have[t.id] = true; });
    data.regulars.forEach(function (r) {
      if (!(r.amount > 0)) return;
      paymentDays(r, addDays(today, -90), today).forEach(function (day) {
        var id = regularId(r.id, day);
        if (have[id] || meta.tombs["card/" + id]) return;
        // Dated to the day it was due (not to now), so a deletion on another device always wins.
        var stamp = Math.max(day.getTime(), r.start);
        if (stamp < floor) return;
        var at = new Date(day.getTime()); at.setHours(6);
        SyncMeta.withStamp(stamp, function () {
          data.card.push({ id: id, date: at.toISOString(), kind: r.moneyIn ? "deposit" : "purchase", name: r.name,
            amount: r.moneyIn ? r.amount : -r.amount, category: r.moneyIn ? "" : r.category });
          save();
        });
        have[id] = true; added = true;
      });
    });
    if (added) { data.card.sort(function (a, b) { return a.date < b.date ? -1 : 1; }); save(); }
    return added;
  }
  /// "Every Monday", "Every month on the 15th", "Every month on the last day".
  function ordinal(n) {
    var t = n % 100, u = n % 10;
    return n + (t >= 11 && t <= 13 ? "th" : u === 1 ? "st" : u === 2 ? "nd" : u === 3 ? "rd" : "th");
  }
  function regularSchedule(r) {
    if (r.every === "week") return "Every " + DAYS[r.day];
    return r.day >= 31 ? "Every month on the last day" : "Every month on the " + ordinal(r.day);
  }
  function removeSpend(id) { change(function () { data.spends = data.spends.filter(function (x) { return x.id !== id; }); }); }

  // ---------- shared pieces ----------

  function pageHead(caption, title, extra) {
    return h("div", { class: "page-head" },
      h("div", null, h("span", { class: "cap", text: caption }), h("h1", { text: title })),
      extra || null);
  }

  function checkRow(c, dayLabel, note) {
    return h("button", {
      type: "button", class: "check-row" + (c.done ? " done" : ""), "data-key": "chk-" + c.id + (dayLabel ? "-d" : ""),
      "aria-pressed": String(c.done),
      "aria-label": c.name + (dayLabel ? ", " + DAYS[c.day] : "") + ", pays " + money(c.pay),
      onclick: function () { toggle(c.id); }
    },
      h("span", { class: "tick" }, c.done ? icon(ICON.check, 13) : null),
      dayLabel ? h("span", { class: "day-tag", text: dayLabel }) : null,
      note ? h("span", { class: "name with-note" }, h("span", { text: c.name }), h("span", { class: "muted small row-note" }, icon(ICON.repeat, 11), note))
        : h("span", { class: "name", text: c.name }),
      h("span", { class: "pay", text: "+" + money(c.pay) }));
  }

  function goalRow(g, tag) {
    var done = goalDone(g);
    return h("button", {
      type: "button", class: "check-row goal-row" + (done ? " done" : ""), "data-key": "goal-" + g.id + (tag ? "-h" : ""),
      "aria-pressed": String(done), "aria-label": g.text + (tag ? ", " + PERIOD_TITLE[g.period] : "") + (g.repeats ? ", every " + g.period : "") + (g.reward > 0 ? ", pays " + money(g.reward) : ""),
      onclick: function () { toggleGoal(g.id); }
    },
      h("span", { class: "tick" }, done ? icon(ICON.check, 13) : null),
      tag ? h("span", { class: "day-tag goal-tag", text: PERIOD_TAG[g.period] }) : null,
      h("span", { class: "name", text: g.text }),
      g.repeats ? h("span", { class: "muted goal-rep", title: "Every " + g.period }, icon(ICON.repeat, 14)) : null,
      g.reward > 0 ? h("span", { class: "pay", text: "+" + money(g.reward) }) : null);
  }

  // ---------- Home ----------

  function renderHome() {
    var root = $("view-home");
    var settingsBtn = h("button", { type: "button", class: "icon-btn round", "aria-label": "Settings", "data-key": "settings",
      onclick: openSettings }, icon(ICON.gear, 20));
    var kids = [pageHead("Week " + isoWeek(data.weekStart), "This week", settingsBtn)];

    if (!data.chores.length && !data.spends.length) {
      kids.push(h("div", { class: "card empty" },
        h("h2", { text: "Plan your week" }),
        h("p", { class: "sub", text: "Add the chores you get paid for, like taking out the trash on Monday, and anything you plan to spend. Your stats show up here." }),
        h("a", { class: "btn", href: "#week", text: "Open week plan" })));
      if (balance() > 0 || data.payouts.length) kids.push(balanceCard());
      kids.push(homeSplitWarning(), homeGoals());
    } else {
      kids.push(balanceCard(), homeSplitWarning(), ringSection(), checklist(), homeGoals(), statTiles(), perDayChart(), tasksDone(), comparison(), savingsChart());
    }
    kids.push(h("a", { class: "btn solid block", href: "#split", text: "Open calculator" }));
    replace(root, kids);
  }

  function balanceCard() {
    var bal = balance();
    var last = data.payouts[data.payouts.length - 1];
    var lastText = last
      ? "Last paid out " + money(last.amount) + " · " + new Date(last.date).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })
      : "Tick off chores to fill it up.";
    var anyTicked = data.chores.some(function (c) { return c.done; });
    return h("section", { class: "card balance", "aria-label": "Balance" },
      h("div", { class: "bal-main" },
        h("span", { class: "muted small-15", text: "To be paid" }),
        h("div", { class: "bal-amt", text: money(bal) }),
        h("span", { class: "muted small", text: lastText })),
      h("div", { class: "bal-actions" },
        h("button", { type: "button", class: "btn solid", "data-key": "payout", disabled: bal <= 0, onclick: payOut, text: "Pay out" }),
        h("button", { type: "button", class: "btn", "data-key": "reset-chores", disabled: !anyTicked, onclick: resetChores, text: "Reset chores" })));
  }

  function ringSection() {
    var list = ordered(), total = possible(), C = 2 * Math.PI * 66, start = 0;
    var segs = [];
    list.forEach(function (c, i) {
      var len = total > 0 ? (c.pay / total) * C : 0;
      if (len > 0) segs.push(s("circle", { cx: 78, cy: 78, r: 66, fill: "none", "stroke-width": 14,
        stroke: c.done ? color(i) : "var(--track)", "stroke-dasharray": Math.max(len - 3, 0.5) + " " + C, "stroke-dashoffset": -start }));
      start += len;
    });
    var ring = h("div", { class: "ring", role: "img", "aria-label": money(earned()) + " of " + money(total) + " earned from chores" },
      s("svg", { width: 156, height: 156, viewBox: "0 0 156 156", "aria-hidden": "true" },
        s("circle", { cx: 78, cy: 78, r: 66, fill: "none", stroke: "var(--track)", "stroke-width": 14 }), segs),
      h("div", { class: "ring-center" },
        h("div", { class: "ring-amt", text: money(earned()) }),
        h("div", { class: "muted small", text: "of " + B.fmt(total) + " earned" })));
    var legend = h("ul", { class: "legend" },
      list.slice(0, 8).map(function (c, i) {
        return h("li", { class: c.done ? "on" : "" },
          h("span", { class: "dot", style: "background:" + (c.done ? color(i) : "var(--line)") }),
          h("span", { class: "nm", text: c.name }), h("span", { class: "num", text: B.fmt(c.pay) }));
      }),
      list.length > 8 ? h("li", { class: "muted", text: "+ " + (list.length - 8) + " more" }) : null,
      list.length ? null : h("li", { class: "muted", text: "No chores planned yet." }));
    return h("section", { class: "ring-row", "aria-label": "Chores done" }, ring, legend);
  }

  function checklist() {
    var t = todayIndex();
    var todays = choresOn(t);
    var others = ordered().filter(function (c) { return c.day !== t; })
      .sort(function (a, b) { return ((a.day - t + 7) % 7) - ((b.day - t + 7) % 7); });
    var left = todays.filter(function (c) { return !c.done; }).length;
    var rows = todays.map(function (c) { return checkRow(c, ui.showAll ? DAYS[c.day].slice(0, 2) : null); });
    if (!todays.length) rows.push(h("div", { class: "list-note", text: "Nothing planned for today." }));
    if (ui.showAll) others.forEach(function (c) { rows.push(checkRow(c, DAYS[c.day].slice(0, 2))); });
    return h("section", { class: "stack-8", "aria-label": "Today's chores" },
      h("div", { class: "sec-title" }, h("h2", { text: "Today · " + DAYS[t] }),
        todays.length ? h("span", { class: "strong", text: left ? left + " left" : "All done" }) : null),
      h("div", { class: "card list" }, rows),
      h("div", { class: "row-between" },
        others.length ? h("button", { type: "button", class: "link-btn", "data-key": "show-all", "aria-expanded": String(ui.showAll),
          onclick: function () {
            ui.showAll = !ui.showAll;
            try { localStorage.setItem("homeShowsWholeWeek", ui.showAll ? "1" : "0"); } catch (e) {}
            render();
          } }, icon(ui.showAll ? ICON.up : ICON.down, 16), ui.showAll ? "Show only today" : "Show the rest of the week (" + others.length + ")") : h("span"),
        h("a", { class: "link-btn", href: "#week", text: "Edit plan" })));
  }

  function homeSplitWarning() {
    var over = splitCheck().over;
    return over.length ? overWarning(over, true) : null;
  }

  function homeGoals() {
    var list = currentGoals();
    var left = list.filter(function (g) { return !goalDone(g); }).length;
    if (!list.length) {
      return h("section", { class: "stack-8", "aria-label": "Goals" },
        h("div", { class: "sec-title" }, h("h2", { text: "Goals" })),
        h("a", { class: "goal-empty", href: "#goals", "data-key": "home-set-goals" },
          h("span", { class: "goal-ic" }, icon(ICON.target, 18)),
          h("span", { class: "spend-txt" }, h("b", { text: "Set your goals" }),
            h("span", { class: "muted small", text: "For today, this week, this month, this year and life." })),
          h("span", { class: "muted", "aria-hidden": "true", text: "›" })));
    }
    return h("section", { class: "stack-8", "aria-label": "Goals" },
      h("div", { class: "sec-title" }, h("h2", { text: "Goals" }), h("span", { class: "strong", text: left ? left + " left" : "All done" })),
      h("div", { class: "card list" }, list.map(function (g) { return goalRow(g, true); })),
      h("div", { class: "row-between" }, h("span"), h("a", { class: "link-btn", href: "#goals", text: "Edit goals" })));
  }

  function statTiles() {
    var left = earned() - spent();
    return h("div", { class: "stats" },
      [["Earned", earned(), ""], ["Spent", spent(), ""], ["Left", left, left < 0 ? "neg" : "pos"]].map(function (x) {
        return h("div", { class: "stat" }, h("span", { class: "muted small", text: x[0] }), h("span", { class: "stat-val " + x[2], text: money(x[1]) }));
      }));
  }

  function perDayChart() {
    var t = todayIndex();
    var vals = DAYS.map(function (_, d) {
      var cs = choresOn(d);
      return { done: sum(cs, function (c) { return c.done ? c.pay : 0; }), all: sum(cs, function (c) { return c.pay; }), spend: sum(spendsOn(d), function (x) { return x.amount; }) };
    });
    var max = Math.max.apply(null, vals.map(function (v) { return Math.max(v.all, v.spend); }).concat([1]));
    var ht = function (v) { return Math.max(v ? (v / max) * 86 : 3, 3) + "px"; };
    return h("section", { class: "stack-14", "aria-label": "Money per day" },
      h("div", { class: "sec-title" }, h("h2", { text: "Money per day" }),
        h("span", { class: "key" }, h("i", { style: "background:var(--accent)" }), "Earned", h("i", { style: "background:var(--spend)" }), "Spent")),
      h("div", { class: "day-bars" }, vals.map(function (v, d) {
        var earnedText = v.done ? money(v.done) + " earned" : (v.all ? money(v.all) + " to earn" : "nothing to earn");
        return h("div", { class: "day-col", title: DAYS[d] + ": " + earnedText + ", " + money(v.spend) + " spending" },
          h("div", { class: "pair" },
            h("div", { class: "vbar", style: "background:var(--accent);height:" + ht(v.done || v.all) + ";opacity:" + (v.done ? 1 : v.all ? 0.3 : 0.15) }),
            h("div", { class: "vbar", style: "background:var(--spend);height:" + ht(v.spend) + ";opacity:" + (v.spend ? (d <= t ? 1 : 0.3) : 0.15) })),
          h("span", { class: "day-lbl" + (d === t ? " today" : ""), text: DAYS[d].slice(0, 2) }));
      })),
      h("p", { class: "muted small", text: "Faded bars are planned, not done yet." }));
  }

  function tasksDone() {
    var list = ordered();
    return h("section", { class: "stack-10", "aria-label": "Tasks done" },
      h("div", { class: "sec-title" }, h("h2", { text: "Tasks done" }), h("span", { class: "strong", text: doneCount() + " of " + list.length })),
      h("div", { class: "pips", "aria-hidden": "true" }, list.length ? list.map(function (c, i) {
        return h("span", { style: "background:" + (c.done ? color(i) : "var(--track)") });
      }) : h("span", { style: "background:var(--track)" })));
  }

  function comparison() {
    var last = lastWeek();
    var kids = [h("h2", { text: "This week vs last week" })];
    if (!last) {
      kids.push(h("p", { class: "muted small-14", text: "Last week shows up here once you have used the tracker for a full week." }));
    } else {
      [["Earned", earned(), last.earned, true], ["Spent", spent(), last.spent, true], ["Tasks", doneCount(), last.done, false]].forEach(function (r) {
        var top = Math.max(r[1], r[2], 1);
        var txt = function (v) { return r[3] ? money(v) : B.fmt(v); };
        kids.push(h("div", { class: "cmp", role: "group", "aria-label": r[0] + ": " + txt(r[1]) + " this week, " + txt(r[2]) + " last week" },
          h("span", { class: "muted small-13", text: r[0] }),
          h("div", { class: "cmp-bars" },
            h("div", null, h("i", { style: "background:var(--accent);width:" + Math.max(r[1] / top * 60, 2) + "%" }), h("b", { text: txt(r[1]) + " this week" })),
            h("div", null, h("i", { style: "background:var(--line);width:" + Math.max(r[2] / top * 60, 2) + "%" }), h("span", { class: "muted", text: txt(r[2]) + " last week" })))));
      });
    }
    return h("section", { class: "stack-12", "aria-label": "This week compared with last week" }, kids);
  }

  function savingsChart() {
    var pts = savingsSeries();
    var top = Math.max.apply(null, pts.map(function (p) { return p.total; }).concat([1])) * 1.1;
    var W = 350, step = pts.length > 1 ? (W - 16) / (pts.length - 1) : 0;
    var xy = pts.map(function (p, i) { return { x: pts.length > 1 ? 8 + i * step : W / 2, y: 92 - (p.total / top) * 82 }; });
    var rate = B.savingsRate();
    var note = rate === 0 ? "Add a Savings category in the calculator to see this grow."
      : B.plain(rate * 100) + "% of what you earn each week goes to savings." + (pts.length < 2 ? " The line grows week by week." : "");
    return h("section", { class: "stack-10", "aria-label": "Savings over time" },
      h("div", { class: "sec-title" }, h("h2", { text: "Savings over time" }), h("span", { class: "strong", text: money(pts[pts.length - 1].total) })),
      s("svg", { viewBox: "0 0 350 100", class: "line-chart", role: "img",
        "aria-label": "Savings: " + pts.map(function (p) { return "week " + p.week + " " + money(p.total); }).join(", ") },
        s("line", { x1: 0, y1: 96, x2: W, y2: 96, stroke: "var(--line)" }),
        xy.length > 1 ? s("polyline", { points: xy.map(function (p) { return p.x + "," + p.y; }).join(" "), fill: "none", stroke: "var(--accent)",
          "stroke-width": 2.5, "stroke-linejoin": "round", "stroke-linecap": "round" }) : null,
        xy.map(function (p, i) {
          var lastPt = i === xy.length - 1;
          return s("circle", { cx: p.x, cy: p.y, r: lastPt ? 5 : 3, fill: lastPt ? "var(--accent)" : "var(--bg)", stroke: "var(--accent)", "stroke-width": 2 });
        })),
      h("div", { class: "row-between muted small" }, h("span", { text: "Week " + pts[0].week }), pts.length > 1 ? h("span", { text: "Week " + pts[pts.length - 1].week }) : null),
      h("p", { class: "muted small", text: note }));
  }

  // ---------- Week plan ----------

  function renderWeek() {
    var t = todayIndex();
    var day = ui.day === null ? t : ui.day;
    var chips = h("div", { class: "chips", role: "group", "aria-label": "Day" }, DAYS.map(function (name, d) {
      var cs = choresOn(d), all = cs.length && cs.every(function (c) { return c.done; });
      return h("button", { type: "button", class: "chip" + (d === day ? " sel" : ""), "aria-pressed": String(d === day), "data-key": "chip-" + d,
        "aria-label": name + (d === t ? ", today" : ""), onclick: function () { ui.day = d; render(); } },
        h("span", { text: name.slice(0, 2) }), h("i", { class: all ? "all" : d === t ? "today" : "" }));
    }));
    var cs = choresOn(day), ss = spendsOn(day);
    var choreRows = cs.map(function (c) {
      return h("div", { class: "item-row" }, checkRow(c, null, daysNote(c)),
        h("button", { type: "button", class: "icon-btn", "aria-label": "Edit " + c.name, "data-key": "edit-" + c.id, onclick: function () { openEditor("chore", c); } }, icon(ICON.pencil, 16)),
        h("button", { type: "button", class: "icon-btn del", "aria-label": "Delete " + c.name + (c.group ? " on " + DAYS[c.day] : ""), onclick: function () { removeChore(c.id); } }, icon(ICON.cross, 16)));
    });
    var cats = B.categories().map(function (c) { return c.name.toLowerCase(); });
    var spendRows = ss.map(function (x) {
      var ci = cats.indexOf(x.category.toLowerCase());
      return h("div", { class: "item-row" },
        h("div", { class: "spend-main" },
          h("span", { class: "sq", style: "background:" + (ci >= 0 ? color(ci) : "var(--c6)") }),
          h("span", { class: "spend-txt" }, h("span", { text: x.name }),
            h("span", { class: "muted small", text: (x.category || "No category") + " · " + (x.day <= t ? "Spent" : "Planned") })),
          h("span", { class: "neg-amt", text: "−" + money(x.amount) })),
        h("button", { type: "button", class: "icon-btn", "aria-label": "Edit " + x.name, "data-key": "edit-" + x.id, onclick: function () { openEditor("spend", x); } }, icon(ICON.pencil, 16)),
        h("button", { type: "button", class: "icon-btn del", "aria-label": "Delete " + x.name, onclick: function () { removeSpend(x.id); } }, icon(ICON.cross, 16)));
    });
    replace($("view-week"), [
      pageHead("Week " + isoWeek(data.weekStart), "Week plan"),
      chips,
      h("div", { class: "sec-title" }, h("h2", { class: "display", text: DAYS[day] + (day === t ? " · today" : "") }),
        h("span", { class: "muted small-13", text: "Earn " + B.fmt(sum(cs, function (c) { return c.pay; })) + " · spend " + B.fmt(sum(ss, function (x) { return x.amount; })) })),
      h("section", { class: "stack-8", "aria-label": "Chores" },
        h("span", { class: "cap", text: "Chores · earn" }), choreRows,
        cs.length ? null : h("p", { class: "muted small-14", text: "No chores this day." }),
        h("button", { type: "button", class: "link-btn", "data-key": "add-chore", onclick: function () { openEditor("chore", null, day); } }, icon(ICON.plus, 16), "Add chore")),
      h("section", { class: "stack-8", "aria-label": "Spending" },
        h("span", { class: "cap", text: "Spending" }), spendRows,
        ss.length ? null : h("p", { class: "muted small-14", text: "Nothing planned to spend." }),
        h("button", { type: "button", class: "link-btn", "data-key": "add-spend", onclick: function () { openEditor("spend", null, day); } }, icon(ICON.plus, 16), "Add spending"))
    ]);
  }

  // ---------- Goals page ----------

  var goalsUI = { showEarlier: false };

  function renderGoals() {
    var now = new Date();
    var sub = {
      day: now.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }),
      week: "Week " + isoWeek(ymd(mondayOf(now))),
      month: now.toLocaleDateString(undefined, { month: "long" }),
      year: String(now.getFullYear()),
      life: "No deadline"
    };
    var prompt = { day: "Add a goal for today", week: "Add a goal for this week", month: "Add a goal for this month", year: "Add a goal for this year", life: "Add a life goal" };
    var kids = [pageHead(now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" }), "Goals")];
    PERIODS.forEach(function (p) {
      var list = goalsFor(p), done = list.filter(goalDone).length;
      kids.push(h("section", { class: "stack-8", "aria-label": PERIOD_TITLE[p] },
        h("div", { class: "sec-title goal-head" },
          h("h2", { class: "display" }, PERIOD_TITLE[p], " ", h("span", { class: "muted goal-sub", text: sub[p] })),
          list.length ? h("span", { class: "small-13 strong" + (done === list.length ? " pos-text" : " muted"), text: done === list.length ? "All done" : done + " of " + list.length + " done" }) : null),
        list.length ? h("div", { class: "card list" }, list.map(function (g) {
          return h("div", { class: "item-row flat" }, goalRow(g, false),
            h("button", { type: "button", class: "icon-btn", "aria-label": "Edit " + g.text, "data-key": "gedit-" + g.id, onclick: function () { openGoalDialog(g, p); } }, icon(ICON.pencil, 16)),
            h("button", { type: "button", class: "icon-btn del", "aria-label": "Delete " + g.text, onclick: function () { removeGoal(g.id); } }, icon(ICON.cross, 16)));
        })) : null,
        h("button", { type: "button", class: "link-btn", "data-key": "add-goal-" + p, onclick: function () { openGoalDialog(null, p); } },
          icon(ICON.plus, 16), list.length ? "Add goal" : prompt[p])));
    });
    var earlier = goalsDoneEarlier();
    if (earlier.length) {
      kids.push(h("section", { class: "stack-8", "aria-label": "Done earlier" },
        h("div", { class: "row-between" },
          h("button", { type: "button", class: "link-btn", "data-key": "goals-earlier", "aria-expanded": String(goalsUI.showEarlier),
            onclick: function () { goalsUI.showEarlier = !goalsUI.showEarlier; render(); } },
            icon(goalsUI.showEarlier ? ICON.up : ICON.down, 16), "Done earlier (" + earlier.length + ")"),
          goalsUI.showEarlier ? h("button", { type: "button", class: "link-btn danger-link", onclick: function () {
            if (!window.confirm("Clear goals done earlier?\n\nGoals you finished in earlier days, weeks, months and years are removed.")) return;
            change(function () { data.goals = data.goals.filter(function (g) { return !doneEarlier(g); }); });
          } }, "Clear") : null),
        goalsUI.showEarlier ? h("div", { class: "card list" }, earlier.map(function (g) {
          return h("div", { class: "item-row flat earlier" },
            h("span", { class: "log-ic done-ic" }, icon(ICON.check, 13)),
            h("span", { class: "spend-txt" }, h("s", { class: "muted", text: g.text }),
              h("span", { class: "muted small", text: PERIOD_TAG[g.period] + " · " + periodLabel(g.period, g.done) })),
            h("button", { type: "button", class: "icon-btn", "aria-label": "Not done yet: " + g.text, title: "Not done yet",
              onclick: function () { toggleGoal(g.id); } }, icon(ICON.undo, 16)),
            h("button", { type: "button", class: "icon-btn del", "aria-label": "Delete " + g.text, onclick: function () { removeGoal(g.id); } }, icon(ICON.cross, 16)));
        })) : null));
    }
    replace($("view-goals"), kids);
  }

  var goalDialog = $("goal-dialog"), goalEditing = null;

  function openGoalDialog(g, period) {
    goalEditing = g ? g.id : null;
    $("gd-title").textContent = g ? "Edit goal" : "New goal";
    $("gd-text").value = g ? g.text : "";
    var sel = $("gd-period"); sel.textContent = "";
    PERIODS.forEach(function (p) { sel.appendChild(h("option", { value: p, text: PERIOD_TITLE[p] })); });
    sel.value = g ? g.period : period;
    $("gd-repeat").checked = !!(g && g.repeats);
    $("gd-reward").value = g && g.reward > 0 ? B.plain(g.reward) : "";
    $("gd-delete").hidden = !g;
    updateGoalDialog();
    goalDialog.showModal();
    $("gd-text").focus();
  }
  function updateGoalDialog() {
    var p = $("gd-period").value, life = p === "life";
    $("gd-repeat-field").hidden = life;
    $("gd-repeat-label").textContent = "Repeat every " + p;
    $("gd-note").textContent = life ? "A life goal stays until you cross it off."
      : $("gd-repeat").checked ? "Comes back unticked every new " + p + "."
      : "Done once. If it isn't done when the " + p + " ends, it moves on to the next one.";
    var reward = B.parse($("gd-reward").value);
    $("gd-reward-note").textContent = reward > 0
      ? "Crossing it off adds " + money(reward) + " to To be paid, like a chore" + (!life && $("gd-repeat").checked ? ", every " + p : "") + "."
      : "Money it adds to To be paid when you cross it off.";
  }
  $("gd-period").addEventListener("change", updateGoalDialog);
  $("gd-repeat").addEventListener("change", updateGoalDialog);
  $("gd-reward").addEventListener("input", updateGoalDialog);
  $("gd-cancel").addEventListener("click", function () { goalDialog.close(); });
  $("gd-delete").addEventListener("click", function () { removeGoal(goalEditing); goalDialog.close(); });
  $("goal-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var text = $("gd-text").value.trim().slice(0, 120);
    if (!text) { $("gd-text").focus(); return; }
    var period = $("gd-period").value, repeats = period !== "life" && $("gd-repeat").checked;
    var reward = Math.max(B.parse($("gd-reward").value), 0);
    change(function () {
      var g = data.goals.filter(function (x) { return x.id === goalEditing; })[0];
      if (g) {
        // Changing what a ticked goal pays changes what it earned, unless that was paid out already.
        if (reward !== (g.reward || 0) && goalDone(g)) {
          var id = goalLogId(g.id, g.done);
          data.log.forEach(function (e) { if (e.id === id && !paidOut(e)) e.amount = reward; });
        }
        // Moved to another period while done: keep it done, in the new period.
        if (g.period !== period && goalDone(g)) g.done = periodKey(period);
        g.text = text; g.period = period; g.repeats = repeats; g.reward = reward;
      } else {
        data.goals.push({ id: newId(), text: text, period: period, repeats: repeats, done: null, created: Date.now(), reward: reward });
      }
    });
    goalDialog.close();
  });

  // ---------- Calendar ----------

  var cal = { scope: "month", anchor: new Date() };
  var SCOPES = [["day", "Day"], ["week", "Week"], ["month", "Month"], ["year", "Year"]];

  function startOfDay(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function sameDay(a, b) { return ymd(a) === ymd(b); }
  function periodStart(scope, d) {
    if (scope === "day") return startOfDay(d);
    if (scope === "week") return mondayOf(d);
    if (scope === "month") return new Date(d.getFullYear(), d.getMonth(), 1);
    return new Date(d.getFullYear(), 0, 1);
  }
  function stepDate(scope, d, by) {
    if (scope === "day") return addDays(d, by);
    if (scope === "week") return addDays(d, 7 * by);
    if (scope === "month") return new Date(d.getFullYear(), d.getMonth() + by, 1);
    return new Date(d.getFullYear() + by, 0, 1);
  }
  function periodEnd(scope, d) { return stepDate(scope, periodStart(scope, d), 1); }

  /** Everything on one day: logged chores and spending, this week's spending so far, and payouts. */
  function entriesOn(day) {
    var key = ymd(day);
    var list = data.log.filter(function (e) { return ymd(new Date(e.date)) === key; });
    if (ymd(mondayOf(day)) === data.weekStart && startOfDay(day) <= startOfDay(new Date())) {
      spendsOn((day.getDay() + 6) % 7).forEach(function (x) {
        var at = startOfDay(day); at.setHours(12);
        list.push({ id: x.id, date: at.toISOString(), kind: "spend", name: x.name, amount: x.amount, category: x.category });
      });
    }
    data.payouts.forEach(function (p) {
      if (ymd(new Date(p.date)) === key) list.push({ id: "p" + p.date, date: p.date, kind: "payout", name: "Paid out", amount: p.amount });
    });
    // Card purchases count as spending; money added to the card shows as money in.
    data.card.forEach(function (t) {
      if ((t.kind !== "purchase" && t.kind !== "deposit") || ymd(new Date(t.date)) !== key) return;
      list.push({ id: t.id, date: t.date, kind: t.kind === "purchase" ? "spend" : "deposit", name: t.name, amount: Math.abs(t.amount),
        detail: t.kind === "purchase" ? "Card · " + (t.category || "Other") : "Added to card", category: t.kind === "purchase" ? t.category : null });
    });
    return list.sort(function (a, b) { return a.date < b.date ? -1 : 1; });
  }
  function earnedByDay(start, end) {
    var out = {};
    data.log.forEach(function (e) {
      var d = new Date(e.date);
      if (earns(e) && d >= start && d < end) out[ymd(d)] = (out[ymd(d)] || 0) + e.amount;
    });
    return out;
  }
  function periodTotals(start, end) {
    var t = { earned: 0, spent: 0, chores: 0, goals: 0 };
    for (var d = start; d < end; d = addDays(d, 1)) {
      entriesOn(d).forEach(function (e) {
        if (e.kind === "chore") { t.earned += e.amount; t.chores++; }
        else if (e.kind === "goal") { t.goals++; t.earned += e.amount; }
        else if (e.kind === "spend") t.spent += e.amount;
      });
    }
    return t;
  }
  /** The week, month or year with the most chore earnings. */
  function best(scope) {
    var sums = {};
    data.log.forEach(function (e) {
      if (!earns(e)) return;
      var k = ymd(periodStart(scope, new Date(e.date)));
      sums[k] = (sums[k] || 0) + e.amount;
    });
    var top = null;
    Object.keys(sums).sort().forEach(function (k) { if (sums[k] > 0 && (!top || sums[k] > top.amount)) top = { start: parseYmd(k), amount: sums[k] }; });
    return top;
  }
  /// Spending per budget category from start to end, biggest first. Spending without one is "Other".
  function spendingByCategory(start, end) {
    var sums = {}, order = [];
    for (var d = start; d < end; d = addDays(d, 1)) {
      entriesOn(d).forEach(function (e) {
        if (e.kind !== "spend" || !(e.amount > 0)) return;
        var name = e.category || "Other", k = name.toLowerCase();
        if (!sums[k]) { sums[k] = { name: name, amount: 0, at: order.length }; order.push(k); }
        sums[k].amount += e.amount;
      });
    }
    return order.map(function (k) { return sums[k]; }).sort(function (a, b) { return b.amount - a.amount || a.at - b.at; });
  }
  function goalsByDay(start, end) {
    var out = {};
    data.log.forEach(function (e) {
      var d = new Date(e.date);
      if (e.kind === "goal" && d >= start && d < end) out[ymd(d)] = (out[ymd(d)] || 0) + 1;
    });
    return out;
  }
  function heat(intensity) {
    if (intensity <= 0) return "var(--surface)";
    return "color-mix(in srgb, var(--accent) " + Math.round(18 + 82 * Math.min(intensity, 1)) + "%, var(--surface))";
  }
  function openPeriod(scope, date) { cal.scope = scope; cal.anchor = date; render(); }

  function calTitle(start, end) {
    if (cal.scope === "day") return start.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
    if (cal.scope === "week") {
      var f = { day: "numeric", month: "short" };
      return "Week " + isoWeek(ymd(start)) + " · " + start.toLocaleDateString(undefined, f) + "–" + addDays(end, -1).toLocaleDateString(undefined, f);
    }
    if (cal.scope === "month") return start.toLocaleDateString(undefined, { month: "long", year: "numeric" });
    return String(start.getFullYear());
  }

  function renderCalendar() {
    var start = periodStart(cal.scope, cal.anchor), end = periodEnd(cal.scope, cal.anchor);
    var now = new Date(), isCurrent = now >= start && now < end;
    var t = periodTotals(start, end);

    var bestTiles = [["week", "Best week", function (d) { return "Week " + isoWeek(ymd(d)); }],
      ["month", "Best month", function (d) { return d.toLocaleDateString(undefined, { month: "short", year: "numeric" }); }],
      ["year", "Best year", function (d) { return String(d.getFullYear()); }]].map(function (x) {
      var b = best(x[0]);
      return h("button", { type: "button", class: "stat tile-btn", disabled: !b, "data-key": "best-" + x[0],
        "aria-label": x[1] + ": " + (b ? x[2](b.start) + ", " + money(b.amount) : "nothing yet"),
        onclick: function () { if (b) openPeriod(x[0], b.start); } },
        h("span", { class: "muted small", text: x[1] }),
        h("span", { class: "stat-val pos", text: b ? money(b.amount) : "–" }),
        h("span", { class: "small", text: b ? x[2](b.start) : "Nothing yet" }));
    });

    var content;
    if (cal.scope === "day") content = calDay(start);
    else if (cal.scope === "week") content = calWeek(start);
    else if (cal.scope === "month") content = calMonth(start, end);
    else content = calYear(start, end);

    replace($("view-calendar"), [
      pageHead("Calendar", calTitle(start, end)),
      h("section", { class: "stack-10", "aria-label": "Your best" }, h("h2", { text: "Your best" }), h("div", { class: "stats" }, bestTiles)),
      h("div", { class: "seg-control", role: "group", "aria-label": "Show" }, SCOPES.map(function (sc) {
        return h("button", { type: "button", "aria-pressed": String(cal.scope === sc[0]), "data-key": "scope-" + sc[0],
          onclick: function () { cal.scope = sc[0]; render(); }, text: sc[1] });
      })),
      h("div", { class: "cal-nav" },
        h("button", { type: "button", class: "icon-btn", "aria-label": "Previous " + cal.scope, "data-key": "cal-prev",
          onclick: function () { cal.anchor = stepDate(cal.scope, start, -1); render(); } }, icon("M15 6l-6 6 6 6", 18)),
        h("button", { type: "button", class: "link-btn", disabled: isCurrent, "data-key": "cal-today",
          onclick: function () { cal.anchor = new Date(); render(); }, text: "Today" }),
        h("button", { type: "button", class: "icon-btn", "aria-label": "Next " + cal.scope, "data-key": "cal-next",
          onclick: function () { cal.anchor = stepDate(cal.scope, start, 1); render(); } }, icon("M9 6l6 6-6 6", 18))),
      h("div", { class: "stats four" },
        h("div", { class: "stat" }, h("span", { class: "muted small", text: "Earned" }), h("span", { class: "stat-val pos", text: money(t.earned) })),
        h("div", { class: "stat" }, h("span", { class: "muted small", text: "Spent" }), h("span", { class: "stat-val spend", text: money(t.spent) })),
        h("div", { class: "stat" }, h("span", { class: "muted small", text: "Chores" }), h("span", { class: "stat-val", text: String(t.chores) })),
        h("div", { class: "stat" }, h("span", { class: "muted small", text: "Goals" }), h("span", { class: "stat-val goal-text", text: String(t.goals) }))),
      content,
      spendingSection(start, end)
    ]);
  }

  /// Where your money went: spending per category, as bars sorted biggest first. Colours follow the
  /// budget categories (grey for anything not in the split), names and amounts are written out.
  function spendingSection(start, end) {
    var rows = spendingByCategory(start, end), total = sum(rows, function (r) { return r.amount; });
    var top = rows.length ? rows[0].amount : 1;
    var cats = B.categories().map(function (c) { return c.name.toLowerCase(); });
    var scopeText = { day: "this day", week: "this week", month: "this month", year: "this year" }[cal.scope];
    return h("section", { class: "stack-10", "aria-label": "Where your money went" },
      h("div", { class: "sec-title" }, h("h2", { text: "Where your money went" }), total > 0 ? h("span", { class: "strong", text: money(total) }) : null),
      rows.length ? h("div", { class: "card spend-bars" }, rows.map(function (r) {
        var ci = cats.indexOf(r.name.toLowerCase()), share = total > 0 ? Math.round(r.amount / total * 100) : 0;
        var c = ci >= 0 ? color(ci) : "var(--c6)";
        return h("div", { class: "sb-row", role: "group", "aria-label": r.name + ": " + money(r.amount) + ", " + share + " percent", title: r.name + ": " + money(r.amount) + " (" + share + "%)" },
          h("div", { class: "sb-head" },
            h("span", { class: "sq", style: "background:" + c }),
            h("span", { class: "grow", text: r.name }),
            h("b", { text: money(r.amount) }),
            h("span", { class: "muted sb-pct", text: share + "%" })),
          h("div", { class: "sb-track", "aria-hidden": "true" }, h("i", { style: "width:" + Math.max(r.amount / top * 100, 2) + "%;background:" + c })));
      })) : h("p", { class: "muted small-14", text: "Nothing spent " + scopeText + "." }));
  }

  function calDay(day) {
    var list = entriesOn(day);
    var ICONS = { chore: ICON.check, spend: "M3 4h2l2.4 11h10.2L20 8H6.2M9 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM17 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2z", payout: "M7 17L17 7M9 7h8v8", deposit: ICON.plus, goal: ICON.target };
    var rows = list.map(function (e) {
      var clock = new Date(e.date).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
      var time = e.detail ? e.detail + " · " + clock : e.kind === "spend" ? null : clock;
      if (e.kind === "goal") {
        var goal = data.goals.filter(function (g) { return g.id === e.goalId; })[0];
        time = "Goal" + (goal ? " · " + PERIOD_TITLE[goal.period] : "") + " · " + clock;
      }
      return h("div", { class: "log-row " + e.kind },
        h("span", { class: "log-ic" }, icon(ICONS[e.kind], 13)),
        h("span", { class: "spend-txt" }, h("span", { text: e.name }), time ? h("span", { class: "muted small", text: time }) : null),
        h("span", { class: "log-amt", text: e.kind === "goal" ? (e.amount > 0 ? "+" + money(e.amount) : "Done") : (e.kind === "chore" || e.kind === "deposit" ? "+" : "−") + money(e.amount) }));
    });
    if (!rows.length) rows.push(h("div", { class: "list-note", text: day > new Date() ? "This day hasn't happened yet." : "Nothing logged this day." }));
    return h("div", { class: "card list" }, rows);
  }

  function calWeek(start) {
    return h("div", { class: "stack-8" }, DAYS.map(function (name, i) {
      var day = addDays(start, i), list = entriesOn(day);
      var done = list.filter(function (e) { return e.kind === "chore"; });
      var earnedDay = sum(list.filter(earns), function (e) { return e.amount; });
      var spentDay = sum(list.filter(function (e) { return e.kind === "spend"; }), function (e) { return e.amount; });
      var goalsDay = list.filter(function (e) { return e.kind === "goal"; });
      var today = sameDay(day, new Date());
      return h("button", { type: "button", class: "week-day" + (today ? " today" : ""), "data-key": "wd-" + i,
        "aria-label": day.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" }) + ", " +
          (done.length ? done.length + " chores, " + money(earnedDay) + " earned" : "no chores") + (goalsDay.length ? ", goals done" : ""),
        onclick: function () { openPeriod("day", day); } },
        h("span", { class: "wd-date" }, h("span", { class: "small", text: name.slice(0, 2) }), h("b", { text: String(day.getDate()) })),
        h("span", { class: "wd-body" },
          h("span", { class: done.length ? "" : "muted", text: done.length ? done.map(function (e) { return e.name; }).join(", ") : (day > new Date() ? "–" : "No chores") }),
          goalsDay.length ? h("span", { class: "small goal-text wd-goals" }, icon(ICON.target, 12), goalsDay.map(function (e) { return e.name; }).join(", ")) : null,
          spentDay ? h("span", { class: "small spend-text", text: "Spent " + money(spentDay) }) : null),
        earnedDay ? h("span", { class: "pay-text", text: "+" + money(earnedDay) }) : null);
    }));
  }

  function calMonth(start, end) {
    var earnedMap = earnedByDay(start, end), goalMap = goalsByDay(start, end);
    var top = Math.max.apply(null, Object.keys(earnedMap).map(function (k) { return earnedMap[k]; }).concat([1]));
    var lead = (start.getDay() + 6) % 7, cells = [];
    DAYS.forEach(function (n) { cells.push(h("span", { class: "cal-head", text: n.slice(0, 2) })); });
    for (var i = 0; i < lead; i++) cells.push(h("span"));
    for (var d = start; d < end; d = addDays(d, 1)) {
      (function (day) {
        var amt = earnedMap[ymd(day)] || 0, intensity = amt / top, goalsDone = goalMap[ymd(day)] || 0;
        cells.push(h("button", { type: "button", class: "cal-day" + (sameDay(day, new Date()) ? " today" : "") + (intensity > 0.55 ? " strong" : "") + (day > new Date() ? " future" : ""),
          style: "background:" + heat(intensity), "data-key": "cd-" + ymd(day),
          "aria-label": day.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" }) + ", " + (amt ? money(amt) + " earned" : "nothing earned") +
            (goalsDone ? ", " + goalsDone + (goalsDone === 1 ? " goal" : " goals") + " done" : ""),
          onclick: function () { openPeriod("day", day); } },
          h("b", { text: String(day.getDate()) }), h("span", { text: amt ? B.fmt(amt) : "\u00a0" }),
          goalsDone ? h("i", { class: "goal-dot" }) : null));
      })(d);
    }
    return h("div", { class: "stack-8" },
      h("div", { class: "cal-grid" }, cells),
      h("div", { class: "cal-key", "aria-hidden": "true" }, h("i", { class: "goal-dot key" }), h("span", { class: "key-gap", text: "Goal done" }), "Less",
        [0, 0.25, 0.5, 0.75, 1].map(function (v) { return h("i", { style: "background:" + heat(v) }); }), "More earned"));
  }

  function calYear(start, end) {
    var earnedMap = earnedByDay(start, end);
    var top = Math.max.apply(null, Object.keys(earnedMap).map(function (k) { return earnedMap[k]; }).concat([1]));
    var cards = [];
    for (var m = 0; m < 12; m++) {
      (function (mStart) {
        var mEnd = new Date(mStart.getFullYear(), mStart.getMonth() + 1, 1);
        var lead = (mStart.getDay() + 6) % 7, cells = [], total = 0;
        for (var i = 0; i < lead; i++) cells.push(h("i", { class: "blank" }));
        for (var d = mStart; d < mEnd; d = addDays(d, 1)) {
          var amt = earnedMap[ymd(d)] || 0; total += amt;
          cells.push(h("i", { class: sameDay(d, new Date()) ? "today" : "", style: "background:" + (amt ? heat(amt / top) : "var(--track)") }));
        }
        while (cells.length < 42) cells.push(h("i", { class: "blank" }));
        var name = mStart.toLocaleDateString(undefined, { month: "short" });
        cards.push(h("button", { type: "button", class: "mini-month", "data-key": "mm-" + m,
          "aria-label": mStart.toLocaleDateString(undefined, { month: "long" }) + ", " + (total ? money(total) + " earned" : "nothing earned"),
          onclick: function () { openPeriod("month", mStart); } },
          h("span", { class: "row-between" }, h("b", { text: name }), h("span", { class: "pay-text small", text: total ? money(total) : "" })),
          h("span", { class: "mini-grid", "aria-hidden": "true" }, cells)));
      })(new Date(start.getFullYear(), m, 1));
    }
    return h("div", { class: "year-grid" }, cards);
  }

  // ---------- Card: a pretend bank card ----------

  /// This month's card spending next to what the budget split sets aside for each category,
  /// out of the money that came onto the card this month. Mirrors SplitCheck.swift.
  function splitCheck() {
    var now = new Date(), mStart = new Date(now.getFullYear(), now.getMonth(), 1), mEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    var thisMonth = data.card.filter(function (t) { var d = new Date(t.date); return d >= mStart && d < mEnd; });
    var moneyIn = sum(thisMonth, function (t) { return t.kind === "payout" || t.kind === "deposit" ? t.amount : 0; });
    var purchases = thisMonth.filter(function (t) { return t.kind === "purchase"; });
    var spent = sum(purchases, function (t) { return -t.amount; });
    var byCat = {};
    purchases.forEach(function (t) { var k = (t.category || "Other").toLowerCase(); byCat[k] = (byCat[k] || 0) - t.amount; });
    var rows = [];
    B.categories().forEach(function (c, i) {
      if (!c.name) return;
      var k = c.name.toLowerCase(), sp = byCat[k] || 0;
      delete byCat[k];
      rows.push({ name: c.name, color: i, budget: moneyIn > 0 ? moneyIn * c.pct / 100 : null, spent: sp, savings: /sav|opsparing/i.test(c.name) });
    });
    purchases.forEach(function (t) {
      var name = t.category || "Other", k = name.toLowerCase();
      if (k in byCat) { rows.push({ name: name, color: 5, budget: null, spent: byCat[k], savings: false }); delete byCat[k]; }
    });
    rows.forEach(function (r) { r.over = r.budget !== null && r.spent > r.budget + 0.005; });
    var target = sum(rows.filter(function (r) { return r.savings && r.budget !== null; }), function (r) { return r.budget; });
    return {
      moneyIn: moneyIn, spent: spent, rows: rows, savingsTarget: target, kept: moneyIn - spent,
      hasSavings: moneyIn > 0 && rows.some(function (r) { return r.savings && r.budget !== null; }),
      over: rows.filter(function (r) { return r.over && !r.savings; })
    };
  }

  /// "Whatever you want is 40 kr over your split this month."
  function overWarning(over, link) {
    var text = over.map(function (r) { return r.name + " is " + money(r.spent - r.budget) + " over"; }).join(", ") + " your split this month.";
    var kids = [h("span", { class: "warn-ic", "aria-hidden": "true" }, icon("M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z", 18)),
      h("span", { class: "grow", text: text }), link ? h("span", { class: "muted", "aria-hidden": "true", text: "›" }) : null];
    return link ? h("a", { class: "over-warn", href: "#card", "data-key": "over-warn" }, kids) : h("div", { class: "over-warn", role: "status" }, kids);
  }

  function splitSection(c) {
    var rows = c.rows.map(function (r) {
      var savingsRow = r.savings && c.hasSavings, tone = "normal", amounts, progress = 0, status;
      if (savingsRow) {
        var short = c.savingsTarget - c.kept;
        tone = short <= 0.005 ? "good" : "warn";
        amounts = "keep " + money(r.budget);
        progress = c.savingsTarget > 0 ? Math.min(Math.max(c.kept, 0) / c.savingsTarget, 1) : 1;
        status = short <= 0.005 ? "On track: " + money(Math.max(c.kept, 0)) + " not spent this month" : money(short) + " short: you've spent more than your split leaves";
      } else if (r.budget === null) {
        amounts = money(r.spent);
        status = c.moneyIn > 0 ? "Not in your split" : "Spent this month";
      } else {
        amounts = B.fmt(r.spent) + " of " + money(r.budget);
        progress = r.budget > 0 ? Math.min(r.spent / r.budget, 1) : (r.spent > 0 ? 1 : 0);
        if (r.over) { tone = "bad"; status = money(r.spent - r.budget) + " over"; }
        else if (r.budget > 0 && r.spent >= r.budget * 0.8) { tone = "warn"; status = "Almost used: " + money(r.budget - r.spent) + " left"; }
        else status = money(r.budget - r.spent) + " left";
      }
      var showBar = r.budget !== null || savingsRow;
      return h("div", { class: "split-row " + tone },
        h("div", { class: "row-between" },
          h("span", { class: "split-name" }, h("span", { class: "sq", style: "background:" + color(r.color) }), h("span", { text: r.name })),
          h("b", { class: "split-amt", text: amounts })),
        showBar ? h("div", { class: "split-track", "aria-hidden": "true" },
          h("i", { style: "width:" + (progress * 100) + "%;" + (tone === "normal" ? "background:" + color(r.color) : "") })) : null,
        h("span", { class: "split-status small", text: status }));
    });
    return [
      h("div", { class: "stack-4 split-head" },
        h("h2", { text: "Spending vs your split" }),
        h("p", { class: "muted small-13", text: c.moneyIn > 0 ? "Your split of the " + money(c.moneyIn) + " that came onto your card this month."
          : "No money has come onto your card this month yet. When it does, you'll see how much of it your split gives each category." })),
      c.over.length ? overWarning(c.over, false) : null,
      rows.length ? h("div", { class: "card list" }, rows) : null
    ];
  }

  function cardBalance() { return sum(data.card, function (t) { return t.amount; }); }

  // Savings goals: money put aside on the card for something.
  function potsSection() {
    if (!data.pots.length) {
      return h("button", { type: "button", class: "goal-empty", "data-key": "set-goal", onclick: function () { openCardDialog("pot", null); } },
        h("span", { class: "goal-ic" }, icon(ICON.target, 18)),
        h("span", { class: "spend-txt" }, h("b", { text: "Set a savings goal" }),
          h("span", { class: "muted small", text: "Pick something to save for and put money aside for it on your card." })),
        h("span", { class: "muted", "aria-hidden": "true", text: "›" }));
    }
    var free = freeMoney();
    var line = free < 0
      ? money(setAside()) + " set aside, but your card has " + money(-free) + " less than that. Take some out, or add money."
      : money(setAside()) + " set aside · " + money(free) + " free to spend";
    return h("section", { class: "stack-10", "aria-label": "Savings goals" },
      h("div", { class: "stack-4" }, h("h2", { text: "Savings goals" }), h("p", { class: "small-13 " + (free < 0 ? "neg-text" : "muted"), text: line })),
      data.pots.map(potCard),
      h("button", { type: "button", class: "link-btn", "data-key": "add-pot", onclick: function () { openCardDialog("pot", null); } }, icon(ICON.plus, 16), "Add savings goal"));
  }
  function potCard(p) {
    var have = Math.max(saved(p.id), 0), progress = p.target > 0 ? Math.min(have / p.target, 1) : 0;
    var left = potLeft(p), reached = left <= 0, weeks = weeksToGo(p);
    var caption = reached ? "Goal reached! Choose Bought it when you buy it."
      : money(left) + " to go" + (weeks ? " · about " + weeks + (weeks === 1 ? " week" : " weeks") + " of doing all your chores." : ".");
    return h("section", { class: "card goal-card", "aria-label": "Saving for " + (p.name || "my goal") },
      h("div", { class: "row-between" },
        h("div", { class: "spend-txt" }, h("span", { class: "muted small", text: "Saving for" }), h("b", { class: "goal-name", text: p.name || "My goal" })),
        h("span", { class: "row-gap tight" },
          reached ? h("button", { type: "button", class: "btn small-btn", "data-key": "buy-" + p.id, onclick: function () { buyPot(p); } }, "Bought it") : null,
          h("button", { type: "button", class: "icon-btn", "aria-label": "Edit " + (p.name || "goal"), "data-key": "edit-pot-" + p.id, onclick: function () { openCardDialog("pot", p); } }, icon(ICON.pencil, 15)))),
      h("div", { class: "goal-nums" },
        h("span", { class: "goal-have", text: money(have) }),
        h("span", { class: "muted", text: "of " + money(p.target) }),
        h("b", { class: "goal-pct", text: Math.floor(progress * 100) + "%" })),
      h("div", { class: "goal-track", role: "progressbar", "aria-label": "Progress towards " + (p.name || "goal"),
        "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(Math.floor(progress * 100)) },
        h("i", { class: reached ? "done" : "", style: "width:" + (progress * 100) + "%" })),
      h("p", { class: "small-14 " + (reached ? "pos" : "muted"), text: caption }),
      h("div", { class: "pot-actions" },
        h("button", { type: "button", class: "btn solid", "data-key": "put-in-" + p.id, disabled: freeMoney() <= 0, onclick: function () { openCardDialog("putin", p); } }, "Put in"),
        h("button", { type: "button", class: "btn", "data-key": "take-out-" + p.id, disabled: have <= 0, onclick: function () { openCardDialog("takeout", p); } }, "Take out")));
  }
  /// Reached it and bought it: the purchase goes on the card and the goal is done.
  function buyPot(p) {
    var price = Math.min(Math.max(saved(p.id), 0), p.target);
    if (!window.confirm("Bought " + (p.name || "it") + "?\n\nA purchase of " + money(price) + " goes on your card and this savings goal is done.")) return;
    var cat = B.categories().map(function (c) { return c.name; }).filter(function (n) { return /sav|opsparing/i.test(n); })[0] || "Other";
    change(function () {
      if (price > 0) data.card.push({ id: newId(), date: new Date().toISOString(), kind: "purchase", name: p.name || "Savings goal", amount: -price, category: cat });
      deletePot(p.id);
    });
  }

  function regularsSection() {
    return h("section", { class: "stack-8", "aria-label": "Regular payments" },
      h("div", { class: "stack-4" }, h("h2", { text: "Regular payments" }),
        h("p", { class: "muted small-13", text: "Money that comes in or goes out every week or month, like pocket money or a subscription. It's added to your card on its day." })),
      data.regulars.length ? h("div", { class: "card list" }, data.regulars.map(function (r) {
        var next = nextPaymentDay(r);
        var sub = [regularSchedule(r)];
        if (!r.moneyIn) sub.push(r.category || "Other");
        if (next) sub.push("next " + next.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }));
        return h("div", { class: "log-row card-row regular " + (r.moneyIn ? "deposit" : "purchase") },
          h("span", { class: "log-ic" }, icon(r.moneyIn ? ICON.plus : ICON.repeat, 13)),
          h("span", { class: "spend-txt" }, h("span", { text: r.name }), h("span", { class: "muted small", text: sub.join(" · ") })),
          h("span", { class: "log-amt" + (r.moneyIn ? " in" : ""), text: (r.moneyIn ? "+" : "−") + money(r.amount) }),
          h("button", { type: "button", class: "icon-btn", "aria-label": "Edit " + r.name, "data-key": "redit-" + r.id, onclick: function () { openRegularDialog(r); } }, icon(ICON.pencil, 15)));
      })) : null,
      h("button", { type: "button", class: "link-btn", "data-key": "add-regular", onclick: function () { openRegularDialog(null); } }, icon(ICON.plus, 16), "Add regular payment"));
  }

  function renderCard() {
    var bal = cardBalance();
    var now = new Date(), mStart = new Date(now.getFullYear(), now.getMonth(), 1), mEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    var thisMonth = data.card.filter(function (t) { var d = new Date(t.date); return d >= mStart && d < mEnd; });
    var moneyIn = sum(thisMonth, function (t) { return t.kind === "payout" || t.kind === "deposit" ? t.amount : 0; });
    var check = splitCheck(), moneyOut = check.spent;
    var face = h("div", { class: "card-face" + (bal < 0 ? " neg" : ""), role: "img", "aria-label": "Card balance " + money(bal) },
      h("div", { class: "row-between" }, h("b", { class: "cf-name", text: "Budget Split" }), h("span", { class: "cf-tag", text: "PRETEND CARD" })),
      h("div", { class: "row-between cf-mid" }, h("span", { class: "cf-chip" }), h("span", { class: "cf-mark" }, h("i"), h("i"))),
      h("span", { class: "cf-label", text: "Balance" }),
      h("div", { class: "cf-amt", text: money(bal) }));

    var summary = [h("h2", { text: now.toLocaleDateString(undefined, { month: "long" }) }),
      h("div", { class: "stats two" },
        h("div", { class: "stat" }, h("span", { class: "muted small", text: "Money in" }), h("span", { class: "stat-val pos", text: money(moneyIn) })),
        h("div", { class: "stat" }, h("span", { class: "muted small", text: "Spent" }), h("span", { class: "stat-val spend", text: money(moneyOut) })))];
    summary = summary.concat(splitSection(check));

    var days = {};
    data.card.forEach(function (t) { var k = ymd(new Date(t.date)); (days[k] = days[k] || []).push(t); });
    var dayKeys = Object.keys(days).sort().reverse();
    var today = ymd(now), yesterday = ymd(addDays(now, -1));
    var statement = [h("h2", { text: "Statement" })];
    if (!dayKeys.length) statement.push(h("p", { class: "muted small-14", text: "Nothing here yet. Set your balance, add money or purchases, and chore payouts from Home land here." }));
    var ICONS = { payout: "M12 5v14M6 13l6 6 6-6", deposit: ICON.plus, purchase: "M3 4h2l2.4 11h10.2L20 8H6.2M9 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM17 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2z", adjustment: "M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4" };
    dayKeys.forEach(function (k) {
      var title = k === today ? "Today" : k === yesterday ? "Yesterday" : parseYmd(k).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
      var rows = days[k].sort(function (a, b) { return a.date < b.date ? 1 : -1; }).map(function (t) {
        var time = new Date(t.date).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
        var sub = t.kind === "payout" ? "From chores" : t.kind === "deposit" ? "Added to card" : t.kind === "purchase" ? (t.category || "Other") : "Balance change";
        return h("div", { class: "log-row card-row " + t.kind },
          h("span", { class: "log-ic" }, icon(ICONS[t.kind], 13)),
          h("span", { class: "spend-txt" }, h("span", { text: t.name }), h("span", { class: "muted small", text: sub + " · " + time })),
          h("span", { class: "log-amt" + (t.amount >= 0 ? " in" : ""), text: (t.amount >= 0 ? "+" : "−") + money(Math.abs(t.amount)) }),
          t.kind === "purchase" || t.kind === "deposit" ? h("button", { type: "button", class: "icon-btn", "aria-label": "Edit " + t.name, "data-key": "cedit-" + t.id,
            onclick: function () { openCardDialog(t.kind, t); } }, icon(ICON.pencil, 15)) : null,
          h("button", { type: "button", class: "icon-btn del", "aria-label": "Delete " + t.name,
            onclick: function () { change(function () { data.card = data.card.filter(function (x) { return x.id !== t.id; }); }); } }, icon(ICON.cross, 15)));
      });
      statement.push(h("div", { class: "stack-6" }, h("span", { class: "cap", text: title }), h("div", { class: "card list" }, rows)));
    });

    replace($("view-card"), [
      pageHead("Card", "My card"),
      face,
      h("div", { class: "card-actions" },
        h("button", { type: "button", class: "btn solid", "data-key": "add-money", onclick: function () { openCardDialog("deposit", null); } }, icon(ICON.plus, 16), "Add money"),
        h("button", { type: "button", class: "btn solid", "data-key": "add-purchase", onclick: function () { openCardDialog("purchase", null); } }, icon(ICONS.purchase, 16), "Add purchase"),
        h("button", { type: "button", class: "btn", "data-key": "set-balance", onclick: function () { openCardDialog("balance", null); } }, icon(ICON.pencil, 16), "Set balance")),
      potsSection(),
      h("section", { class: "stack-12", "aria-label": "This month" }, summary),
      regularsSection(),
      h("section", { class: "stack-12", "aria-label": "Statement" }, statement)
    ]);
  }

  var cardDialog = $("card-dialog"), cardEditing = null;

  function localInputValue(d) {
    return ymd(d) + "T" + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  }
  function openCardDialog(mode, t) {
    var pot = mode === "pot", move = mode === "putin" || mode === "takeout";
    cardEditing = { mode: mode, id: t ? t.id : null, old: t && !pot && !move ? t.amount : 0, date: t && t.date ? t.date : null, dateShown: "",
      limit: mode === "putin" ? Math.max(freeMoney(), 0) : mode === "takeout" && t ? Math.max(saved(t.id), 0) : 0 };
    var purchase = mode === "purchase", deposit = mode === "deposit", entry = purchase || deposit;
    $("cd-title").textContent = purchase ? (t ? "Edit purchase" : "Add purchase") : deposit ? (t ? "Edit money added" : "Add money")
      : pot ? (t ? "Edit savings goal" : "Savings goal") : mode === "putin" ? "Put in: " + (t.name || "goal")
      : mode === "takeout" ? "Take out: " + (t.name || "goal") : "Set balance";
    $("cd-purchase").hidden = !(entry || pot);
    document.querySelectorAll("#card-dialog .cd-only-purchase").forEach(function (el) { el.hidden = !entry; });
    $("cd-cat-field").hidden = !purchase;
    $("cd-remove").hidden = !(pot && t);
    $("cd-all").hidden = !move;
    $("cd-all").textContent = (mode === "putin" ? "All free money (" : "All of it (") + money(cardEditing.limit) + ")";
    $("cd-all").disabled = cardEditing.limit <= 0;
    $("cd-name-label").textContent = deposit ? "Where from?" : pot ? "What for?" : "What did you buy?";
    $("cd-name").placeholder = deposit ? "e.g. Birthday money" : pot ? "e.g. New bike" : "e.g. Cinema";
    $("cd-amount-label").textContent = entry || move ? "Amount" : pot ? "Goal" : "On the card now";
    $("cd-name").required = entry || pot;
    $("cd-name").value = t && (entry || pot) ? t.name : "";
    $("cd-amount").value = entry ? (t ? B.plain(Math.abs(t.amount)) : "") : pot ? (t ? B.plain(t.target) : "") : move ? "" : B.plain(cardBalance());
    if (entry) {
      var names = B.categories().map(function (c) { return c.name; }).filter(Boolean);
      if (names.indexOf("Other") < 0) names.push("Other");
      if (t && t.category && names.indexOf(t.category) < 0) names.push(t.category);
      var sel = $("cd-cat"); sel.textContent = "";
      names.forEach(function (n) { sel.appendChild(h("option", { value: n, text: n })); });
      sel.value = t ? (t.category || "Other") : (names.filter(function (n) { return /want/i.test(n); })[0] || names[0]);
      $("cd-date").value = cardEditing.dateShown = localInputValue(t ? new Date(t.date) : new Date());
      $("cd-date").max = localInputValue(new Date());
    }
    updateCardAfter();
    cardDialog.showModal();
    (entry || pot ? $("cd-name") : $("cd-amount")).focus();
  }
  function updateCardAfter() {
    if (!cardEditing) return;
    var mode = cardEditing.mode, amount = B.parse($("cd-amount").value);
    if (mode === "pot") {
      $("cd-after").textContent = "Put money in from your card when you can. It stays on the card, set aside for this.";
      $("cd-after").className = "small-14 muted";
      return;
    }
    if (mode === "putin" || mode === "takeout") {
      var over = amount > cardEditing.limit + 0.005, putIn = mode === "putin";
      $("cd-after").textContent = putIn
        ? (over ? "You only have " + money(cardEditing.limit) + " free on your card." : "Free on your card: " + money(cardEditing.limit) + ". The money stays on the card, set aside.")
        : (over ? "There's only " + money(cardEditing.limit) + " in this goal." : "In this goal: " + money(cardEditing.limit) + ". Taken out, it's free to spend again.");
      $("cd-after").className = "small-14 " + (over ? "neg-text" : "muted");
      return;
    }
    var entry = mode !== "balance";
    var sign = mode === "deposit" ? 1 : -1;
    var after = entry ? cardBalance() - cardEditing.old + sign * amount : amount;
    $("cd-after").textContent = entry ? "Card after this: " + money(after) : "Shows on the statement as a balance change, so everything still adds up.";
    $("cd-after").className = "small-14 " + (after < 0 && entry ? "neg-text" : "muted");
  }
  $("cd-amount").addEventListener("input", updateCardAfter);
  $("cd-cancel").addEventListener("click", function () { cardDialog.close(); });
  $("cd-remove").addEventListener("click", function () {
    var p = data.pots.filter(function (x) { return x.id === cardEditing.id; })[0];
    if (!p) return;
    var have = Math.max(saved(p.id), 0);
    if (!window.confirm("Delete " + (p.name || "this goal") + "?" + (have > 0 ? "\n\nThe " + money(have) + " in it stays on your card, free to spend." : ""))) return;
    change(function () { deletePot(p.id); });
    cardDialog.close();
  });
  $("cd-all").addEventListener("click", function () {
    $("cd-amount").value = B.plain(cardEditing.limit);
    updateCardAfter();
  });
  $("card-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var amount = B.parse($("cd-amount").value);
    if (cardEditing.mode === "pot") {
      var potName = $("cd-name").value.trim().slice(0, 40);
      if (!potName) { $("cd-name").focus(); return; }
      if (amount <= 0) { $("cd-amount").focus(); return; }
      change(function () {
        var p = data.pots.filter(function (x) { return x.id === cardEditing.id; })[0];
        if (p) { p.name = potName; p.target = amount; }
        else data.pots.push({ id: newId(), name: potName, target: amount, created: Date.now() });
      });
      cardDialog.close();
      return;
    }
    if (cardEditing.mode === "putin" || cardEditing.mode === "takeout") {
      if (amount <= 0 || amount > cardEditing.limit + 0.005) { $("cd-amount").focus(); return; }
      var signedMove = cardEditing.mode === "putin" ? amount : -amount;
      change(function () { data.potMoves.push({ id: newId(), date: new Date().toISOString(), pot: cardEditing.id, amount: signedMove }); });
      cardDialog.close();
      return;
    }
    if (cardEditing.mode === "balance") {
      var diff = amount - cardBalance();
      if (Math.abs(diff) >= 0.005) change(function () {
        data.card.push({ id: newId(), date: new Date().toISOString(), kind: "adjustment", name: "Balance set to " + B.plain(amount), amount: diff, category: "" });
      });
      cardDialog.close();
      return;
    }
    var name = $("cd-name").value.trim();
    if (!name) { $("cd-name").focus(); return; }
    if (amount <= 0) { $("cd-amount").focus(); return; }
    // The date box only holds minutes: if it wasn't changed, keep the exact time (now, or the original).
    var when = $("cd-date").value === cardEditing.dateShown
      ? (cardEditing.date ? new Date(cardEditing.date) : new Date())
      : new Date($("cd-date").value);
    if (isNaN(when)) when = new Date();
    var deposit = cardEditing.mode === "deposit";
    var signed = deposit ? amount : -amount, category = deposit ? "" : $("cd-cat").value;
    change(function () {
      var t = data.card.filter(function (x) { return x.id === cardEditing.id; })[0];
      if (t) { t.name = name; t.amount = signed; t.category = category; t.date = when.toISOString(); }
      else data.card.push({ id: newId(), date: when.toISOString(), kind: cardEditing.mode, name: name, amount: signed, category: category });
      data.card.sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    });
    cardDialog.close();
  });

  // ---------- regular payment dialog ----------

  var regularDialog = $("regular-dialog"), regularEditing = null;

  function regularType() { return regularDialog.querySelector('input[name="rd-type"]:checked').value; }
  function openRegularDialog(r) {
    regularEditing = { id: r ? r.id : null };
    $("rd-title").textContent = r ? "Edit regular payment" : "Regular payment";
    regularDialog.querySelectorAll('input[name="rd-type"]').forEach(function (x) { x.checked = x.value === (r && r.moneyIn ? "in" : "out"); });
    $("rd-name").value = r ? r.name : "";
    $("rd-amount").value = r ? B.plain(r.amount) : "";
    var names = B.categories().map(function (c) { return c.name; }).filter(Boolean);
    if (names.indexOf("Other") < 0) names.push("Other");
    if (r && r.category && names.indexOf(r.category) < 0) names.push(r.category);
    var sel = $("rd-cat"); sel.textContent = "";
    names.forEach(function (n) { sel.appendChild(h("option", { value: n, text: n })); });
    sel.value = r && r.category ? r.category : (names.filter(function (n) { return /need/i.test(n); })[0] || names[0]);
    $("rd-every").value = r ? r.every : "week";
    fillRegularDays(r ? r.day : todayIndex());
    $("rd-delete").hidden = !r;
    updateRegularDialog();
    regularDialog.showModal();
    $("rd-name").focus();
  }
  function fillRegularDays(day) {
    var week = $("rd-every").value === "week", sel = $("rd-day");
    sel.textContent = "";
    if (week) DAYS.forEach(function (n, d) { sel.appendChild(h("option", { value: d, text: n })); });
    else {
      for (var d = 1; d <= 30; d++) sel.appendChild(h("option", { value: d, text: ordinal(d) }));
      sel.appendChild(h("option", { value: 31, text: "Last day" }));
    }
    sel.value = String(week ? Math.min(day, 6) : Math.max(day, 1));
  }
  function regularFromDialog() {
    return { every: $("rd-every").value, day: Number($("rd-day").value), start: Date.now() };
  }
  function updateRegularDialog() {
    var moneyIn = regularType() === "in";
    $("rd-cat-field").hidden = moneyIn;
    $("rd-name-label").textContent = moneyIn ? "What is it?" : "What for?";
    $("rd-name").placeholder = moneyIn ? "e.g. Pocket money" : "e.g. Music subscription";
    var today = startOfDay(new Date()), first = paymentDays(regularFromDialog(), today, addDays(today, 62))[0];
    var when = !first ? "soon" : sameDay(first, today) ? "today" : first.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
    $("rd-note").textContent = "Added to your card on its own, starting " + when + ". Deleting it stops it; what it already paid stays on the statement.";
  }
  regularDialog.querySelectorAll('input[name="rd-type"]').forEach(function (x) { x.addEventListener("change", updateRegularDialog); });
  $("rd-every").addEventListener("change", function () { fillRegularDays(Number($("rd-day").value)); updateRegularDialog(); });
  $("rd-day").addEventListener("change", updateRegularDialog);
  $("rd-cancel").addEventListener("click", function () { regularDialog.close(); });
  $("rd-delete").addEventListener("click", function () {
    var id = regularEditing.id;
    change(function () { data.regulars = data.regulars.filter(function (r) { return r.id !== id; }); });
    regularDialog.close();
  });
  $("regular-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var name = $("rd-name").value.trim().slice(0, 60), amount = B.parse($("rd-amount").value);
    if (!name) { $("rd-name").focus(); return; }
    if (amount <= 0) { $("rd-amount").focus(); return; }
    var moneyIn = regularType() === "in", sched = regularFromDialog();
    // From now on: changing a payment never adds it again on days already gone.
    var fields = { name: name, amount: amount, moneyIn: moneyIn, category: moneyIn ? "" : $("rd-cat").value, every: sched.every, day: sched.day, start: Date.now() };
    change(function () {
      var r = data.regulars.filter(function (x) { return x.id === regularEditing.id; })[0];
      if (r) Object.keys(fields).forEach(function (k) { r[k] = fields[k]; });
      else { fields.id = newId(); data.regulars.push(fields); }
    });
    if (runRegulars()) render();
    regularDialog.close();
  });

  // ---------- editor dialog ----------

  var editor = $("editor"), editing = null;

  function openEditor(kind, item, day) {
    editing = { kind: kind, id: item ? item.id : null };
    var isChore = kind === "chore";
    $("editor-title").textContent = (item ? "Edit " : "New ") + (isChore ? "chore" : "spending");
    $("ed-name-label").textContent = isChore ? "Chore" : "What for";
    $("ed-name").placeholder = isChore ? "e.g. Take out the trash" : "e.g. Cinema";
    $("ed-amount-label").textContent = isChore ? "Pays" : "Amount";
    $("ed-name").value = item ? item.name : "";
    var amt = item ? (isChore ? item.pay : item.amount) : 0;
    $("ed-amount").value = amt ? B.plain(amt) : "";
    var daySel = $("ed-day");
    daySel.textContent = "";
    DAYS.forEach(function (n, d) { daySel.appendChild(h("option", { value: d, text: n })); });
    daySel.value = item ? item.day : day;
    // Chores can be on several days; spending is on one.
    $("ed-day-field").hidden = isChore;
    $("ed-days-field").hidden = !isChore;
    editing.days = isChore ? (item ? daysOf(item) : [day]) : [];
    editing.day = item ? item.day : day;
    renderDayToggles();
    $("ed-cat-field").hidden = isChore;
    if (!isChore) {
      var names = B.categories().map(function (c) { return c.name; }).filter(Boolean);
      if (item && item.category && names.indexOf(item.category) < 0) names.push(item.category);
      var cat = $("ed-cat");
      cat.textContent = "";
      names.forEach(function (n) { cat.appendChild(h("option", { value: n, text: n })); });
      var want = names.filter(function (n) { return /want/i.test(n); })[0] || names[0] || "";
      cat.value = item ? item.category : want;
    }
    $("ed-done").checked = !!(item && item.done);
    updateDoneField();
    editor.showModal();
    $("ed-name").focus();
  }

  $("editor-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var name = $("ed-name").value.trim();
    if (!name) { $("ed-name").focus(); return; }
    var amount = B.parse($("ed-amount").value);
    var day = Number($("ed-day").value);
    if (editing.kind === "chore" && !editing.days.length) { $("ed-days").querySelector("button").focus(); return; }
    change(function () {
      if (editing.kind === "chore") {
        saveChore(editing.id, name, amount, $("ed-done").checked, editing.days.slice().sort());
      } else {
        var sp = data.spends.filter(function (x) { return x.id === editing.id; })[0];
        var category = $("ed-cat").value;
        if (sp) { sp.name = name; sp.amount = amount; sp.day = day; sp.category = category; }
        else data.spends.push({ id: newId(), day: day, name: name, amount: amount, category: category });
      }
    });
    editor.close();
  });
  $("ed-cancel").addEventListener("click", function () { editor.close(); });

  function renderDayToggles() {
    replace($("ed-days"), DAYS.map(function (n, d) {
      var on = editing.days.indexOf(d) >= 0;
      return h("button", { type: "button", class: "day-toggle" + (on ? " on" : ""), "aria-pressed": String(on), "aria-label": n,
        onclick: function () {
          editing.days = on ? editing.days.filter(function (x) { return x !== d; }) : editing.days.concat([d]);
          renderDayToggles();
          updateDoneField();
          var again = $("ed-days").children[d]; if (again) again.focus();
        } }, n.slice(0, 2));
    }));
    var n = editing.days.length;
    $("ed-all-days").textContent = n === 7 ? "Clear" : "Every day";
    $("ed-days-note").textContent = !n ? "Pick at least one day." : n > 1 ? "One chore for each day, ticked off on its own. It pays each day you do it." : "";
    $("ed-days-note").className = "small-14 " + (n ? "muted" : "neg-text");
  }
  /// "Done this week" is about the day being edited, so it shows only while that day is chosen.
  function updateDoneField() {
    var show = editing.kind === "chore" && !!editing.id && editing.days.indexOf(editing.day) >= 0;
    $("ed-done-field").hidden = !show;
    $("ed-done-label").textContent = editing.days.length > 1 ? "Done this week (" + DAYS[editing.day] + ")" : "Done this week";
  }
  $("ed-all-days").addEventListener("click", function () {
    editing.days = editing.days.length === 7 ? [] : [0, 1, 2, 3, 4, 5, 6];
    renderDayToggles();
    updateDoneField();
  });

  // ---------- settings ----------

  var settings = $("settings");

  function appearance() {
    try { var a = localStorage.getItem("appearance"); return a === "light" || a === "dark" ? a : "system"; } catch (e) { return "system"; }
  }
  function applyAppearance(a) {
    try { localStorage.setItem("appearance", a); } catch (e) {}
    if (a === "system") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = a;
    // The status bar of the home-screen app follows the page background.
    var meta = document.getElementById("theme-color");
    var dark = a === "dark" || (a === "system" && window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches);
    if (meta) meta.content = dark ? "#0F161C" : "#F2F5F7";
  }
  // ---------- sync settings ----------

  var syncUI = { host: "", code: "", step: "form", name: "", error: "", working: false };

  function ago(ms) {
    var s = Math.round((Date.now() - ms) / 1000);
    if (s < 45) return "just now";
    if (s < 3600) return Math.round(s / 60) + " min ago";
    if (s < 86400) return Math.round(s / 3600) + " h ago";
    return new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short" });
  }

  function renderSync() {
    var box = $("sync-settings");
    if (!box) return;
    var cfg = SyncClient.config();
    var kids = [h("span", { class: "cap", text: "Sync with laptop" })];

    if (cfg.host) {
      var line = SyncClient.busy() ? "Syncing…" : cfg.error ? cfg.error : cfg.last ? "Synced " + ago(cfg.last) : "Not synced yet";
      kids.push(
        h("p", { class: "sub", text: "Connected to " + (cfg.name || cfg.host) + "." }),
        h("p", { class: "small-14 " + (cfg.error && !SyncClient.busy() ? "neg-text" : "muted"), role: "status", text: line }),
        cfg.badCode ? reconnectBox() : null,
        h("div", { class: "row-gap" },
          h("button", { type: "button", class: "btn", "data-key": "sync-now", disabled: SyncClient.busy(),
            onclick: function () { SyncClient.syncNow(); } }, "Sync now"),
          h("button", { type: "button", class: "btn", "data-key": "sync-off", onclick: function () {
            if (!window.confirm("Stop syncing with the laptop?\n\nEverything stays on this device. You can connect again later.")) return;
            SyncClient.disconnect(); syncUI.step = "form"; renderSync();
          } }, "Disconnect")));
    } else if (syncUI.step === "choose") {
      kids.push(
        h("p", { class: "sub", text: "Found " + syncUI.name + ". Which data do you want to keep? The other side's is replaced." }),
        h("button", { type: "button", class: "btn solid block", "data-key": "keep-laptop", disabled: syncUI.working,
          onclick: function () { pair("laptop"); } }, "Use the laptop's data"),
        h("button", { type: "button", class: "btn block", "data-key": "keep-here", disabled: syncUI.working, onclick: function () {
          if (!window.confirm("Use this device's data?\n\nWhat's on the laptop (and any other synced device) is replaced by what's here.")) return;
          pair("here");
        } }, "Use this device's data"),
        h("button", { type: "button", class: "btn", disabled: syncUI.working, onclick: function () { syncUI.step = "form"; renderSync(); } }, "Back"));
    } else {
      var host = h("input", { type: "text", id: "sync-host", autocomplete: "off", autocapitalize: "off", spellcheck: "false",
        placeholder: "your-mac.local", value: syncUI.host, oninput: function (e) { syncUI.host = e.target.value; } });
      var code = h("input", { type: "text", id: "sync-code", autocomplete: "off", autocapitalize: "characters", spellcheck: "false",
        placeholder: "ABCD-EFGH", value: syncUI.code, oninput: function (e) { syncUI.code = e.target.value; } });
      [host, code].forEach(function (el) {
        el.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); connect(); } });
      });
      kids.push(
        h("p", { class: "sub", text: "Share chores, money and your card with Budget Split on your Mac over Wi-Fi. Turn on sync in the Mac app's Settings first: it shows the address, the code and how to install its certificate." }),
        h("div", { class: "field" }, h("label", { class: "cap", for: "sync-host", text: "Laptop address" }), host),
        h("div", { class: "field" }, h("label", { class: "cap", for: "sync-code", text: "Pairing code" }), code),
        syncUI.error ? h("p", { class: "small-14 neg-text", role: "alert", text: syncUI.error }) : null,
        h("button", { type: "button", class: "btn solid", "data-key": "sync-connect", disabled: syncUI.working, onclick: connect },
          syncUI.working ? "Connecting…" : "Connect"));
    }
    replace(box, kids);
  }

  function reconnectBox() {
    var code = h("input", { type: "text", id: "sync-newcode", autocomplete: "off", autocapitalize: "characters", spellcheck: "false",
      placeholder: "ABCD-EFGH", value: syncUI.code, oninput: function (e) { syncUI.code = e.target.value; } });
    function go() {
      if (!syncUI.code.trim()) { code.focus(); return; }
      syncUI.working = true; syncUI.error = ""; renderSync();
      SyncClient.reconnect(syncUI.code).then(function () { syncUI.code = ""; }, function (e) { syncUI.error = e.message; })
        .finally(function () { syncUI.working = false; renderSync(); });
    }
    code.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); go(); } });
    return h("div", { class: "stack-8" },
      h("div", { class: "field" }, h("label", { class: "cap", for: "sync-newcode", text: "New pairing code" }), code),
      syncUI.error ? h("p", { class: "small-14 neg-text", role: "alert", text: syncUI.error }) : null,
      h("button", { type: "button", class: "btn solid", "data-key": "sync-reconnect", disabled: syncUI.working, onclick: go },
        syncUI.working ? "Connecting…" : "Reconnect"));
  }

  function connect() {
    if (!syncUI.host.trim() || !syncUI.code.trim()) { syncUI.error = "Type in the address and the code from the Mac."; renderSync(); return; }
    syncUI.working = true; syncUI.error = ""; renderSync();
    SyncClient.test(syncUI.host, syncUI.code).then(function (res) {
      syncUI.name = res.name || syncUI.host; syncUI.step = "choose";
    }, function (e) { syncUI.error = e.message; }).finally(function () { syncUI.working = false; renderSync(); });
  }

  function pair(keep) {
    syncUI.working = true; renderSync();
    SyncClient.pair(syncUI.host, syncUI.code, keep).then(function () {
      syncUI = { host: "", code: "", step: "form", name: "", error: "", working: false };
    }, function (e) { syncUI.error = e.message; syncUI.step = "form"; }).finally(function () { syncUI.working = false; renderSync(); });
  }

  SyncClient.onStatus(function () { if (settings.open) renderSync(); });

  function openSettings() {
    renderSync();
    var current = appearance();
    settings.querySelectorAll('input[name="appearance"]').forEach(function (r) { r.checked = r.value === current; });
    settings.showModal();
  }
  settings.querySelectorAll('input[name="appearance"]').forEach(function (r) {
    r.addEventListener("change", function () { if (r.checked) applyAppearance(r.value); });
  });
  $("reset-earnings").addEventListener("click", function () { if (resetEarnings()) settings.close(); });
  $("full-reset").addEventListener("click", fullReset);
  $("reset-card").addEventListener("click", function () {
    if (!window.confirm("Reset card?\n\nThe card goes back to 0 and its statement is cleared.")) return;
    SyncMeta.get().resets.card = Date.now();
    change(function () { data.card = []; data.potMoves = []; });
    settings.close();
  });

  // ---------- tabs ----------

  function currentTab() {
    var t = location.hash.replace("#", "");
    return t === "week" || t === "goals" || t === "calendar" || t === "card" || t === "split" ? t : "home";
  }
  function showTab() {
    var tab = currentTab();
    ["home", "week", "goals", "calendar", "card", "split"].forEach(function (name) {
      $("view-" + name).hidden = name !== tab;
    });
    document.querySelectorAll(".tabs .tab").forEach(function (a) {
      if (a.dataset.tab === tab) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
  }
  window.addEventListener("hashchange", function () { showTab(); window.scrollTo(0, 0); });

  // ---------- render ----------

  function replace(root, kids) {
    root.textContent = "";
    appendKids(root, kids);
  }

  function render() {
    // Keep keyboard focus on the same control across a re-render.
    var active = document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute("data-key");
    renderHome();
    renderWeek();
    renderGoals();
    renderCalendar();
    renderCard();
    B.setWeekEarnings(earned());
    B.setAllMoney(cardBalance(), balance());
    if (active) {
      var again = document.querySelector('[data-key="' + active + '"]');
      if (again) again.focus();
    }
  }

  // ---------- sync: this device's state in the shared format (see SyncDoc.swift) ----------

  function exportDoc() {
    var meta = SyncMeta.get(), st = meta.stamps;
    function m(k) { return st[k] || 0; }
    function ms(iso) { return Date.parse(iso) || 0; }
    var budget = B.exportBudget();
    budget.m = m("budget");
    return {
      v: 1,
      resets: { earnings: meta.resets.earnings || 0, card: meta.resets.card || 0, full: meta.resets.full || 0 },
      budget: budget,
      week: { m: m("week"), weekStart: data.weekStart },
      adjust: { m: m("adjust"), amount: data.carriedBalance },
      goal: { m: m("goal"), name: data.goal ? data.goal.name : "", target: data.goal ? data.goal.target : 0 },
      chores: data.chores.map(function (c) {
        var r = { id: c.id, m: m("chores/" + c.id), day: c.day, name: c.name, pay: c.pay, done: c.done, paid: c.paid };
        if (c.group) r.group = c.group;
        return r;
      }),
      spends: data.spends.map(function (x) { return { id: x.id, m: m("spends/" + x.id), day: x.day, name: x.name, amount: x.amount, category: x.category }; }),
      log: data.log.map(function (e) {
        var r = { id: e.id, m: m("log/" + e.id), date: ms(e.date), kind: e.kind, name: e.name, amount: e.amount };
        if (e.choreId) r.choreId = e.choreId;
        if (e.goalId) r.goalId = e.goalId;
        if (e.category) r.category = e.category;
        return r;
      }),
      payouts: data.payouts.map(function (p) { return { id: p.id, m: m("payouts/" + p.id), date: ms(p.date), amount: p.amount }; }),
      card: data.card.map(function (t) { return { id: t.id, m: m("card/" + t.id), date: ms(t.date), kind: t.kind, name: t.name, amount: t.amount, category: t.category || "" }; }),
      history: data.history.map(function (r) { return { id: r.start, m: m("history/" + r.start), start: r.start, earned: r.earned || 0, spent: r.spent || 0, done: r.done || 0, total: r.total || 0, saved: r.saved || 0 }; }),
      goals: data.goals.map(function (g) {
        var r = { id: g.id, m: m("goals/" + g.id), text: g.text, period: g.period, repeats: !!g.repeats, done: g.done || null, created: g.created };
        if (g.reward > 0) r.reward = g.reward;
        return r;
      }),
      pots: data.pots.map(function (p) { return { id: p.id, m: m("pots/" + p.id), name: p.name, target: p.target, created: p.created }; }),
      potMoves: data.potMoves.map(function (x) { return { id: x.id, m: m("potMoves/" + x.id), date: ms(x.date), pot: x.pot, amount: x.amount }; }),
      regulars: data.regulars.map(function (r) {
        return { id: r.id, m: m("regulars/" + r.id), name: r.name, amount: r.amount, moneyIn: !!r.moneyIn, category: r.category || "", every: r.every, day: r.day, start: r.start };
      }),
      tombs: meta.tombs
    };
  }

  /// Takes on the merged state from the Mac.
  function applyDoc(d) {
    if (!d || !d.week) return;
    function iso(ms) { return new Date(ms).toISOString(); }
    function byDate(a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; }
    var stamps = {};
    SyncMeta.applying(function () {
      data.chores = d.chores.map(function (c) {
        stamps["chores/" + c.id] = c.m;
        var r = { id: c.id, day: c.day, name: c.name, pay: c.pay, done: !!c.done, paid: !!c.paid };
        if (c.group) r.group = c.group;
        return r;
      });
      data.spends = d.spends.map(function (x) { stamps["spends/" + x.id] = x.m; return { id: x.id, day: x.day, name: x.name, amount: x.amount, category: x.category || "" }; });
      data.log = d.log.filter(function (e) { return e.kind === "chore" || e.kind === "spend" || e.kind === "goal"; }).map(function (e) {
        stamps["log/" + e.id] = e.m;
        var r = { id: e.id, date: iso(e.date), kind: e.kind, name: e.name, amount: e.amount, choreId: e.choreId || null };
        if (e.goalId) r.goalId = e.goalId;
        if (e.category) r.category = e.category;
        return r;
      }).sort(byDate);
      data.payouts = d.payouts.map(function (p) { stamps["payouts/" + p.id] = p.m; return { id: p.id, date: iso(p.date), amount: p.amount }; }).sort(byDate);
      data.card = d.card.map(function (t) { stamps["card/" + t.id] = t.m; return { id: t.id, date: iso(t.date), kind: t.kind, name: t.name, amount: t.amount, category: t.category || "" }; }).sort(byDate);
      data.history = d.history.map(function (r) { stamps["history/" + r.id] = r.m; return { start: r.start, earned: r.earned, spent: r.spent, done: r.done, total: r.total, saved: r.saved }; })
        .sort(function (a, b) { return a.start < b.start ? -1 : 1; });
      data.weekStart = d.week.weekStart;
      data.carriedBalance = d.adjust.amount;
      data.goal = d.goal.target > 0 ? { name: d.goal.name, target: d.goal.target } : null;
      stamps.week = d.week.m; stamps.adjust = d.adjust.m; stamps.goal = d.goal.m;
      if (d.budget) { B.importBudget(d.budget); stamps.budget = d.budget.m; } else stamps.budget = SyncMeta.get().stamps.budget || 0;
      var tombs = d.tombs || {};
      if (Array.isArray(d.goals)) {
        data.goals = d.goals.filter(function (g) { return PERIODS.indexOf(g.period) >= 0; }).map(function (g) {
          stamps["goals/" + g.id] = g.m;
          return { id: g.id, text: g.text, period: g.period, repeats: !!g.repeats, done: g.done || null, created: g.created, reward: Math.max(Number(g.reward) || 0, 0) };
        });
      } else keepOurs("goals");
      if (Array.isArray(d.pots)) {
        data.pots = d.pots.map(function (p) { stamps["pots/" + p.id] = p.m; return { id: p.id, name: p.name, target: p.target, created: p.created }; });
      } else keepOurs("pots");
      if (Array.isArray(d.potMoves)) {
        data.potMoves = d.potMoves.map(function (x) { stamps["potMoves/" + x.id] = x.m; return { id: x.id, date: iso(x.date), pot: x.pot, amount: x.amount }; }).sort(byDate);
      } else keepOurs("potMoves");
      if (Array.isArray(d.regulars)) {
        data.regulars = d.regulars.filter(function (r) { return r.every === "week" || r.every === "month"; }).map(function (r) {
          stamps["regulars/" + r.id] = r.m;
          return { id: r.id, name: r.name, amount: r.amount, moneyIn: !!r.moneyIn, category: r.category || "", every: r.every, day: r.day, start: r.start };
        });
      } else keepOurs("regulars");
      // A laptop app from before this list: keep ours as it was.
      function keepOurs(kind) {
        var old = SyncMeta.get(), pre = kind + "/";
        Object.keys(old.stamps).forEach(function (k) { if (k.indexOf(pre) === 0) stamps[k] = old.stamps[k]; });
        Object.keys(old.tombs).forEach(function (k) { if (k.indexOf(pre) === 0) tombs[k] = Math.max(tombs[k] || 0, old.tombs[k]); });
      }
      SyncMeta.set({ stamps: stamps, tombs: tombs, resets: d.resets });
      save();
    });
    // Our clock may already be in a newer week than the Mac's.
    rollOverIfNeeded();
    render();
  }

  window.Tracker = { exportDoc: exportDoc, applyDoc: applyDoc, render: function () { render(); } };

  rollOverIfNeeded();
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") { rollOverIfNeeded(); render(); }
  });
  B.onChange(function () { render(); });
  showTab();
  render();
})();
