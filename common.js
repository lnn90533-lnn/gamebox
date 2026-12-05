// 👾 9款自製魔界像素小怪物頭貼（自動裁切 avatars.jpg 九宮格 + 零破圖保底）
const FALLBACK_LIST = [
  { bg: "#ff7597", face: "😈", tag: "小惡魔" },
  { bg: "#9d4edd", face: "🐱", tag: "黑貓皇" },
  { bg: "#63e6be", face: "👁️", tag: "獨眼怪" },
  { bg: "#ffd43b", face: "👻", tag: "白幽靈" },
  { bg: "#b197fc", face: "💜", tag: "毛毛怪" },
  { bg: "#faa2c1", face: "🦇", tag: "黑蝙蝠" },
  { bg: "#8ce99a", face: "🧟", tag: "科學怪" },
  { bg: "#d0bfff", face: "💀", tag: "小死神" },
  { bg: "#ffe066", face: "🐑", tag: "白毛怪" }
];

function makeFallbackAv(item) {
  const c = document.createElement("canvas");
  c.width = 80; c.height = 80;
  const ctx = c.getContext("2d");
  ctx.fillStyle = item.bg; ctx.fillRect(0, 0, 80, 80);
  ctx.strokeStyle = "#000"; ctx.lineWidth = 6; ctx.strokeRect(0, 0, 80, 80);
  ctx.font = "44px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(item.face, 40, 34);
  ctx.fillStyle = "#000"; ctx.fillRect(6, 56, 68, 20);
  ctx.fillStyle = "#fff"; ctx.font = "bold 13px sans-serif";
  ctx.fillText(item.tag, 40, 66);
  return c.toDataURL("image/jpeg", 0.85);
}

const AVATARS = FALLBACK_LIST.map(makeFallbackAv);
let myId = localStorage.getItem("party_uid") || ("u_" + Math.random().toString(36).slice(2, 9));
localStorage.setItem("party_uid", myId);
let myAv = localStorage.getItem("party_av");
const isCustomAv = localStorage.getItem("party_av_custom") === "1";
if (!myAv || !myAv.startsWith("data:image/") || !isCustomAv) myAv = AVATARS[0];
let myName = localStorage.getItem("party_name") || "";

function loadCustomGridAvatars() {
  const img = new Image();
  img.onload = function() {
    const w = img.width, h = img.height;
    const cols = [0.036, 0.354, 0.673], rows = [0.036, 0.354, 0.673];
    const cw = w * 0.291, ch = h * 0.291;
    let idx = 0;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const cvs = document.createElement("canvas");
        cvs.width = 80; cvs.height = 80;
        const ctx = cvs.getContext("2d");
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, w * cols[c], h * rows[r], cw, ch, 0, 0, 80, 80);
        AVATARS[idx++] = cvs.toDataURL("image/png");
      }
    }
    if (!isCustomAv) {
      const savedIdx = Number(localStorage.getItem("party_av_idx") || 0);
      myAv = AVATARS[savedIdx] || AVATARS[0];
      localStorage.setItem("party_av", myAv);
    }
    if (typeof renderAvatars === "function") renderAvatars();
  };
  img.src = "avatars.jpg?v=" + Date.now();
}
loadCustomGridAvatars();
var db = null;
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
    } catch (e) { console.error("Firebase init error:", e); }
  }
  return db;
}
getDb();

// 🧹 通用自動清道夫（只清除無人房、全員離線超過3分鐘、或閒置超過1小時的殭屍房）
function cleanDeadRooms(nodeName) {
  const database = getDb();
  if (!database) return;
  const now = Date.now();
  database.ref(nodeName).once("value", s => {
    s.forEach(c => {
      const r = c.val();
      if (!r || !r.players || Object.keys(r.players).length === 0) {
        c.ref.remove();
        return;
      }
      const plist = Object.values(r.players);
      const anyOnline = plist.some(p => p.online !== false);
      const lastOff = Math.max.apply(null, plist.map(p => p.offAt || 0));
      if (!anyOnline && lastOff > 0 && now - lastOff > 180000) {
        c.ref.remove();
      } else if (r.lastActive && now - r.lastActive > 3600000) {
        c.ref.remove();
      }
    });
  });
}

// 🛡️ 手機切回訊息/鎖屏防踢出保命機制
let _kaRef = null, _kaUid = null, _kaData = null, _kaBound = false;
function bindKeepAlive(roomRef, uid, payload) {
  _kaRef = roomRef; _kaUid = uid; _kaData = payload;
  const syncAlive = () => {
    if (!_kaRef || !_kaUid) return;
    const pRef = _kaRef.child("players/" + _kaUid);
    pRef.onDisconnect().update({ online: false, offAt: Date.now() });
    pRef.once("value", s => {
      if (s.exists()) {
        pRef.update({ online: true, offAt: null });
      } else if (_kaData) {
        pRef.set(Object.assign({}, _kaData, { online: true, offAt: null }));
      }
    });
    _kaRef.update({ lastActive: Date.now() });
  };
  syncAlive();
  if (_kaBound) return;
  _kaBound = true;
  const database = getDb();
  if (database) {
    database.ref(".info/connected").on("value", s => {
      if (s.val() === true) syncAlive();
    });
  }
  const wakeUp = () => {
    if (document.visibilityState === "hidden") return;
    if (database && database.goOnline) database.goOnline();
    setTimeout(syncAlive, 200);
  };
  document.addEventListener("visibilitychange", wakeUp);
  window.addEventListener("pageshow", wakeUp);
  window.addEventListener("focus", wakeUp);
}
