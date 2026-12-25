// 每日任務、成就、音效與震動（全部本機儲存，登入帳號時隨雲端存檔同步）
var Snd = (function () {
  var KEY = "party_snd_v1", st = { on: 1, vib: 1 }, ctx = null, lastTick = -1;
  try { var s = JSON.parse(localStorage.getItem(KEY)); if (s) st = s; } catch (e) {}
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} }
  function ac() {
    if (!ctx) { var C = window.AudioContext || window.webkitAudioContext; if (!C) return null; try { ctx = new C(); } catch (e) { return null; } }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }
  function beep(f, d, type, vol, at) {
    var c = ac(); if (!c) return;
    var o = c.createOscillator(), g = c.createGain(), t = c.currentTime + (at || 0);
    o.type = type || "square"; o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(vol || 0.05, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + d + 0.02);
  }
  var P = {
    click: [[440, .03, "square", .02]],
    tick: [[880, .07, "square", .05]],
    chat: [[660, .04, "triangle", .03]],
    start: [[523, .08], [659, .08, 0, 0, .09], [784, .14, 0, 0, .18]],
    win: [[523, .1], [659, .1, 0, 0, .1], [784, .1, 0, 0, .2], [1047, .25, 0, 0, .3]],
    lose: [[392, .15, "triangle", .06], [330, .15, "triangle", .06, .15], [262, .3, "triangle", .06, .3]],
    coin: [[988, .06], [1319, .16, 0, 0, .07]],
    ach: [[784, .1], [988, .1, 0, 0, .1], [1175, .1, 0, 0, .2], [1568, .3, 0, 0, .3]]
  };
  var V = { tick: 15, start: [30, 40, 30], win: [60, 40, 60, 40, 120], lose: [200], coin: 25, ach: [50, 40, 50, 40, 150] };
  return {
    play: function (n) {
      if (st.on) (P[n] || []).forEach(function (x) { beep(x[0], x[1], x[2], x[3], x[4]); });
      if (st.vib && V[n] && navigator.vibrate) { try { navigator.vibrate(V[n]); } catch (e) {} }
    },
    tick: function (sec) { if (sec >= 1 && sec <= 3 && sec !== lastTick) { lastTick = sec; this.play("tick"); } if (sec > 3) lastTick = -1; },
    state: function () { return st; },
    toggle: function () { st.on = st.on ? 0 : 1; st.vib = st.on; save(); this.mount(); if (st.on) this.play("coin"); },
    mount: function () {
      var b = document.getElementById("btn-snd");
      if (!b) {
        var host = document.querySelector(".header-btns") || document.querySelector(".pixel-top"); if (!host) return;
        b = document.createElement("button"); b.id = "btn-snd"; b.onclick = function () { Snd.toggle(); }; host.appendChild(b);
      }
      b.innerText = st.on ? "🔊 音效" : "🔇 靜音";
    }
  };
})();

var Quest = (function () {
  var KEY = "party_prog_v1";
  var CAT = { lie: "party", bingo: "party", auction: "party", rich: "party", wave: "party", mem: "party", ty: "party", ab: "logic", "case": "logic", soup: "logic", spy: "logic", wolf: "logic", bomb: "duel", loot: "duel", dice: "duel", reflex: "duel", navy: "duel", gomoku: "duel", fake: "draw", soul: "draw", tele: "draw" };
  var CATN = { party: "派對", logic: "推理", duel: "對戰", draw: "畫畫" }, TOTAL = Object.keys(CAT).length;
  var POOL = [
    { id: "play2", t: "玩 2 局任意遊戲", goal: 2, r: [2, 15] }, { id: "play4", t: "玩 4 局任意遊戲", goal: 4, r: [3, 25] },
    { id: "diff3", t: "玩 3 款不同的遊戲", goal: 3, r: [3, 25] }, { id: "win1", t: "在多人遊戲拿 1 次第 1 名", goal: 1, r: [3, 25] },
    { id: "top3", t: "在多人遊戲進前三名 2 次", goal: 2, r: [2, 20] }, { id: "multi", t: "玩 1 局 3 人以上的遊戲", goal: 1, r: [2, 15] },
    { id: "c_party", t: "玩 1 局「派對」類遊戲", goal: 1, r: [2, 15] }, { id: "c_logic", t: "玩 1 局「推理」類遊戲", goal: 1, r: [2, 15] },
    { id: "c_duel", t: "玩 1 局「對戰」類遊戲", goal: 1, r: [2, 15] }, { id: "c_draw", t: "玩 1 局「畫畫」類遊戲", goal: 1, r: [2, 15] }
  ];
  var BONUS = [3, 30];
  var ACH = [
    { id: "g1", n: "初來乍到", d: "完成第 1 局遊戲", c: 10, ok: function (P) { return P.s.games >= 1; } },
    { id: "g20", n: "派對動物", d: "累計玩 20 局", c: 30, ok: function (P) { return P.s.games >= 20; } },
    { id: "g100", n: "百戰老手", d: "累計玩 100 局", c: 100, ok: function (P) { return P.s.games >= 100; } },
    { id: "w1", n: "初嚐勝利", d: "在多人遊戲拿第 1 名", c: 20, ok: function (P) { return P.s.wins >= 1; } },
    { id: "w10", n: "常勝軍", d: "累計拿 10 次第 1 名", c: 60, ok: function (P) { return P.s.wins >= 10; } },
    { id: "w50", n: "傳說贏家", d: "累計拿 50 次第 1 名", c: 150, ok: function (P) { return P.s.wins >= 50; } },
    { id: "ws3", n: "三連勝", d: "連續 3 局拿第 1 名", c: 60, ok: function (P) { return P.s.maxws >= 3; } },
    { id: "big", n: "人氣王", d: "6 人以上的局拿第 1 名", c: 50, ok: function (P) { return P.s.big >= 1; } },
    { id: "d10", n: "嚐鮮者", d: "玩過 10 款不同的遊戲", c: 50, ok: function (P) { return Object.keys(P.s.by).length >= 10; } },
    { id: "dall", n: "遊戲收藏家", d: "玩遍全部 " + TOTAL + " 款遊戲", c: 120, ok: function (P) { return Object.keys(P.s.by).length >= TOTAL; } },
    { id: "cats", n: "全能玩家", d: "派對、推理、對戰、畫畫四類都玩過", c: 40, ok: function (P) { return Object.keys(P.s.cat).length >= 4; } },
    { id: "c_draw", n: "靈魂畫手", d: "玩 5 局畫畫類遊戲", c: 30, ok: function (P) { return (P.s.cat.draw || 0) >= 5; } },
    { id: "c_logic", n: "推理大師", d: "玩 5 局推理類遊戲", c: 30, ok: function (P) { return (P.s.cat.logic || 0) >= 5; } },
    { id: "c_duel", n: "對戰狂人", d: "玩 5 局對戰類遊戲", c: 30, ok: function (P) { return (P.s.cat.duel || 0) >= 5; } },
    { id: "c_party", n: "派對咖", d: "玩 5 局派對類遊戲", c: 30, ok: function (P) { return (P.s.cat.party || 0) >= 5; } },
    { id: "night", n: "夜貓子", d: "在凌晨 0～5 點玩完一局", c: 20, ok: function (P) { return P.s.night >= 1; } },
    { id: "dq1", n: "勤勞小幫手", d: "完成一次當天全部的每日任務", c: 30, ok: function (P) { return P.dq >= 1; } },
    { id: "dq7", n: "任務達人", d: "累計 7 天完成全部每日任務", c: 100, ok: function (P) { return P.dq >= 7; } },
    { id: "st3", n: "常來坐坐", d: "連續 3 天來到大廳", c: 30, ok: function (P) { return P.maxst >= 3; } },
    { id: "st7", n: "忠實玩家", d: "連續 7 天來到大廳", c: 80, ok: function (P) { return P.maxst >= 7; } }
  ];
  function dkey(d) { d = d || new Date(); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); }
  function load() {
    var P = null; try { P = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
    P = P || {};
    P.s = P.s || {}; ["games", "wins", "top3", "ws", "maxws", "big", "night"].forEach(function (k) { P.s[k] = P.s[k] || 0; });
    P.s.by = P.s.by || {}; P.s.cat = P.s.cat || {}; P.ach = P.ach || {}; P.dq = P.dq || 0; P.st = P.st || 0; P.maxst = P.maxst || 0;
    var t = dkey();
    if (P.date !== t) { P.date = t; P.q = pick(t); P.prog = {}; P.dg = []; P.claimed = {}; P.bonus = 0; P.dqDone = 0; }
    return P;
  }
  function save(P) { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (e) {} if (window.Acct) Acct.touch(); }
  function pick(t) {
    var h = 7; for (var i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) % 2147483647;
    var a = POOL.map(function (q) { return q.id; });
    for (var j = a.length - 1; j > 0; j--) { h = (h * 48271) % 2147483647; var k = h % (j + 1), x = a[j]; a[j] = a[k]; a[k] = x; }
    var out = [];
    a.forEach(function (id) {
      if (out.length >= 3) return;
      if ((id === "play4" && out.indexOf("play2") >= 0) || (id === "play2" && out.indexOf("play4") >= 0)) return;
      out.push(id);
    });
    return out;
  }
  function def(id) { return POOL.filter(function (q) { return q.id === id; })[0]; }
  function prog(P, id) { return id === "diff3" ? P.dg.length : (P.prog[id] || 0); }
  function wallet(f, c) { if (typeof addToPetWallet === "function") addToPetWallet(f, c); if (typeof syncHubPetStatus === "function") { try { syncHubPetStatus(); } catch (e) {} } }
  function checkAch(P) {
    var lines = [];
    ACH.forEach(function (a) { if (!P.ach[a.id] && a.ok(P)) { P.ach[a.id] = Date.now(); wallet(0, a.c); lines.push("🏅 解鎖成就「" + a.n + "」💰+" + a.c); } });
    return lines;
  }
  function day(P) {
    var t = dkey();
    if (P.last !== t) {
      var y = new Date(); y.setDate(y.getDate() - 1);
      P.st = P.last === dkey(y) ? P.st + 1 : 1; P.last = t; P.maxst = Math.max(P.maxst, P.st);
    }
  }
  function record(page, rank, n, score) {
    var P = load(); day(P);
    var cat = CAT[page], real = n >= 2 && score > 0, win = real && rank === 1, top3 = real && rank <= 3, lines = [];
    P.s.games++; P.s.by[page] = (P.s.by[page] || 0) + 1; if (cat) P.s.cat[cat] = (P.s.cat[cat] || 0) + 1;
    if (win) { P.s.wins++; P.s.ws++; P.s.maxws = Math.max(P.s.maxws, P.s.ws); if (n >= 6) P.s.big++; } else if (real) P.s.ws = 0;
    if (top3) P.s.top3++;
    var h = new Date().getHours(); if (h < 5) P.s.night++;
    if (P.dg.indexOf(page) < 0) P.dg.push(page);
    P.q.forEach(function (id) {
      var d = def(id), inc = 0;
      if (id === "play2" || id === "play4") inc = 1; else if (id === "win1") inc = win ? 1 : 0; else if (id === "top3") inc = top3 ? 1 : 0;
      else if (id === "multi") inc = n >= 3 ? 1 : 0; else if (id.indexOf("c_") === 0) inc = ("c_" + cat) === id ? 1 : 0;
      if (inc) P.prog[id] = Math.min(d.goal, (P.prog[id] || 0) + inc);
    });
    var before = lines.length;
    var done = P.q.filter(function (id) { return prog(P, id) >= def(id).goal; });
    if (done.length) lines.push("📋 每日任務完成 " + done.length + " / " + P.q.length + "（回大廳領獎勵）");
    if (done.length === P.q.length && !P.dqDone) { P.dqDone = 1; P.dq++; }
    lines = lines.concat(checkAch(P));
    save(P);
    Snd.play(lines.some(function (l) { return l.indexOf("🏅") === 0; }) ? "ach" : (top3 ? "win" : "lose"));
    return lines.join("\n");
  }
  function claim(id) {
    var P = load(), d = def(id);
    if (id === "_bonus") {
      if (P.bonus || !P.q.every(function (q) { return prog(P, q) >= def(q).goal; })) return;
      P.bonus = 1; wallet(BONUS[0], BONUS[1]);
    } else {
      if (!d || P.claimed[id] || prog(P, id) < d.goal) return;
      P.claimed[id] = 1; wallet(d.r[0], d.r[1]);
    }
    save(P); Snd.play("coin"); renderLobby();
  }
  function renderLobby() {
    var box = document.getElementById("quest-list"); if (!box) return;
    var P = load(); day(P); var ach = checkAch(P); save(P);
    if (ach.length) { Snd.play("ach"); toast(ach.join("　")); }
    var h = P.q.map(function (id) {
      var d = def(id), p = prog(P, id), ok = p >= d.goal;
      return '<div class="q-row ' + (ok ? "ok" : "") + '"><div class="q-t">' + d.t + '<small>🍖' + d.r[0] + ' 💰' + d.r[1] + '</small><div class="q-bar"><i style="width:' + Math.round(p / d.goal * 100) + '%"></i></div></div><div class="q-p">' + p + '/' + d.goal + '</div>' +
        (P.claimed[id] ? '<span class="q-done">✔ 已領</span>' : '<button class="q-btn" ' + (ok ? "" : "disabled") + ' onclick="Quest.claim(\'' + id + '\')">領取</button>') + '</div>';
    }).join("");
    var all = P.q.every(function (q) { return prog(P, q) >= def(q).goal; });
    h += '<div class="q-row bonus ' + (all ? "ok" : "") + '"><div class="q-t">⭐ 全部完成額外獎勵<small>🍖' + BONUS[0] + ' 💰' + BONUS[1] + '</small></div>' + (P.bonus ? '<span class="q-done">✔ 已領</span>' : '<button class="q-btn" ' + (all ? "" : "disabled") + ' onclick="Quest.claim(\'_bonus\')">領取</button>') + '</div>';
    box.innerHTML = h;
    var n = Object.keys(P.ach).length, b = document.getElementById("ach-btn"); if (b) b.innerText = "🏅 成就 " + n + " / " + ACH.length;
    var s = document.getElementById("q-streak"); if (s) s.innerText = "🔥 連續來訪 " + P.st + " 天";
  }
  function openAch() {
    var P = load(), m = document.getElementById("m-ach");
    if (!m) { m = document.createElement("div"); m.id = "m-ach"; m.className = "modal hidden"; document.body.appendChild(m); }
    var rows = ACH.map(function (a) {
      var u = P.ach[a.id];
      return '<div class="a-row ' + (u ? "on" : "") + '"><span class="a-i">' + (u ? "🏅" : "🔒") + '</span><div><b>' + a.n + '</b><div class="a-d">' + a.d + '</div></div><span class="a-c">💰' + a.c + '</span></div>';
    }).join("");
    var s = P.s;
    m.innerHTML = '<div class="modal-box" style="max-height:85vh;overflow:auto;"><h2>🏅 成就</h2><div class="a-sum">累計 ' + s.games + ' 局　第 1 名 ' + s.wins + ' 次　玩過 ' + Object.keys(s.by).length + ' / ' + TOTAL + ' 款　最長連勝 ' + s.maxws + '</div>' + rows + '<button class="btn btn-primary" style="margin-top:12px;" onclick="document.getElementById(\'m-ach\').classList.add(\'hidden\')">關閉</button></div>';
    m.classList.remove("hidden");
  }
  function toast(t) {
    var e = document.createElement("div"); e.className = "q-toast"; e.innerText = t; document.body.appendChild(e);
    setTimeout(function () { e.style.opacity = 0; }, 3500); setTimeout(function () { e.remove(); }, 4200);
  }
  document.addEventListener("DOMContentLoaded", function () {
    Snd.mount();
    document.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("button,.btn")) Snd.play("click"); });
    renderLobby();
  });
  return { record: record, claim: claim, openAch: openAch, render: renderLobby };
})();
