// 🤪 本地端即時繪製 12 款保底迷因頭貼（當 avatars.jpg 尚未載入時自動補位）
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

let AVATARS = MEME_LIST.map(makeMemeAv);
let myId = localStorage.getItem("party_uid") || ("u_" + Math.random().toString(36).slice(2, 9));
localStorage.setItem("party_uid", myId);
let myAv = localStorage.getItem("party_av") || "";
let myName = localStorage.getItem("party_name") || "";
var db = null;

// 🖼️ 自動將同目錄下的 avatars.jpg 裁切成 9 張高清像素頭貼
(function loadCustomSheet() {
  const img = new Image();
  img.onload = function() {
    const w = img.width, h = img.height;
    const cellW = w / 3, cellH = h / 3;
    const padX = cellW * 0.13, padY = cellH * 0.13;
    const cropW = cellW - padX * 2, cropH = cellH - padY * 2;
    const sheetAvs = [];
    for (let r = 0; r < 3; r++) {
      for (let col = 0; col < 3; col++) {
        const c = document.createElement("canvas");
        c.width = 80; c.height = 80;
        c.getContext("2d").drawImage(img, col * cellW + padX, r * cellH + padY, cropW, cropH, 0, 0, 80, 80);
        sheetAvs.push(c.toDataURL("image/jpeg", 0.88));
      }
    }
    const wasDefault = !myAv || AVATARS.includes(myAv);
    AVATARS = sheetAvs;
    if (wasDefault) { myAv = AVATARS[0]; localStorage.setItem("party_av", myAv); }
    initProfileUI();
  };
  img.src = "avatars.jpg?v=" + Date.now();
})();function getDb() {
  if (db) return db;
  if (typeof firebase !== "undefined") {
    try {
      if (!firebase.apps.length) {
        firebase.initializeApp({
          databaseURL: "https://lnn-party-hub-default-rtdb" + ".asia-southeast1.firebasedatabase.app"
        });
      }
      db = firebase.database();
    } catch (e) {
      console.error("Firebase init error:", e);
    }
  }
  return db;
}
getDb();

function initProfileUI() {
  const inp = document.getElementById("in-name");
  if (inp) inp.value = myName;
  const g = document.getElementById("av-grid");
  if (!g) return;
  if (!myAv) myAv = AVATARS[0];
  g.innerHTML = "";
  AVATARS.forEach(url => {
    const d = document.createElement("div");
    d.className = "av-opt" + (myAv === url ? " active" : "");
    d.innerHTML = `<img src="${url}" alt="avatar">`;
    d.onclick = () => { myAv = url; localStorage.setItem("party_av", url); initProfileUI(); };
    g.appendChild(d);
  });
}

function uploadAv(inp) {
  const f = inp.files[0]; if (!f) return;
  const r = new FileReader();
  r.onload = e => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas"); c.width = 80; c.height = 80;
      c.getContext("2d").drawImage(img, 0, 0, 80, 80);
      myAv = c.toDataURL("image/jpeg", 0.75);
      localStorage.setItem("party_av", myAv); initProfileUI(); alert("自訂頭貼已套用！");
    };
    img.src = e.target.result;
  };
  r.readAsDataURL(f);
}

function avHtml(av) { const src = (av && av.startsWith("data:")) ? av : AVATARS[0]; return `<img src="${src}" class="av-img">`; }
function saveProfile() { myName = document.getElementById("in-name").value.trim(); localStorage.setItem("party_name", myName); }

function cleanDeadRooms(nodeName) {
  const database = getDb();
  if (!database) return;
  const now = Date.now();
  database.ref(nodeName).once("value", s => {
    const rooms = s.val() || {};
    Object.keys(rooms).forEach(k => {
      const r = rooms[k];
      const pList = r.players ? Object.values(r.players) : [];
      const anyOnline = pList.some(p => p.online !== false);
      const lastTime = r.lastActive || r.createdAt || 0;
      const isZombie = lastTime > 0 && (now - lastTime > 3600000);
      if (pList.length === 0 || (!anyOnline && now - lastTime > 300000) || isZombie) {
        database.ref(nodeName + "/" + k).remove();
      }
    });
  });
}

// 🥚 預留跨遊戲使魔電子雞獎勵與隨行徽章接口
function addPetReward(food = 3, coins = 10) {
  const pet = JSON.parse(localStorage.getItem("party_pet") || '{"food":5,"coins":0,"stage":1,"icon":"🐣"}');
  pet.food = (pet.food || 0) + food;
  pet.coins = (pet.coins || 0) + coins;
  localStorage.setItem("party_pet", JSON.stringify(pet));
}

function getCurrentPetBadge() {
  const pet = JSON.parse(localStorage.getItem("party_pet") || '{"icon":"🐣"}');
  return pet.icon || "🐣";
}
