// 🍓 薩利班理事長愛心草莓小花手舉牌生成器（Base64 高清防破圖版）
function makeSignAv(word, borderCol, bgCol) {
  const svg = `<svg xmlns="http://w3.org" viewBox="0 0 120 96">
    <rect x="6" y="14" width="108" height="76" rx="14" fill="${borderCol}" stroke="#4a2545" stroke-width="3"/>
    <rect x="16" y="23" width="88" height="58" rx="8" fill="${bgCol}" stroke="#4a2545" stroke-width="2"/>
    <path d="M22 14 C14 4, 2 12, 12 22 L22 30 L32 22 C42 12, 30 4, 22 14 Z" fill="#ff4d6d" stroke="#4a2545" stroke-width="2"/>
    <circle cx="18" cy="76" r="6" fill="#ffbe0b"/><circle cx="28" cy="76" r="6" fill="#ffbe0b"/>
    <circle cx="18" cy="85" r="6" fill="#ffbe0b"/><circle cx="28" cy="85" r="6" fill="#ffbe0b"/>
    <circle cx="23" cy="80" r="5" fill="#fff"/>
    <ellipse cx="98" cy="18" rx="8" ry="10" fill="#ff2a55" stroke="#4a2545" stroke-width="2"/>
    <path d="M92 10 L98 14 L104 10" fill="none" stroke="#52b788" stroke-width="3"/>
    <text x="60" y="61" font-size="24" font-weight="900" text-anchor="middle" fill="#2d1e3e" font-family="sans-serif">${word}</text>
  </svg>`;
  return "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(svg)));
}

const SIGN_LIST = [
  ["肅靜", "#ff85a1", "#fff9fb"], ["瞎掰", "#ff9ebb", "#fff0f5"],
  ["騙你的", "#c77dff", "#f8f0ff"], ["真的啦", "#ffbe0b", "#fffdf0"],
  ["懷疑", "#72efdd", "#f0ffff"], ["吃瓜", "#8ac926", "#f4ffe6"],
  ["哈哈", "#ff7096", "#fff5f8"], ["閉嘴", "#ff595e", "#fff0f0"],
  ["天才", "#4cc9f0", "#f0f9ff"], ["問號", "#f72585", "#fff0f7"],
  ["躺平", "#b5179e", "#fdf0ff"], ["救命", "#fb8500", "#fff8f0"]
];
const AVATARS = SIGN_LIST.map(s => makeSignAv(s[0], s[1], s[2]));

let myId = localStorage.getItem("party_uid") || ("u_" + Math.random().toString(36).slice(2, 9));
localStorage.setItem("party_uid", myId);
let myAv = localStorage.getItem("party_av");
if (!myAv || (!myAv.startsWith("data:image/svg+xml;base64") && !myAv.startsWith("data:image/jpeg"))) myAv = AVATARS[0];
let myName = localStorage.getItem("party_name") || "";
let db = null;

if (typeof firebase !== "undefined") {
  firebase.initializeApp({ databaseURL: "https://firebasedatabase.app" });
  db = firebase.database();
}

function initProfileUI() {
  const inp = document.getElementById("in-name");
  if (inp) inp.value = myName;
  const g = document.getElementById("av-grid");
  if (!g) return;
  g.innerHTML = "";
  AVATARS.forEach(url => {
    const d = document.createElement("div");
    d.className = "av-opt" + (myAv === url ? " active" : "");
    d.innerHTML = `<img src="${url}" alt="sign">`;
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
      myAv = c.toDataURL("image/jpeg", 0.7);
      localStorage.setItem("party_av", myAv); initProfileUI(); alert("自訂頭貼已套用！");
    };
    img.src = e.target.result;
  };
  r.readAsDataURL(f);
}

function avHtml(av) { const src = (av && av.startsWith("data:")) ? av : AVATARS[0]; return `<img src="${src}" class="av-img">`; }
function saveProfile() { myName = document.getElementById("in-name").value.trim(); localStorage.setItem("party_name", myName); }

function cleanDeadRooms(nodeName) {
  if (!db) return;
  const now = Date.now();
  db.ref(nodeName).once("value", s => {
    const rooms = s.val() || {};
    Object.keys(rooms).forEach(k => {
      const r = rooms[k];
      const hasPlayers = r.players && Object.keys(r.players).length > 0;
      const lastTime = r.lastActive || r.createdAt || 0;
      const isZombie = lastTime > 0 && (now - lastTime > 3600000);
      if (!hasPlayers || isZombie) db.ref(nodeName + "/" + k).remove();
    });
  });
}
