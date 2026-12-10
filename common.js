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
    const padX = cellW * 0.19, padY = cellH * 0.19;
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
    d.onclick = () => { myAv = url; localStorage.setItem("party_av", url); initProfileUI(); if (window.Acct) Acct.saveProfile(); };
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
      localStorage.setItem("party_av", myAv); initProfileUI(); if (window.Acct) Acct.saveProfile(); alert("自訂頭貼已套用！");
    };
    img.src = e.target.result;
  };
  r.readAsDataURL(f);
}

// 玩家輸入的文字顯示前一律跳脫，避免被當成 HTML 執行
function esc(v) {
  return String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function safeAv(av) { return /^data:image\/[a-z+.-]+;base64,[A-Za-z0-9+\/=]+$/.test(av || "") ? av : AVATARS[0]; }
function avHtml(av) { const src = safeAv(av); return `<img src="${src}" class="av-img">`; }
function saveProfile() {
  myName = document.getElementById("in-name").value.trim(); localStorage.setItem("party_name", myName);
  clearTimeout(saveProfile.t); saveProfile.t = setTimeout(() => { if (window.Acct) Acct.saveProfile(); }, 800);
}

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

// 🥚 跨遊戲使魔電子雞獎勵與隨行徽章（與 pet.html 共用同一個錢包）
const PET_WALLET_KEY = "party_pet_wallet_v1";

function addToPetWallet(food, coins) {
  let w = null;
  try { w = JSON.parse(localStorage.getItem(PET_WALLET_KEY)); } catch (e) {}
  w = w || {};
  w.food = (typeof w.food === "number" ? w.food : 5) + food;
  w.coins = (typeof w.coins === "number" ? w.coins : 40) + coins;
  w.lastDaily = w.lastDaily || "";
  localStorage.setItem(PET_WALLET_KEY, JSON.stringify(w));
  if (window.Acct) Acct.touch();
}

// 名次獎勵：只有前三名有；同分者名次相同、各領該名次獎勵（下一位順延）；0 分不給
const RANK_REWARDS = [{ food: 5, coins: 30 }, { food: 3, coins: 20 }, { food: 2, coins: 10 }];
const SOLO_REWARD = { food: 1, coins: 5 };
const SOLO_DAILY_LIMIT = 3;

function readJson(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch (e) { return fallback; }
}

// 回傳要顯示在結算畫面的文字。同一局只結算一次，重新整理不會重複領
function claimReward(players, uid, gameKey) {
  const done = readJson("party_reward_result_v1", {});
  if (done[gameKey]) return done[gameKey];
  const me = players[uid];
  if (!me) return "";
  const ids = Object.keys(players), score = me.score || 0;
  let msg;
  if (score <= 0) {
    msg = "本局沒有得分，沒有獎勵，下次加油！";
  } else if (ids.length === 1) {
    const d = new Date(), today = d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
    let solo = readJson("party_solo_reward_v1", {});
    if (solo.date !== today) solo = { date: today, count: 0 };
    if (solo.count >= SOLO_DAILY_LIMIT) {
      msg = "今天的單人獎勵 " + SOLO_DAILY_LIMIT + " 次已領完，明天再來！";
    } else {
      solo.count++;
      localStorage.setItem("party_solo_reward_v1", JSON.stringify(solo));
      addToPetWallet(SOLO_REWARD.food, SOLO_REWARD.coins);
      msg = "🎁 單人獎勵：🍖 " + SOLO_REWARD.food + "、💰 " + SOLO_REWARD.coins + "（今天第 " + solo.count + "/" + SOLO_DAILY_LIMIT + " 次）";
    }
  } else {
    const rank = 1 + ids.filter(id => (players[id].score || 0) > score).length;
    const r = RANK_REWARDS[rank - 1];
    if (r) {
      addToPetWallet(r.food, r.coins);
      msg = "🎁 第 " + rank + " 名獎勵：🍖 " + r.food + "、💰 " + r.coins;
    } else {
      msg = "第 " + rank + " 名，前三名才有獎勵，下次加油！";
    }
  }
  done[gameKey] = msg;
  localStorage.setItem("party_reward_result_v1", JSON.stringify(Object.fromEntries(Object.entries(done).slice(-50))));
  return msg;
}

function getCurrentPetBadge() {
  return localStorage.getItem("party_pet") || "🥚 魔界小斑點";
}

// 💬 「某某某輸入中...」：寫在 typing/{房間}/{uid}，不會觸發房間畫面重繪
function bindTyping(input, roomKey, labelEl) {
  const database = getDb(); if (!database || !input) return { stop() {} };
  const ref = database.ref("typing/" + roomKey), me = ref.child(myId);
  let last = 0, cache = {};
  const stop = () => { last = 0; me.remove(); };
  input.addEventListener("input", () => {
    if (!input.value.trim()) return stop();
    const t = Date.now();
    if (t - last > 2500) { last = t; me.set({ n: myName, t }); me.onDisconnect().remove(); }
  });
  input.addEventListener("blur", stop);
  input.addEventListener("keydown", e => { if (e.key === "Enter") stop(); });
  const paint = () => {
    const t = Date.now(), who = Object.keys(cache).filter(id => id !== myId && cache[id] && t - cache[id].t < 6000).map(id => cache[id].n);
    if (labelEl) labelEl.textContent = who.length ? who.join("、") + " 輸入中..." : "";
  };
  ref.on("value", s => { cache = s.val() || {}; paint(); });
  const timer = setInterval(paint, 1000);
  return { stop, off() { clearInterval(timer); ref.off(); me.remove(); } };
}

// 遊戲已開始時，新玩家不能中途加入（原本就在房間的人可以重連）
function joinBlocked(room, uid) {
  return !!room && room.state && room.state !== "wait" && !(room.players && room.players[uid]);
}

document.write('<script src="account.js?v=' + Date.now() + '"><\/script>');
