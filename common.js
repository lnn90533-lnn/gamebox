// 頭貼：由 avatars.jpg 裁切而來（載入前先用單色小圖占位）
const AV_PLACEHOLDER = "data:image/svg+xml;base64," + btoa('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#4a2c6b"/></svg>');
let AVATARS = [];
let myId = localStorage.getItem("party_uid") || ("u_" + Math.random().toString(36).slice(2, 9));
localStorage.setItem("party_uid", myId);
let myAv = localStorage.getItem("party_av") || "";
let myName = localStorage.getItem("party_name") || "";
var db = null;

// 🖼️ 自動將同目錄下的 avatars.jpg 裁切成 9 張高清像素頭貼
(function loadCustomSheet() {
  // avatars.jpg 是 3×3 大圖，每格有黑框；下面是每格「框內圖案」在 1254×1254 原圖上的位置（左,上,右,下）
  const BOX = [[68, 83, 382, 397], [472, 83, 786, 396], [874, 83, 1188, 397], [67, 474, 383, 790], [472, 474, 786, 789], [874, 474, 1188, 788], [68, 865, 382, 1180], [472, 866, 786, 1180], [874, 866, 1188, 1180]];
  const img = new Image();
  img.onload = function() {
    const k = img.width / 1254;
    const sheetAvs = BOX.map(b => {
      const c = document.createElement("canvas");
      c.width = 96; c.height = 96;
      const g = c.getContext("2d"); g.imageSmoothingEnabled = false;
      g.drawImage(img, b[0] * k, b[1] * k, (b[2] - b[0]) * k, (b[3] - b[1]) * k, 0, 0, 96, 96);
      return c.toDataURL("image/jpeg", 0.9);
    });
    const wasDefault = !myAv || AVATARS.includes(myAv);
    AVATARS = sheetAvs;
    const ix = parseInt(localStorage.getItem("party_av_idx"), 10);
    if (ix >= 0 && ix < AVATARS.length) { myAv = AVATARS[ix]; localStorage.setItem("party_av", myAv); }
    else if (wasDefault) { myAv = AVATARS[0]; localStorage.setItem("party_av", myAv); }
    initProfileUI();
  };
  img.src = "avatars.jpg?v=" + Date.now();
})();function getDb() {
  if (db) return db;
  if (typeof firebase !== "undefined") {
    try {
      if (!firebase.apps.length) {
        firebase.initializeApp({
          apiKey: (typeof FB_API_KEY !== "undefined" && FB_API_KEY) || undefined,
          authDomain: "lnn-party-hub.firebaseapp.com", projectId: "lnn-party-hub",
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
  if (!myAv && AVATARS.length) myAv = AVATARS[0];
  g.innerHTML = "";
  AVATARS.forEach((url, idx) => {
    const d = document.createElement("div");
    d.className = "av-opt" + (myAv === url ? " active" : "");
    d.innerHTML = `<img src="${url}" alt="avatar">`;
    d.onclick = () => { myAv = url; localStorage.setItem("party_av", url); localStorage.setItem("party_av_idx", String(idx)); initProfileUI(); if (window.Acct) Acct.saveProfile(); };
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
      localStorage.setItem("party_av", myAv); localStorage.removeItem("party_av_idx"); initProfileUI(); if (window.Acct) Acct.saveProfile(); alert("自訂頭貼已套用！");
    };
    img.src = e.target.result;
  };
  r.readAsDataURL(f);
}

// 玩家輸入的文字顯示前一律跳脫，避免被當成 HTML 執行
function esc(v) {
  return String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function safeAv(av) { return /^data:image\/[a-z+.-]+;base64,[A-Za-z0-9+\/=]+$/.test(av || "") ? av : (AVATARS[0] || AV_PLACEHOLDER); }
function avHtml(av) { const src = safeAv(av); return `<img src="${src}" class="av-img">`; }
function saveProfile() {
  myName = document.getElementById("in-name").value.trim(); localStorage.setItem("party_name", myName);
  clearTimeout(saveProfile.t); saveProfile.t = setTimeout(() => { if (window.Acct) Acct.saveProfile(); }, 800);
}

function cleanDeadRooms(nodeName) {
  // 只抓「超過 5 分鐘沒動靜」的房間來檢查，不再每次下載整個節點（節點越大越卡）
  const database = getDb();
  if (!database) return;
  const now = Date.now();
  database.ref(nodeName).orderByChild("lastActive").endAt(now - 300000).once("value", s => {
    const rooms = s.val() || {};
    Object.keys(rooms).forEach(k => {
      const r = rooms[k] || {};
      const pList = r.players ? Object.values(r.players) : [];
      const anyOnline = pList.some(p => p.online !== false);
      const lastTime = r.lastActive || r.createdAt || 0;
      const isZombie = lastTime > 0 && (now - lastTime > 3600000);
      if (pList.length === 0 || !anyOnline || isZombie) database.ref(nodeName + "/" + k).remove();
    });
  });
}

// 聊天室只留最近 40 則，避免房間資料越滾越大、每次有人說話大家都要重新下載
function pushChat(roomRef, name, txt) {
  const chat = roomRef.child("chat");
  chat.push({ name, txt });
  chat.once("value", s => {
    const ks = Object.keys(s.val() || {}).sort();
    ks.slice(0, Math.max(0, ks.length - 40)).forEach(k => chat.child(k).remove());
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
  const page = (location.pathname.split("/").pop() || "").replace(".html", "");
  const rank0 = 1 + ids.filter(id => (players[id].score || 0) > score).length;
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
  if (window.Quest) { try { const q = Quest.record(page, rank0, ids.length, score); if (q) msg += "\n" + q; } catch (e) {} }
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

document.write('<script src="pixicons.js?v=3"><\/script>');
document.write('<script src="quest.js?v=' + Date.now() + '"><\/script>');
document.write('<script src="account.js?v=' + Date.now() + '"><\/script>');


// 把 <span data-pix="名稱" data-s="大小"> 換成像素圖示；並替每個遊戲頁的外框放上不重複的角色裝飾
function hydratePix() {
  document.querySelectorAll("span[data-pix]").forEach(el => {
    const n = el.getAttribute("data-pix"), sz = +el.getAttribute("data-s") || 24;
    if (typeof pix === "function" && PIX[n]) el.outerHTML = pix(n, sz, el.className);
  });
}
function decorateRoom() {
  const page = (location.pathname.split("/").pop() || "index.html").replace(".html", "");
  const order = ["lie", "ab", "soup", "spy", "bingo", "bomb", "auction", "rich", "loot", "dice", "wave", "reflex", "fake", "soul", "tele", "mem", "navy", "wolf", "ty", "gomoku"];
  const k = order.indexOf(page);
  if (k < 0 || typeof PIX === "undefined") return;
  const cs = ["reaper", "fluff", "blackcat", "whitecat", "pirate", "xeye", "wand", "bat"];
  const put = (el, cls, name) => { if (el && PIX["c_" + name]) el.insertAdjacentHTML("beforeend", `<img class="deco-img ${cls}" src="${PIX["c_" + name]}" alt="">`); };
  put(document.querySelector(".game-area"), "deco-tl", cs[k % 8]);
  put(document.querySelector(".game-area"), "deco-br", cs[(k + 3) % 8]);
  put(document.querySelector(".chat-area"), "deco-tr", cs[(k + 5) % 8]);
}
document.addEventListener("DOMContentLoaded", () => { hydratePix(); decorateRoom(); });
