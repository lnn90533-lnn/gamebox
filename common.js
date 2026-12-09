// 🤪 魔界像素派對 · 全站共用程式 common.js
// ──────────────────────────────────────────────
// 頭貼：優先從 avatars.jpg（3×3 九宮格）自動切出 9 張；若圖片還沒上傳／載入失敗，自動改用本地 Canvas 迷因頭貼保底（永不破圖）
const MEME_LIST = [
  { bg: "#ffe066", face: "🐶", tag: "蛤？" },
  { bg: "#ff8787", face: "🤡", tag: "小丑" },
  { bg: "#74c0fc", face: "😭", tag: "破防" },
  { bg: "#b197fc", face: "😎", tag: "大佬" },
  { bg: "#8ce99a", face: "🐸", tag: "吃瓜" },
  { bg: "#ffa8a8", face: "😱", tag: "驚呆" },
  { bg: "#ffd43b", face: "😅", tag: "流汗" },
  { bg: "#63e6be", face: "🙄", tag: "白眼" },
  { bg: "#faa2c1", face: "😈", tag: "壞笑" },
  { bg: "#a5d8ff", face: "🗿", tag: "石化" },
  { bg: "#ffc078", face: "🐱", tag: "委屈" },
  { bg: "#d0bfff", face: "🤪", tag: "發瘋" }
];

function makeMemeAv(item) {
  const c = document.createElement("canvas");
  c.width = 80; c.height = 80;
  const ctx = c.getContext("2d");
  ctx.fillStyle = item.bg;
  ctx.fillRect(0, 0, 80, 80);
  ctx.strokeStyle = "#000"; ctx.lineWidth = 6;
  ctx.strokeRect(0, 0, 80, 80);
  ctx.font = "44px sans-serif";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(item.face, 40, 34);
  ctx.fillStyle = "#000"; ctx.fillRect(6, 56, 68, 20);
  ctx.fillStyle = "#fff"; ctx.font = "bold 13px sans-serif";
  ctx.fillText(item.tag, 40, 66);
  return c.toDataURL("image/jpeg", 0.8);
}

const FALLBACK_AVATARS = MEME_LIST.map(makeMemeAv);
let AVATARS = FALLBACK_AVATARS.slice(0, 9);

// ── 小工具 ──
function byId(id) { return document.getElementById(id); }
function setText(id, t) { const e = byId(id); if (e) e.innerText = t; }
function show(id, on) { const e = byId(id); if (e) e.classList.toggle("hidden", !on); }
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function shuffle(a) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
  return a;
}
function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
function fbKey(s) { return encodeURIComponent(String(s).trim().toLowerCase()).replace(/\./g, "%2E"); }
function csv(s) { return s ? String(s).split(",").filter(function (x) { return x !== ""; }) : []; }

// ── 玩家資料（localStorage 跨遊戲通用）──
let myId = localStorage.getItem("party_uid") || ("u_" + Math.random().toString(36).slice(2, 9));
localStorage.setItem("party_uid", myId);
let myName = localStorage.getItem("party_name") || "";
let myAvIdx = parseInt(localStorage.getItem("party_av_idx") || "0", 10) || 0;
let myAvCustom = localStorage.getItem("party_av_custom") === "1";
let myAv = localStorage.getItem("party_av");
if (!myAv || !myAv.startsWith("data:image/")) { myAv = AVATARS[0]; myAvCustom = false; }
else if (!myAvCustom) {
  if (localStorage.getItem("party_av_idx") !== null) myAv = AVATARS[myAvIdx] || AVATARS[0];
  else if (FALLBACK_AVATARS.indexOf(myAv) < 0) myAvCustom = true; // 舊版本上傳的自訂頭貼
}

function loadAvatarSheet() {
  const img = new Image();
  img.onload = function () {
    try {
      const xs = new Array(50, 381, 709), ys = new Array(66, 386, 706), S = 260, list = [];
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
        const cv = document.createElement("canvas"); cv.width = 80; cv.height = 80;
        const cx = cv.getContext("2d");
        cx.imageSmoothingEnabled = true; cx.imageSmoothingQuality = "high";
        cx.drawImage(img, xs[c], ys[r], S, S, 0, 0, 80, 80);
        list.push(cv.toDataURL("image/jpeg", 0.85));
      }
      AVATARS = list;
      if (!myAvCustom) { myAv = AVATARS[myAvIdx] || AVATARS[0]; localStorage.setItem("party_av", myAv); }
      if (byId("av-grid")) initProfileUI();
    } catch (e) { console.warn("avatars.jpg 切圖失敗，改用保底頭貼：", e); }
  };
  img.onerror = function () { console.warn("找不到 avatars.jpg，使用保底頭貼"); };
  img.src = "avatars.jpg";
}
loadAvatarSheet();

// ── Firebase ──
var db = null;
let serverOffset = 0;
function getDb() {
  if (db) return db;
  if (typeof firebase !== "undefined") {
    try {
      if (!firebase.apps.length) {
        firebase.initializeApp({
          databaseURL: "https://lnn-party-hub-default-rtdb" + ".asia-southeast1.firebasedatabase.app"
        });
      }
      db = firebase.database();
      db.ref(".info/serverTimeOffset").on("value", function (s) { serverOffset = s.val() || 0; });
    } catch (e) {
      console.error("Firebase init error:", e);
    }
  }
  return db;
}
getDb();
function serverNow() { return Date.now() + serverOffset; }
function TS() { return firebase.database.ServerValue.TIMESTAMP; }

// ── 個人檔案 UI ──
function initProfileUI() {
  const inp = byId("in-name");
  if (inp) inp.value = myName;
  const g = byId("av-grid");
  if (!g) return;
  g.innerHTML = "";
  AVATARS.forEach(function (url, i) {
    const d = document.createElement("div");
    d.className = "av-opt" + (!myAvCustom && myAv === url ? " active" : "");
    d.innerHTML = '<img src="' + url + '" alt="avatar">';
    d.onclick = function () {
      myAv = url; myAvIdx = i; myAvCustom = false;
      localStorage.setItem("party_av", url); localStorage.setItem("party_av_idx", String(i)); localStorage.setItem("party_av_custom", "0");
      initProfileUI();
    };
    g.appendChild(d);
  });
}

function uploadAv(inp) {
  const f = inp.files[0]; if (!f) return;
  const r = new FileReader();
  r.onload = function (e) {
    const img = new Image();
    img.onload = function () {
      const c = document.createElement("canvas"); c.width = 80; c.height = 80;
      const s = Math.min(img.width, img.height); // 置中裁成正方形，避免變形
      c.getContext("2d").drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 80, 80);
      myAv = c.toDataURL("image/jpeg", 0.7); myAvCustom = true;
      localStorage.setItem("party_av", myAv); localStorage.setItem("party_av_custom", "1");
      initProfileUI(); alert("自訂頭貼已套用！");
    };
    img.onerror = function () { alert("這個檔案無法讀取，請換一張圖片！"); };
    img.src = e.target.result;
  };
  r.readAsDataURL(f);
  inp.value = "";
}

function avHtml(av) { const src = (av && String(av).startsWith("data:image/")) ? av : AVATARS[0]; return '<img src="' + src + '" class="av-img">'; }
function saveProfile() {
  const e = byId("in-name");
  if (e) myName = e.value.trim().slice(0, 10);
  localStorage.setItem("party_name", myName);
}

// ── 殭屍房清道夫：無人／閒置 1 小時／全員離線超過 10 分鐘 ──
function cleanDeadRooms(nodeName) {
  const database = getDb();
  if (!database) return;
  const now = serverNow();
  database.ref(nodeName).once("value", function (s) {
    const rooms = s.val() || {};
    Object.keys(rooms).forEach(function (k) {
      const r = rooms[k], pl = r.players || {}, ids = Object.keys(pl);
      const lastTime = r.lastActive || r.createdAt || 0;
      const allOff = ids.length > 0 && ids.every(function (id) { return pl[id].online === false; });
      const isZombie = lastTime > 0 && (now - lastTime > 3600000);
      const isAbandoned = allOff && lastTime > 0 && (now - lastTime > 600000);
      if (ids.length === 0 || isZombie || isAbandoned) database.ref(nodeName + "/" + k).remove();
    });
  });
}

// ══════════════════════════════════════════════
// 🏠 多人房間共用核心 createPartyRoom(cfg)
//   cfg.node        資料庫節點（rooms / ab_rooms / ...）
//   cfg.maxPlayers  人數上限
//   cfg.lateJoin    false = 遊戲開始後不能中途加入（預設 true）
//   cfg.initRoom()  建房時的初始欄位
//   cfg.chipValue(p,id,d)  上方計分列顯示的內容（預設分數）
//   cfg.onData(d)   每次房間資料更新時呼叫（畫面渲染）
//   cfg.onTick(d)   每 2.5 秒呼叫一次（房主補位邏輯用）
// 斷線不會被踢：離線只標記 online:false，回來自動恢復；房主離線會自動移交給最早加入的在線玩家
// ══════════════════════════════════════════════
function createPartyRoom(cfg) {
  const node = cfg.node, maxP = cfg.maxPlayers || 8, SAVE_KEY = "party_room_" + node;
  const R = { node: node, code: "", ref: null, data: null, seenSelf: false, _t: null, _tick: null, _conn: null, _chatSig: "", _beat: 0 };

  R.isHost = function () { return !!(R.data && R.data.host === myId); };
  R.players = function () { return (R.data && R.data.players) || {}; };
  R.onlineIds = function () { const p = R.players(); return Object.keys(p).filter(function (id) { return p[id].online !== false; }); };
  R.me = function () { return { name: myName, av: myAv, score: 0, online: true, joinedAt: serverNow() }; };
  R.touch = function () { if (R.ref) R.ref.child("lastActive").set(TS()); };
  R.update = function (obj) { return R.ref.update(Object.assign({}, obj, { lastActive: TS() })); };

  R.checkReady = function () {
    saveProfile();
    if (!myName) { alert("請先輸入你的大名！"); return false; }
    if (!getDb()) { alert("連線元件尚未載入，請重新整理網頁！"); return false; }
    return true;
  };

  function randomCode() {
    const cs = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; let s = "";
    for (let i = 0; i < 4; i++) s += cs.charAt(Math.floor(Math.random() * cs.length));
    return s;
  }

  R.createRoom = function (isPublic) {
    if (!R.checkReady()) return;
    let tries = 0;
    const attempt = function () {
      const code = randomCode();
      const base = Object.assign({ host: myId, isPublic: !!isPublic, state: "wait", round: 0, createdAt: serverNow(), lastActive: serverNow() }, cfg.initRoom ? cfg.initRoom() : {});
      base.players = {}; base.players[myId] = R.me();
      getDb().ref(node + "/" + code).transaction(function (cur) { return cur === null ? base : undefined; }, function (err, committed) {
        if (err) return alert("建立房間失敗，請重試！");
        if (!committed) { if (++tries < 6) attempt(); else alert("建立房間失敗，請重試！"); return; }
        enter(code);
      }, false);
    };
    attempt();
  };

  R.quickMatch = function () {
    if (!R.checkReady()) return;
    cleanDeadRooms(node);
    getDb().ref(node).orderByChild("isPublic").equalTo(true).once("value", function (s) {
      const rooms = s.val() || {};
      const valid = Object.keys(rooms).filter(function (k) {
        const pl = rooms[k].players || {}, ids = Object.keys(pl);
        return rooms[k].state === "wait" && ids.length < maxP && ids.some(function (id) { return pl[id].online !== false; });
      });
      if (valid.length > 0) R.join(valid[0]); else R.createRoom(true);
    });
  };

  R.joinByCode = function () {
    const c = byId("in-code").value.trim().toUpperCase();
    if (c.length !== 4) return alert("請輸入4碼房號！");
    if (!R.checkReady()) return;
    R.join(c);
  };

  R.join = function (code) {
    if (!R.checkReady()) return;
    code = String(code || "").toUpperCase();
    getDb().ref(node + "/" + code).once("value", function (s) {
      if (!s.exists()) { alert("找不到此房間！"); localStorage.removeItem(SAVE_KEY); return; }
      const d = s.val(), pl = d.players || {}, isMember = !!pl[myId];
      if (!isMember && Object.keys(pl).length >= maxP) return alert("房間已滿！");
      if (!isMember && cfg.lateJoin === false && d.state !== "wait") return alert("這個房間遊戲進行中，無法中途加入！");
      const pRef = getDb().ref(node + "/" + code + "/players/" + myId);
      if (isMember) pRef.update({ name: myName, av: myAv, online: true }).then(function () { enter(code); });
      else pRef.set(R.me()).then(function () { enter(code); });
    });
  };

  function enter(code) {
    if (R.ref) return;
    R.code = code; R.ref = getDb().ref(node + "/" + code); R.seenSelf = false;
    localStorage.setItem(SAVE_KEY, code);
    show("v-lobby", false);
    ["v-game", "v-chat", "live-scores", "btn-leave"].forEach(function (id) { show(id, true); });
    setText("ui-code", code);
    const pRef = R.ref.child("players/" + myId);
    R._conn = getDb().ref(".info/connected");
    R._conn.on("value", function (s) { if (s.val() === true && R.ref) pRef.onDisconnect().update({ online: false, lastSeen: TS() }); });
    R.ref.on("value", onSnap);
    R._tick = setInterval(tick, 2500);
  }

  function stop() {
    if (R.ref) R.ref.off();
    if (R._conn) R._conn.off();
    clearInterval(R._tick); clearInterval(R._t);
    R.ref = null;
  }

  function onSnap(snap) {
    const d = snap.val();
    if (!d) { stop(); localStorage.removeItem(SAVE_KEY); alert("房間已解散！"); location.reload(); return; }
    R.data = d;
    const pl = d.players || {};
    if (Object.keys(pl).length === 0) { R.ref.remove(); return; }
    if (pl[myId]) {
      R.seenSelf = true;
      if (pl[myId].online === false) R.ref.child("players/" + myId).update({ online: true });
    } else if (R.seenSelf) {
      stop(); localStorage.removeItem(SAVE_KEY); alert("你已被移出房間（離線太久）。"); location.reload(); return;
    }
    clearInterval(R._t);
    renderCommon(d);
    if (cfg.onData) cfg.onData(d);
  }

  function tick() {
    const d = R.data; if (!d || !R.ref) return;
    const pl = d.players || {}, ids = Object.keys(pl), now = serverNow();
    const gone = function (id) { return pl[id].online === false && now - (pl[id].lastSeen || 0) > 8000; };
    if (!pl[d.host] || gone(d.host)) {
      const cand = ids.filter(function (id) { return pl[id].online !== false; }).sort(function (a, b) {
        return ((pl[a].joinedAt || 0) - (pl[b].joinedAt || 0)) || (a < b ? -1 : 1);
      })[0];
      if (cand === myId) R.ref.update({ host: myId, lastActive: TS() });
    }
    if (R.isHost()) {
      ids.forEach(function (id) {
        const p = pl[id];
        if (p.online === false && now - (p.lastSeen || 0) > (d.state === "wait" ? 120000 : 900000)) R.ref.child("players/" + id).remove();
      });
      if (++R._beat % 24 === 0) R.ref.child("lastActive").set(TS());
    }
    if (cfg.onTick) cfg.onTick(d);
  }

  function renderCommon(d) {
    const pl = d.players || {}, ids = Object.keys(pl);
    setText("ui-pub", d.isPublic ? "[公開房]" : "[私人房]");
    const chip = cfg.chipValue || function (p) { return p.score || 0; };
    const ls = byId("live-scores");
    if (ls) ls.innerHTML = ids.map(function (id) {
      const p = pl[id], off = p.online === false;
      return '<div class="score-chip' + (off ? " offline" : "") + '">' + avHtml(p.av) + "<span>" + esc(p.name) + (id === d.host ? "👑" : "") + (off ? "💤" : "") + '</span><b style="color:#ffbe0b;">' + esc(chip(p, id, d)) + "</b></div>";
    }).join("");
    const pls = byId("ui-plist");
    if (pls) pls.innerHTML = ids.map(function (id) {
      const p = pl[id], off = p.online === false;
      return '<div class="player-card' + (off ? " offline" : "") + '">' + avHtml(p.av) + "<b>" + esc(p.name) + (id === d.host ? " 👑" : "") + (off ? " 💤" : "") + "</b></div>";
    }).join("");
    const cBox = byId("ui-chat");
    if (cBox) {
      const co = d.chat || {}, keys = Object.keys(co).sort(), sig = keys.length + ":" + (keys[keys.length - 1] || "");
      if (sig !== R._chatSig) {
        R._chatSig = sig;
        cBox.innerHTML = keys.slice(-30).map(function (k) { return '<div class="chat-msg"><b style="color:#ff7597;">' + esc(co[k].name) + "：</b>" + esc(co[k].txt) + "</div>"; }).join("");
        cBox.scrollTop = cBox.scrollHeight;
      }
    }
  }

  R.sendChat = function () {
    const inp = byId("in-chat"), txt = inp.value.trim(); if (!txt || !R.ref) return;
    inp.value = "";
    R.ref.child("chat").push({ name: myName, txt: txt.slice(0, 40) });
    R.touch();
    const keys = Object.keys((R.data && R.data.chat) || {}).sort();
    if (keys.length > 40) keys.slice(0, keys.length - 40).forEach(function (k) { R.ref.child("chat/" + k).remove(); });
  };

  R.copyInvite = function () {
    const u = location.origin + location.pathname + "?room=" + R.code;
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(u).then(function () { alert("已複製邀請網址：\n" + u); }, function () { prompt("請手動複製邀請網址：", u); });
    else prompt("請手動複製邀請網址：", u);
  };

  // 倒數計時（每次房間資料更新會自動重設）。cb(剩餘秒數)；到 0 會呼叫一次 cb(0) 後停止
  R.timer = function (endMs, cb) {
    clearInterval(R._t);
    const f = function () {
      const left = Math.max(0, Math.ceil((endMs - serverNow()) / 1000));
      cb(left);
      if (left <= 0) clearInterval(R._t);
    };
    f();
    if (Math.ceil((endMs - serverNow()) / 1000) > 0) R._t = setInterval(f, 500);
  };

  R.leave = function () {
    localStorage.removeItem(SAVE_KEY);
    const ref = R.ref; if (!ref) return location.reload();
    ref.child("players/" + myId).onDisconnect().cancel();
    stop();
    ref.child("players/" + myId).remove().then(function () {
      ref.child("players").once("value", function (s) { if (!s.exists()) ref.remove(); location.reload(); });
    }, function () { location.reload(); });
  };

  // 頁面載入後呼叫：處理邀請連結 ?room=XXXX，以及「跳出去／螢幕關閉／重新整理」後自動回到原房間
  R.autoStart = function () {
    const urlRoom = new URLSearchParams(location.search).get("room");
    const saved = localStorage.getItem(SAVE_KEY);
    const inp = byId("in-code");
    if (urlRoom && inp) inp.value = urlRoom.toUpperCase().slice(0, 4);
    if (!myName || !getDb()) return;
    if (urlRoom) R.join(urlRoom);
    else if (saved) {
      getDb().ref(node + "/" + saved).once("value", function (s) {
        const d = s.val();
        if (d && d.players && d.players[myId]) R.join(saved); else localStorage.removeItem(SAVE_KEY);
      });
    }
  };

  const wake = function () { if (document.hidden) return; const dbx = getDb(); if (dbx) dbx.goOnline(); if (R.ref) tick(); };
  document.addEventListener("visibilitychange", wake);
  window.addEventListener("online", wake);
  window.addEventListener("pageshow", wake);
  return R;
}
