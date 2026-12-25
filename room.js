// 派對遊戲共用房間：配對、聊天、斷線重連、結算獎勵
// 玩家操作丟進 actions，由房主依序處理，避免多人同時寫入打架
const Party = (() => {
  const ICONS = { soup_rooms: "turtle", bingo_rooms: "crystal", bomb_rooms: "bomb", auction_rooms: "gem", rich_rooms: "dice", loot_rooms: "chest", dice_rooms: "skull", wave_rooms: "spk2", reflex_rooms: "hourglass", fake_rooms: "magnifier", soul_rooms: "scroll", tele_rooms: "mail", mem_rooms: "crystal", navy_rooms: "skull", wolf_rooms: "sword", ty_rooms: "chat", gomoku_rooms: "crown" };
  let G, roomCode = "", roomRef = null, room = null, joined = false, offset = 0, connRef = null;
  const $ = id => document.getElementById(id);
  const now = () => Date.now() + offset;
  const players = () => (room && room.players) || {};

  const env = {
    now,
    get uid() { return myId; },
    get isHost() { return room && room.host === myId; },
    present: id => !!players()[id],
    online: id => !!players()[id] && players()[id].online !== false,
    name: id => (players()[id] && players()[id].name) || (room.names && room.names[id]) || "玩家",
    act: a => { if (roomRef && room && room.state === "play") roomRef.child("actions").push({ uid: myId, a }); }
  };

  const show = (id, on) => $(id).classList.toggle("hidden", !on);

  function shell() {
    const cfg = (G.cfg || []).map(c => `<label style="color:#ffbe0b;font-weight:bold;display:block;margin-bottom:6px;">${c.label}</label>
      <select id="cfg-${c.id}">${c.options.map(o => `<option value="${o[0]}">${o[1]}</option>`).join("")}</select>`).join("");
    document.body.insertAdjacentHTML("afterbegin", `
<header><div class="logo"><span data-pix="${ICONS[G.node]||"star"}" data-s="26"></span>${G.title}</div><div class="header-btns">
  <a href="index.html"><span data-pix="house" data-s="18"></span>大廳</a><button id="btn-rule"><span data-pix="book" data-s="18"></span>規則</button><button class="danger hidden" id="btn-leave"><span data-pix="door" data-s="18"></span>離開</button></div></header>
<div id="live-scores" class="hidden"></div>
<div class="main-wrap">
  <div class="game-area" id="v-lobby">
    <h2>設定你的角色</h2><div class="av-grid" id="av-grid"></div>
    <label class="btn btn-sec" style="text-align:center;display:block;"><span data-pix="camera" data-s="20"></span>上傳自訂圖片頭貼<input type="file" accept="image/*" style="display:none" onchange="uploadAv(this)"></label>
    <input type="text" id="in-name" placeholder="輸入你的大名..." maxlength="10" oninput="saveProfile()">
    <button class="btn btn-primary" id="btn-quick"><span data-pix="dice" data-s="20"></span>隨機配對（公開房）</button>
    <button class="btn btn-green" id="btn-create"><span data-pix="house" data-s="20"></span>建立私人房間</button>
    <div style="display:flex;gap:8px;"><input type="text" id="in-code" placeholder="輸入4碼房號" maxlength="4" style="margin-bottom:0;text-transform:uppercase;">
      <button class="btn btn-sec" id="btn-join" style="width:120px;margin-bottom:0;">加入</button></div>
  </div>
  <div class="game-area hidden" id="v-game">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px;">
      <div>房號：<b id="ui-code" style="color:#ffbe0b;font-size:1.2rem;"></b> <span id="ui-pub" style="font-size:0.85rem;color:#ff7597;"></span></div>
      <span class="room-tools"><button class="btn btn-sec" id="btn-invite" style="width:auto;padding:6px 12px;margin:0;font-size:0.85rem;"><span data-pix="mail" data-s="18"></span>複製邀請</button> <button class="btn btn-green" id="btn-invfr" style="width:auto;padding:6px 12px;margin:0;font-size:0.85rem;"><span data-pix="people" data-s="18"></span>邀請好友</button></span></div>
    <div id="area-wait" style="text-align:center;">
      <p>等待玩家加入中（需要 ${G.min}～${G.max} 人）...</p><div class="player-list" id="ui-plist"></div>
      <div id="host-cfg">${cfg}</div>
      <button class="btn btn-green" id="btn-start">▶ 開始遊戲</button>
      <p class="note" id="txt-wait">等待房主開始遊戲...</p>
    </div>
    <div id="area-play" class="hidden"><div class="timer" id="ui-time"></div>${G.html}<div class="game-log" id="ui-log"></div></div>
    <div id="area-end" class="hidden"><h2><span data-pix="crown" data-s="24"></span>最終排行榜</h2><div id="ui-ranks"></div><div id="ui-endextra"></div>
      <p id="ui-reward" style="text-align:center;color:#8ac926;font-weight:bold;margin:12px 0;"></p>
      <button class="btn btn-primary" id="btn-restart">🔄 再來一局</button><p class="note" id="txt-end">等待房主決定是否再來一局...</p></div>
  </div>
  <div class="chat-area hidden" id="v-chat"><h2 style="font-size:1.1rem;margin-bottom:10px;"><span data-pix="chat" data-s="22"></span>魔界即時聊天室</h2>
    <div class="chat-log" id="ui-chat"></div><div id="ui-typing" class="note" style="min-height:1.2em;margin:2px 0;color:#ffbe0b;"></div>
    <div class="chat-input-row"><input type="text" id="in-chat" placeholder="聊天..." maxlength="40"><button class="btn btn-green" id="btn-chat">送出</button></div></div>
</div>
<div class="modal hidden" id="m-rule"><div class="modal-box" style="max-height:90vh;overflow-y:auto;"><h2>📖 ${G.title}規則</h2>
  <p>${G.rules}<br><br><b>🎁 使魔獎勵</b>：第 1 名 🍖5 💰30、第 2 名 🍖3 💰20、第 3 名 🍖2 💰10；同分者名次相同、各領該名次獎勵（例：兩人並列第 1，都領第 1 名獎勵，下一位算第 3 名）；0 分不給。</p>
  <button class="btn btn-primary" id="btn-ruleok" style="margin:15px 0 0;">知道了</button></div></div>`);
    $("btn-rule").onclick = () => show("m-rule", true);
    $("btn-ruleok").onclick = () => show("m-rule", false);
    $("btn-leave").onclick = leave;
    $("btn-quick").onclick = quickMatch;
    $("btn-create").onclick = () => create(false);
    $("btn-join").onclick = joinByCode;
    $("btn-invite").onclick = () => { const u = location.origin + location.pathname + "?room=" + roomCode; navigator.clipboard.writeText(u).then(() => alert("已複製邀請網址：" + u)); };
    $("btn-invfr").onclick = () => Acct.open();
    $("btn-start").onclick = start;
    $("btn-restart").onclick = restart;
    $("btn-chat").onclick = chat;
    $("in-chat").onkeydown = e => { if (e.key === "Enter") chat(); };
    (G.cfg || []).forEach(c => { $("cfg-" + c.id).onchange = e => roomRef.child("cfg/" + c.id).set(Number(e.target.value)); });
    // 遊戲畫面上帶 data-act 的按鈕，點了就送出該動作
    $("area-play").addEventListener("click", e => {
      const el = e.target.closest("[data-act]");
      if (el && !el.disabled) env.act(JSON.parse(el.dataset.act));
    });
  }

  function ready() {
    saveProfile();
    if (!myName) { alert("請先輸入你的大名！"); return false; }
    if (!getDb()) { alert("連線元件尚未載入，請重新整理網頁！"); return false; }
    return true;
  }
  const fail = err => alert("連線失敗：" + ((err && err.message) || err));
  function quickMatch() {
    if (!ready()) return;
    cleanDeadRooms(G.node);
    getDb().ref(G.node).orderByChild("isPublic").equalTo(true).once("value", s => {
      const rs = s.val() || {};
      const ok = Object.keys(rs).filter(k => rs[k].state === "wait" && Object.keys(rs[k].players || {}).length < G.max);
      if (ok.length) join(ok[0]); else create(true);
    }, fail);
  }
  function create(isPublic) {
    if (!ready()) return;
    const code = Math.random().toString(36).substring(2, 6).toUpperCase(), t = Date.now(), cfg = {};
    (G.cfg || []).forEach(c => { cfg[c.id] = c.def; });
    getDb().ref(G.node + "/" + code).set({ host: myId, isPublic, state: "wait", cfg, createdAt: t, lastActive: t,
      players: { [myId]: { name: myName, av: myAv, score: 0, online: true } } }).then(() => join(code)).catch(fail);
  }
  function joinByCode() {
    const c = $("in-code").value.trim().toUpperCase();
    if (c.length !== 4) return alert("請輸入4碼房號！");
    if (!ready()) return;
    getDb().ref(G.node + "/" + c).once("value", s => {
      if (!s.exists()) return alert("找不到此房間！");
      if (joinBlocked(s.val(), myId)) return alert("這一局已經開始，不能中途加入，請等下一局！");
      const ps = s.val().players || {};
      if (!ps[myId] && Object.keys(ps).length >= G.max) return alert("房間已滿（上限 " + G.max + " 人）！");
      join(c);
    }, fail);
  }
  function presence() {
    const p = roomRef.child("players/" + myId);
    p.update({ name: myName, av: myAv, online: true });
    p.child("online").onDisconnect().set(false);
    roomRef.child("lastActive").set(Date.now());
  }
  function join(code) {
    getDb().ref(G.node + "/" + code).once("value", s => {
      if (joinBlocked(s.val(), myId)) { alert("這一局已經開始，不能中途加入，請等下一局！"); location.href = location.pathname; return; }
      joinReal(code);
    }, fail);
  }
  function joinReal(code) {
    roomCode = code; roomRef = getDb().ref(G.node + "/" + code); joined = false;
    const p = roomRef.child("players/" + myId);
    p.once("value", s => {
      const score = s.exists() ? (s.val().score || 0) : 0;
      p.set({ name: myName, av: myAv, score, online: true }).then(() => {
        joined = true;
        connRef = getDb().ref(".info/connected");
        connRef.on("value", c => { if (c.val() === true && joined) presence(); });
        if (room) render();
      });
      p.child("online").onDisconnect().set(false);
    });
    show("v-lobby", false);
    ["v-game", "v-chat", "live-scores", "btn-leave"].forEach(id => show(id, true));
    $("ui-code").innerText = code;
    if (window.Acct) Acct.setRoom({ page: location.pathname.split("/").pop(), code, title: G.title });
    if (!window.__typing) window.__typing = bindTyping($("in-chat"), G.node + "_" + code, $("ui-typing"));
    roomRef.on("value", snap => {
      room = snap.val();
      if (!room || !room.state) {
        if (joined) { roomRef.off(); if (connRef) connRef.off(); if (room) roomRef.remove(); alert("房間已解散！"); location.reload(); }
        return;
      }
      const ids = Object.keys(room.players || {});
      if (!ids.length) return;
      const on = ids.filter(id => room.players[id].online !== false), h = room.players[room.host];
      if (!h || (h.online === false && on.length)) roomRef.child("host").set(on[0] || ids[0]);
      render();
    });
  }
  function leave() {
    roomRef.off(); if (connRef) connRef.off(); joined = false;
    roomRef.child("players/" + myId).remove().then(() => {
      roomRef.child("players").once("value", s => { if (!s.exists()) roomRef.remove(); location.href = location.pathname; });
    });
  }
  function chat() {
    const i = $("in-chat"), txt = i.value.trim();
    if (!txt || !roomRef) return;
    i.value = "";
    pushChat(roomRef, myName, txt);
    roomRef.child("lastActive").set(Date.now());
  }

  // Firebase 不接受 undefined
  const clean = o => JSON.parse(JSON.stringify(o));

  function start() {
    if (!env.isHost) return;
    const ids = Object.keys(players()).filter(env.online);
    if (ids.length < G.min) return alert("至少要 " + G.min + " 人才能開始！");
    const names = {}; ids.forEach(id => { names[id] = players()[id].name; });
    const g = G.init(ids, room.cfg || {}, env);
    const o = { state: "play", g: clean(g), names, actions: null, gameId: Date.now(), lastActive: Date.now() };
    Object.keys(players()).forEach(id => { o["players/" + id + "/score"] = 0; });
    roomRef.update(o);
  }
  function restart() {
    if (!env.isHost) return;
    const o = { state: "wait", g: null, actions: null, lastActive: Date.now() };
    Object.keys(players()).forEach(id => { o["players/" + id + "/score"] = 0; });
    roomRef.update(o);
  }
  function hostTick() {
    if (!env.isHost || !joined || room.state !== "play" || !room.g) return;
    const g = G.fix(clean(room.g)), before = JSON.stringify(g), o = {};
    Object.keys(room.actions || {}).sort().forEach(k => {
      const x = room.actions[k];
      if (!g.over && g.order.includes(x.uid) && env.present(x.uid)) G.action(g, x.uid, x.a || {}, env);
      o["actions/" + k] = null;
    });
    if (!g.over) G.tick(g, env);
    const changed = JSON.stringify(g) !== before;
    if (!changed && !g.over && !Object.keys(o).length) return;
    o.g = clean(g); o.lastActive = Date.now();
    if (g.over) {
      o.state = "end";
      Object.keys(players()).forEach(id => { o["players/" + id + "/score"] = Math.round(g.scores[id] || 0); });
    }
    roomRef.update(o);
  }

  function render() {
    if (!room || !room.players) return;
    const ps = players(), ids = Object.keys(ps), st = room.state, g = room.g && G.fix(clean(room.g)), host = env.isHost;
    $("ui-pub").innerText = room.isPublic ? "[公開房]" : "[私人房]";
    const tag = id => (st === "play" && g && G.badge ? G.badge(g, id) : "") + (id === room.host ? "👑" : "") + (ps[id].online === false ? "💤" : "");
    const score = id => Math.round((st === "play" && g ? g.scores[id] : ps[id].score) || 0);
    $("live-scores").innerHTML = ids.map(id => `<div class="score-chip">${avHtml(ps[id].av)}<span>${esc(ps[id].name)}${tag(id)}</span><b style="color:#ffbe0b;">${score(id)}</b></div>`).join("");
    $("ui-plist").innerHTML = ids.map(id => `<div class="player-card">${avHtml(ps[id].av)}<b>${esc(ps[id].name)}${tag(id)}</b></div>`).join("");
    const box = $("ui-chat");
    box.innerHTML = Object.values(room.chat || {}).slice(-30).map(m => `<div class="chat-msg"><b style="color:#ff7597;">${esc(m.name)}：</b>${esc(m.txt)}</div>`).join("");
    box.scrollTop = box.scrollHeight;
    if (window.Snd) {
      if (st === "play" && window.__lastSt && window.__lastSt !== "play") Snd.play("start");
      const nc = Object.keys(room.chat || {}).length;
      if (window.__lastChat !== undefined && nc > window.__lastChat) Snd.play("chat");
      window.__lastChat = nc; window.__lastSt = st;
    }
    show("area-wait", st === "wait"); show("area-play", st === "play"); show("area-end", st === "end");
    if (st === "wait") {
      show("host-cfg", host); show("btn-start", host); show("txt-wait", !host);
      (G.cfg || []).forEach(c => { $("cfg-" + c.id).value = String((room.cfg || {})[c.id] ?? c.def); });
    } else if (st === "play" && g) {
      G.render(g, env);
      $("ui-log").innerHTML = g.log.slice().reverse().map(t => `<div>${esc(t)}</div>`).join("");
    } else if (st === "end") {
      const sorted = ids.map(id => ps[id]).sort((a, b) => (b.score || 0) - (a.score || 0));
      $("ui-ranks").innerHTML = sorted.map(p => {
        const r = 1 + sorted.filter(o => (o.score || 0) > (p.score || 0)).length;
        return `<div class="rank-row"><div style="display:flex;align-items:center;gap:8px;"><b>${["🥇", "🥈", "🥉"][r - 1] || r + "."}</b>${avHtml(p.av)}<b>${esc(p.name)}</b></div><b style="color:#ffbe0b;">${esc(p.score || 0)} 分</b></div>`;
      }).join("");
      $("ui-endextra").innerHTML = G.endHtml && g ? G.endHtml(g, env) : "";
      if (joined) $("ui-reward").innerText = claimReward(ps, myId, G.node + "/" + roomCode + "/" + room.gameId);
      show("btn-restart", host); show("txt-end", !host);
    }
  }

  return {
    env,
    start(def) {
      G = Object.assign({ min: 2, max: 8, cfg: [], fix: g => g, tick() {} }, def);
      this.def = G;
      shell();
      initProfileUI();
      if (getDb()) getDb().ref(".info/serverTimeOffset").on("value", s => { offset = Number(s.val()) || 0; });
      setInterval(() => {
        if (!room || room.state !== "play" || !room.g) return;
        const d = room.g.deadline;
        $("ui-time").innerText = room.g.unlimited ? "♾️ 無限時間" : d && !room.g.hideTimer ? "⏳ " + Math.max(0, Math.ceil((d - now()) / 1000)) + "s" : "";
        if (window.Snd && d && !room.g.hideTimer && !room.g.unlimited) Snd.tick(Math.ceil((d - now()) / 1000));
        if (G.frame) G.frame(G.fix(clean(room.g)), env);
        hostTick();
        // 房主手機睡著或當掉（還沒被判離線）時，遊戲會卡在 0 秒：時間過了 8 秒沒人處理，就由剩下的人接手當房主
        if (!env.isHost && joined && d && !room.g.unlimited && now() > d + 8000 && now() - (window.__hostClaim || 0) > 12000) {
          const others = Object.keys(players()).filter(id => id !== room.host && players()[id].online !== false).sort();
          if (others[0] === myId) { window.__hostClaim = now(); roomRef.child("host").set(myId); }
        }
      }, 250);
      const code = new URLSearchParams(location.search).get("room");
      if (code) { $("in-code").value = code.toUpperCase(); if (myName) joinByCode(); }
    }
  };
})();

// 各遊戲共用的小工具
function shuffled(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function pushLog(g, text) { g.log.push(text); if (g.log.length > 8) g.log.shift(); }
