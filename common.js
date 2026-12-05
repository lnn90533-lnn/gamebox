// 🤪 本地端即時繪製 12 款超魔性迷因感頭貼（零外部網址，100% 永不破圖！）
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

const AVATARS = MEME_LIST.map(makeMemeAv);

let myId = localStorage.getItem("party_uid") || ("u_" + Math.random().toString(36).slice(2, 9));
localStorage.setItem("party_uid", myId);
let myAv = localStorage.getItem("party_av");
if (!myAv || !myAv.startsWith("data:image/jpeg")) myAv = AVATARS[0];
let myName = localStorage.getItem("party_name") || "";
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
