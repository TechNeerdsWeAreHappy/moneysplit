(function () {
  var KEY = "budget-split-v3";
  var PRESET_MINE = [
    ["Needs", 40],
    ["Savings", 20],
    ["Whatever you want", 40]
  ];
  var PRESET_503020 = [
    ["Needs", 50],
    ["Wants", 30],
    ["Savings", 20]
  ];
  var PRESET_GTA = [
    ["Money makers", 40],
    ["Essentials", 20],
    ["Savings", 15],
    ["Fun", 25]
  ];

  // state.income is the monthly income the user typed. state.source picks what gets split:
  // "month" (that income), "week" (this week's chore earnings) or "all" (card + money to be paid).
  // The last two come from tracker.js through window.BudgetSplit.
  var state = { income: 1000, unit: "$", items: [], source: "month" };
  var weekEarnings = 0;
  var cardMoney = 0, owedMoney = 0;
  var SOURCES = {
    month: "Monthly income",
    week: "Earned this week",
    all: "All my money"
  };
  var listeners = [];
  var nextId = 1;

  function makeItems(list) {
    return list.map(function (p) { return { id: nextId++, name: p[0], pct: p[1] }; });
  }

  try {
    var saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && Array.isArray(saved.items) && saved.items.length &&
        typeof saved.income === "number" && isFinite(saved.income)) {
      state.income = saved.income;
      state.unit = typeof saved.unit === "string" ? saved.unit.slice(0, 6) : "";
      state.source = SOURCES.hasOwnProperty(saved.source) ? saved.source : (saved.useWeek === true ? "week" : "month");
      state.items = saved.items.map(function (it) {
        return {
          id: nextId++,
          name: String(it.name || "Category").slice(0, 40),
          pct: isFinite(it.pct) ? Number(it.pct) : 0
        };
      });
    }
  } catch (e) {}
  // Upgrade: a saved copy of an earlier "My split" becomes the current one.
  var EARLIER_MINE = [
    [["Needs", 50], ["Savings", 10], ["Emergency", 20], ["Whatever you want", 20]],
    [["Needs", 50], ["Savings", 20], ["Whatever you want", 30]]
  ];
  if (EARLIER_MINE.some(function (old) {
    return state.items.length === old.length && state.items.every(function (it, i) {
      return it.name === old[i][0] && it.pct === old[i][1];
    });
  })) {
    state.items = makeItems(PRESET_MINE);
    save();
  }
  if (!state.items.length) state.items = makeItems(PRESET_MINE);

  var lastSaved = null;
  function save() {
    var json = JSON.stringify({
      income: state.income,
      unit: state.unit,
      useWeek: state.source === "week",
      source: state.source,
      items: state.items.map(function (i) { return { name: i.name, pct: i.pct }; })
    });
    if (json === lastSaved) return;
    // Remember when the split changed, for Wi-Fi sync (sync.js).
    if (lastSaved !== null && window.SyncMeta) { SyncMeta.touch("budget"); SyncMeta.save(); SyncMeta.changed(); }
    lastSaved = json;
    try { localStorage.setItem(KEY, json); } catch (e) {}
  }

  function parse(v) {
    var n = parseFloat(String(v).replace(/\s/g, "").replace(",", "."));
    return isFinite(n) && n >= 0 ? n : 0;
  }
  function plain(n) { return String(Math.round(n * 100) / 100); }
  function fmt(n) {
    try { return n.toLocaleString(undefined, { maximumFractionDigits: 2 }); }
    catch (e) { return plain(n); }
  }
  function withUnit(text) { return state.unit ? text + " " + state.unit : text; }

  var $ = function (id) { return document.getElementById(id); };
  var rowsEl = $("rows"), barEl = $("bar"), incomeEl = $("income"), unitEl = $("unit");
  var restTo = $("rest-to");
  var goalCat = $("goal-cat"), goalAmt = $("goal-amt"), goalResult = $("goal-result");

  function allMoney() { return Math.max(cardMoney + owedMoney, 0); }
  function inc() {
    if (state.source === "week") return weekEarnings;
    if (state.source === "all") return allMoney();
    return state.income;
  }
  function amountOf(item) { return inc() * item.pct / 100; }

  function rowEl(item, index) {
    var d = document.createElement("div");
    d.className = "row";
    d.dataset.id = item.id;
    d.innerHTML =
      '<div class="name"><span class="dot"></span>' +
      '<input type="text" data-f="name" maxlength="40" autocomplete="off"></div>' +
      '<input type="text" inputmode="decimal" class="num pct" data-f="pct" autocomplete="off">' +
      '<input type="text" inputmode="decimal" class="num amt" data-f="amt" autocomplete="off">' +
      '<button type="button" class="rm" data-f="rm">\u00d7</button>';
    d.querySelector(".dot").style.background = "var(--c" + (index % 8 + 1) + ")";
    var nameIn = d.querySelector('[data-f="name"]');
    nameIn.value = item.name;
    nameIn.id = "name-" + item.id;
    nameIn.setAttribute("aria-label", "Category name");
    var pctIn = d.querySelector('[data-f="pct"]');
    pctIn.value = plain(item.pct);
    pctIn.id = "pct-" + item.id;
    pctIn.setAttribute("aria-label", "Percent of income for " + item.name);
    var amtIn = d.querySelector('[data-f="amt"]');
    amtIn.value = plain(amountOf(item));
    amtIn.id = "amt-" + item.id;
    amtIn.setAttribute("aria-label", "Amount for " + item.name);
    var rm = d.querySelector(".rm");
    rm.setAttribute("aria-label", "Remove " + item.name);
    return d;
  }

  function render() {
    rowsEl.textContent = "";
    state.items.forEach(function (it, i) { rowsEl.appendChild(rowEl(it, i)); });
    incomeEl.value = plain(inc());
    incomeEl.readOnly = state.source !== "month";
    $("income-label").textContent = SOURCES[state.source];
    Object.keys(SOURCES).forEach(function (k) {
      $("src-" + k).setAttribute("aria-pressed", String(state.source === k));
    });
    var note = $("income-note");
    note.hidden = state.source !== "all";
    note.textContent = "Card " + withUnit(fmt(cardMoney)) + " + to be paid " + withUnit(fmt(owedMoney));
    unitEl.value = state.unit;
    update();
  }

  function itemById(id) {
    for (var i = 0; i < state.items.length; i++) if (String(state.items[i].id) === String(id)) return state.items[i];
    return null;
  }

  function update() {
    var sum = 0;
    state.items.forEach(function (it) { sum += it.pct; });
    var diff = 100 - sum;
    var balanced = Math.abs(diff) < 0.005;

    // bar
    barEl.textContent = "";
    var scale = Math.max(sum, 100);
    state.items.forEach(function (it, i) {
      if (it.pct <= 0) return;
      var s = document.createElement("div");
      s.className = "seg";
      s.style.width = (it.pct / scale * 100) + "%";
      s.style.background = "var(--c" + (i % 8 + 1) + ")";
      s.title = it.name + ": " + plain(it.pct) + "%";
      barEl.appendChild(s);
    });

    // totals
    $("tot-pct").textContent = plain(sum) + "%";
    $("tot-amt").textContent = fmt(inc() * sum / 100);
    $("amt-head").textContent = state.unit ? "Amount (" + state.unit + ")" : "Amount";

    // status
    var msg = $("msg");
    var fix = $("fix");
    if (balanced) {
      msg.className = "msg ok";
      msg.textContent = "All of your income is assigned.";
      fix.hidden = true;
    } else if (diff > 0) {
      msg.className = "msg warn";
      msg.textContent = plain(diff) + "% (" + withUnit(fmt(inc() * diff / 100)) + ") is not assigned yet.";
      fix.hidden = false;
    } else {
      msg.className = "msg bad";
      msg.textContent = "Over by " + plain(-diff) + "% (" + withUnit(fmt(inc() * -diff / 100)) + ").";
      fix.hidden = false;
    }

    // remainder target list
    var keep = restTo.value;
    restTo.textContent = "";
    state.items.forEach(function (it) {
      var o = document.createElement("option");
      o.value = it.id;
      o.textContent = it.name || "Unnamed";
      restTo.appendChild(o);
    });
    if (keep && itemById(keep)) restTo.value = keep;
    else if (state.items.length) restTo.value = state.items[state.items.length - 1].id;

    refreshGoalOptions();
    updateGoal();
    save();
    listeners.forEach(function (fn) { fn(); });
  }

  // Work backwards: how much income is needed to reach a target in one category
  function refreshGoalOptions() {
    var keep = goalCat.value;
    goalCat.textContent = "";
    state.items.forEach(function (it) {
      var o = document.createElement("option");
      o.value = it.id;
      o.textContent = it.name || "Unnamed";
      goalCat.appendChild(o);
    });
    if (keep && itemById(keep)) {
      goalCat.value = keep;
    } else {
      var pick = null;
      state.items.forEach(function (it) {
        if (!pick && /fun|want/i.test(it.name)) pick = it;
      });
      pick = pick || state.items[0];
      if (pick) goalCat.value = pick.id;
    }
  }

  function goalNote(text) {
    var p = document.createElement("p");
    p.className = "note";
    p.textContent = text;
    goalResult.appendChild(p);
  }

  function updateGoal() {
    goalResult.textContent = "";
    var item = itemById(goalCat.value);
    if (!item) return;
    var name = item.name || "this category";
    var want = parse(goalAmt.value);
    if (!goalAmt.value.trim() || want <= 0) {
      goalNote("Type how much you want in " + name + " each month.");
      return;
    }
    if (item.pct <= 0) {
      goalNote(name + " has 0%, so it never gets any money. Give it a percentage above 0 first.");
      return;
    }
    var need = Math.ceil(want / item.pct * 10000 - 1e-9) / 100;

    var lead = document.createElement("p");
    lead.className = "goal-need";
    lead.textContent = "To get " + withUnit(fmt(want)) + " in " + name + ", you need to earn";
    goalResult.appendChild(lead);

    var big = document.createElement("div");
    big.className = "goal-big";
    big.textContent = withUnit(fmt(need)) + " a month";
    goalResult.appendChild(big);

    var list = document.createElement("ul");
    list.className = "goal-list";
    state.items.forEach(function (it, i) {
      var li = document.createElement("li");
      if (it.id === item.id) li.className = "hit";
      var dot = document.createElement("span");
      dot.className = "dot";
      dot.style.background = "var(--c" + (i % 8 + 1) + ")";
      var n = document.createElement("span");
      n.textContent = it.name || "Unnamed";
      var p = document.createElement("span");
      p.className = "gp";
      p.textContent = plain(it.pct) + "%";
      var a = document.createElement("span");
      a.className = "ga";
      a.textContent = fmt(need * it.pct / 100);
      li.appendChild(dot);
      li.appendChild(n);
      li.appendChild(p);
      li.appendChild(a);
      list.appendChild(li);
    });
    goalResult.appendChild(list);

    var use = document.createElement("button");
    use.type = "button";
    use.className = "btn solid";
    use.textContent = "Use this as my income";
    use.addEventListener("click", function () {
      state.source = "month";
      state.income = need;
      render();
    });
    goalResult.appendChild(use);
  }

  goalCat.addEventListener("change", updateGoal);
  goalAmt.addEventListener("input", updateGoal);

  rowsEl.addEventListener("input", function (e) {
    var t = e.target;
    var f = t.dataset && t.dataset.f;
    if (!f) return;
    var row = t.closest(".row");
    var item = itemById(row.dataset.id);
    if (!item) return;
    if (f === "name") {
      item.name = t.value;
    } else if (f === "pct") {
      item.pct = parse(t.value);
      row.querySelector('[data-f="amt"]').value = plain(amountOf(item));
    } else if (f === "amt") {
      var a = parse(t.value);
      item.pct = inc() > 0 ? a / inc() * 100 : 0;
      row.querySelector('[data-f="pct"]').value = plain(item.pct);
    }
    update();
  });

  rowsEl.addEventListener("click", function (e) {
    var t = e.target;
    if (!t.dataset || t.dataset.f !== "rm") return;
    var row = t.closest(".row");
    state.items = state.items.filter(function (it) { return String(it.id) !== row.dataset.id; });
    render();
  });

  incomeEl.addEventListener("input", function () {
    if (state.source !== "month") return;
    state.income = parse(incomeEl.value);
    state.items.forEach(function (it) {
      var row = rowsEl.querySelector('.row[data-id="' + it.id + '"]');
      if (row) row.querySelector('[data-f="amt"]').value = plain(amountOf(it));
    });
    update();
  });

  unitEl.addEventListener("input", function () {
    state.unit = unitEl.value.trim();
    update();
  });

  $("add").addEventListener("click", function () {
    var item = { id: nextId++, name: "New category", pct: 0 };
    state.items.push(item);
    render();
    var inp = $("name-" + item.id);
    if (inp) { inp.focus(); inp.select(); }
  });

  $("preset-mine").addEventListener("click", function () {
    state.items = makeItems(PRESET_MINE);
    render();
  });
  $("preset-503020").addEventListener("click", function () {
    state.items = makeItems(PRESET_503020);
    render();
  });
  $("preset-gta").addEventListener("click", function () {
    state.items = makeItems(PRESET_GTA);
    render();
  });

  $("rest-apply").addEventListener("click", function () {
    var sum = 0;
    state.items.forEach(function (it) { sum += it.pct; });
    var diff = 100 - sum;
    var item = itemById(restTo.value);
    if (!item) return;
    item.pct = Math.max(0, item.pct + diff);
    var keep = restTo.value;
    render();
    restTo.value = keep;
  });

  Object.keys(SOURCES).forEach(function (k) {
    $("src-" + k).addEventListener("click", function () { state.source = k; save(); render(); });
  });

  // Bridge for tracker.js: categories, unit and savings share, plus this week's earnings coming back.
  window.BudgetSplit = {
    unit: function () { return state.unit; },
    withUnit: withUnit,
    fmt: fmt,
    plain: plain,
    parse: parse,
    categories: function () { return state.items.map(function (i) { return { name: i.name, pct: i.pct }; }); },
    savingsRate: function () {
      var pct = 0;
      state.items.forEach(function (i) { if (/sav|opsparing/i.test(i.name)) pct += i.pct; });
      return Math.min(Math.max(pct, 0), 100) / 100;
    },
    setWeekEarnings: function (v) {
      if (v === weekEarnings) return;
      weekEarnings = v;
      if (state.source === "week") render();
    },
    setAllMoney: function (card, owed) {
      if (card === cardMoney && owed === owedMoney) return;
      cardMoney = card;
      owedMoney = owed;
      if (state.source === "all") render();
    },
    onChange: function (fn) { listeners.push(fn); },
    // For sync: the split in the shared format, and taking one on from another device.
    exportBudget: function () {
      return { income: state.income, source: state.source, unit: state.unit,
        items: state.items.map(function (i) { return { name: i.name, pct: i.pct }; }) };
    },
    importBudget: function (b) {
      if (!b || !Array.isArray(b.items)) return;
      if (typeof b.income === "number" && isFinite(b.income)) state.income = b.income;
      if (SOURCES.hasOwnProperty(b.source)) state.source = b.source;
      state.unit = String(b.unit || "").slice(0, 6);
      var same = b.items.length === state.items.length && b.items.every(function (it, i) {
        return it.name === state.items[i].name && it.pct === state.items[i].pct;
      });
      if (!same) {
        state.items = b.items.map(function (it, i) {
          return { id: state.items[i] ? state.items[i].id : nextId++, name: String(it.name || "").slice(0, 40), pct: isFinite(it.pct) ? it.pct : 0 };
        });
      }
      save();
      render();
    }
  };

  // The split as it was loaded counts as saved, so only real changes get a new sync stamp.
  save();
  render();
})();