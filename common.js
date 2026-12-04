// 🤪 12 款免費獵奇搞怪風格角色圖庫（塗鴉怪人、浮誇大笑、搞怪機器人、外星小怪獸）
const AVATARS = [
  "https://dicebear.com",
  "https://dicebear.com",
  "https://dicebear.com",
  "https://dicebear.com",
  "https://dicebear.com",
  "https://dicebear.com",
  "https://dicebear.com",
  "https://dicebear.com",
  "https://dicebear.com",
  "https://dicebear.com",
  "https://dicebear.com",
  "https://dicebear.com"
];

let myId = localStorage.getItem("party_uid") || ("u_" + Math.random().toString(36).slice(2, 9));
localStorage.setItem("party_uid", myId);
let myAv = localStorage.getItem("party_av");
if (!myAv || (!myAv.startsWith("http") && !myAv.startsWith("data:image/jpeg"))) myAv = AVATARS[0];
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
      myAv = c.toDataURL("image/jpeg", 0.7);
      localStorage.setItem("party_av", myAv); initProfileUI(); alert("自訂頭貼已套用！");
    };
    img.src = e.target.result;
  };
  r.readAsDataURL(f);
}

function avHtml(av) { const src = (av && (av.startsWith("http") || av.startsWith("data:"))) ? av : AVATARS[0]; return `<img src="${src}" class="av-img">`; }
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
