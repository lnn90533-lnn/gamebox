// 👥 帳號 / 好友 / 邀請 / 雲端存檔（全站共用，由 common.js 自動載入）
// 資料放在 Firebase：accounts/{帳號}/{auth,profile,save,friends,invites}、presence/{帳號}
var Acct = (() => {
  const LS = localStorage, enc = new TextEncoder();
  const NAME_RE = /^[A-Za-z0-9_一-鿿]{2,12}$/;
  const key = () => LS.getItem("party_acct") || "";
  const logged = () => !!key();
  const $ = id => document.getElementById(id);
  const hex = b => Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, "0")).join("");
  const unhex = s => new Uint8Array(s.match(/../g).map(h => parseInt(h, 16)));
  const R = p => getDb().ref("accounts/" + p);
  // ===== 匿名登入（每個裝置一張通行證）與「這台裝置是帳號主人」的憑證 =====
  const SESS = "party_sess";
  let authP = null, authUid = "", needRelogin = false;
  function ensureAuth() {
    if (authP) return authP;
    authP = new Promise((res, rej) => {
      try {
        getDb();
        if (typeof firebase === "undefined" || !firebase.auth) return rej(new Error("連線元件尚未載入"));
        const a = firebase.auth(), done = u => { authUid = u.uid; res(u.uid); };
        const off = a.onAuthStateChanged(u => {
          off();
          if (u) return done(u);
          a.signInAnonymously().then(r => done(r.user)).catch(() => rej(new Error("匿名登入失敗：請確認 fbconfig.js 有填 API 金鑰，且 Firebase 已啟用匿名登入")));
        });
      } catch (e) { rej(e); }
    });
    authP.catch(() => { authP = null; });
    return authP;
  }
  const sessionOK = () => !!authUid && LS.getItem(SESS) === authUid;
  function failGuard() {
    const lk = JSON.parse(LS.getItem("party_login_fail") || "{}");
    if (lk.until && Date.now() < lk.until) throw new Error("輸入錯誤太多次，請 " + Math.ceil((lk.until - Date.now()) / 1000) + " 秒後再試");
    return lk;
  }
  function failMark(lk) {
    const n = (lk.n || 0) + 1;
    LS.setItem("party_login_fail", JSON.stringify(n >= 5 ? { n: 0, until: Date.now() + 30000 * Math.min(8, n - 4) } : { n }));
  }
  // 用密碼向資料庫證明「我是這個帳號」：規則會比對雜湊，對了才建立這台裝置的憑證
  async function claimSession(k, pw) {
    const uid = await ensureAuth(), lk = failGuard();
    const salt = (await R(k + "/auth/salt").once("value")).val();
    if (!salt) { failMark(lk); throw new Error("帳號或密碼錯誤"); }
    const h = await hashPw(pw, salt);
    try { await R(k + "/session/" + uid).set(h); } catch (e) { failMark(lk); throw new Error("帳號或密碼錯誤"); }
    LS.removeItem("party_login_fail"); LS.setItem(SESS, uid); needRelogin = false;
    return uid;
  }
  let panelMsg = "", pulled = false, pushTimer = null, ctx = null, friendsCache = {}, names = {}, online = {}, invites = {}, onPulled = null;

  async function hashPw(pw, saltHex) {
    const km = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]);
    return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", salt: unhex(saltHex), iterations: 120000, hash: "SHA-256" }, km, 256));
  }

  // ===== 雲端存檔：寵物 + 錢包，時間較新者為準 =====
  const localTs = () => Number(LS.getItem("party_save_ts")) || 0;
  function localSave() {
    return JSON.stringify({ ts: localTs(), wallet: LS.getItem("party_pet_wallet_v1") || "", pet: LS.getItem("party_pet_v2") || "", badge: LS.getItem("party_pet") || "", prog: LS.getItem("party_prog_v1") || "" });
  }
  function applySave(s) {
    try {
      const o = JSON.parse(s);
      ["party_pet_wallet_v1:wallet", "party_pet_v2:pet", "party_pet:badge", "party_prog_v1:prog"].forEach(p => {
        const [k, f] = p.split(":"); if (o[f]) LS.setItem(k, o[f]); else LS.removeItem(k);
      });
      LS.setItem("party_save_ts", String(o.ts || 0));
      return true;
    } catch (e) { return false; }
  }
  function touch() {            // 本機資料有變動：記時間，登入中就排程上傳
    LS.setItem("party_save_ts", String(Date.now()));
    if (!logged() || !getDb()) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(push, 1500);
  }
  function push() {
    if (!logged() || !getDb() || !pulled) return;
    ensureAuth().then(() => {
      if (!sessionOK()) { needRelogin = true; renderPanel(); dot(); return; }
      return R(key() + "/save").set(localSave());
    }).catch(() => {});
  }
  function pull() {
    if (!logged() || !getDb()) return Promise.resolve(false);
    return R(key() + "/save").once("value").then(s => {
      pulled = true;
      const v = s.val();
      if (v) {
        let ts = 0; try { ts = JSON.parse(v).ts || 0; } catch (e) {}
        if (ts > localTs()) { applySave(v); if (onPulled) onPulled(); return true; }
        if (ts < localTs()) push();
      } else push();
      return false;
    }).catch(() => { pulled = true; return false; });
  }

  // ===== 登入 / 註冊 / 登出 =====
  function enter(k, user, profile) {
    LS.setItem("party_acct", k); LS.setItem("party_acct_name", user); LS.setItem("party_uid", "a_" + k);
    if (profile) { if (profile.name) LS.setItem("party_name", profile.name); if (profile.av) LS.setItem("party_av", profile.av); }
    location.reload();
  }
  async function register(user, pw) {
    if (!NAME_RE.test(user)) throw new Error("帳號要 2～12 字，只能用中英文、數字、底線");
    if (pw.length < 6) throw new Error("密碼至少 6 個字");
    if (/^(.)\1+$/.test(pw) || ["123456", "1234567", "12345678", "password", "qwerty", "abc123", "111111", "000000", "123123", "654321"].indexOf(pw.toLowerCase()) >= 0 || pw.toLowerCase() === user.toLowerCase()) throw new Error("這個密碼太好猜了，請換一個");
    if (!getDb()) throw new Error("連線元件尚未載入");
    const uid = await ensureAuth();
    const k = user.toLowerCase(), salt = hex(crypto.getRandomValues(new Uint8Array(16))), h = await hashPw(pw, salt);
    try { await R(k + "/auth").set({ user, salt, hash: h, createdAt: Date.now() }); }
    catch (e) { throw new Error("這個帳號已經有人用了（或規則尚未更新）"); }
    await R(k + "/session/" + uid).set(h);
    LS.setItem(SESS, uid); LS.setItem("party_acct", k); touch();
    await R(k + "/profile").set({ name: LS.getItem("party_name") || user, av: LS.getItem("party_av") || "" });
    pulled = true; await R(k + "/save").set(localSave());
    enter(k, user, null);
  }
  async function login(user, pw) {
    if (!getDb()) throw new Error("連線元件尚未載入");
    const k = user.toLowerCase();
    await claimSession(k, pw);
    const a = { user: (await R(k + "/auth/user").once("value")).val() || user };
    const [p, sv] = await Promise.all([R(k + "/profile").once("value"), R(k + "/save").once("value")]);
    const v = sv.val(); let ts = 0; try { ts = v ? JSON.parse(v).ts || 0 : 0; } catch (e) {}
    if (v && ts >= localTs()) applySave(v);   // 雲端較新（或同樣新）：用雲端
    enter(k, a.user || user, p.val());
  }
  function logout() {
    if (!confirm("確定登出？\n這台裝置上的寵物與錢包會清掉，但雲端有存檔，下次登入就會回來。")) return;
    if (getDb()) { getDb().ref("presence/" + key()).remove(); if (authUid) R(key() + "/session/" + authUid).remove().catch(() => {}); }
    LS.removeItem(SESS);
    ["party_acct", "party_acct_name", "party_pet_wallet_v1", "party_pet_v2", "party_pet", "party_prog_v1", "party_save_ts"].forEach(x => LS.removeItem(x));
    LS.setItem("party_uid", "u_" + Math.random().toString(36).slice(2, 9));
    location.reload();
  }
  function saveProfile() {
    if (!logged() || !getDb()) return;
    ensureAuth().then(() => { if (sessionOK()) return R(key() + "/profile").set({ name: LS.getItem("party_name") || "", av: LS.getItem("party_av") || "" }); }).catch(() => {});
    getDb().ref("presence/" + key() + "/name").set(LS.getItem("party_name") || "").catch(() => {});
  }

  // ===== 好友 =====
  async function addFriend(user) {
    const k = user.trim().toLowerCase();
    if (!k) throw new Error("請輸入好友帳號");
    if (k === key()) throw new Error("不能加自己");
    await ensureAuth(); if (!sessionOK()) throw new Error("請先重新輸入密碼（見上方提示）");
    const ex = await R(k + "/auth/user").once("value");
    if (!ex.exists()) throw new Error("找不到這個帳號");
    const mine = (await R(key() + "/friends/" + k).once("value")).val();
    if (mine === "ok") throw new Error("你們已經是好友了");
    const ok = mine === "in";   // 對方先送過邀請 → 直接成為好友
    const u = {}; u[key() + "/friends/" + k] = ok ? "ok" : "out"; u[k + "/friends/" + key()] = ok ? "ok" : "in";
    await getDb().ref("accounts").update(u);
    return ok ? "已成為好友！" : "好友邀請已送出";
  }
  function setFriend(k, val) {   // val: "ok" 接受 / null 刪除或拒絕
    if (!sessionOK()) { panelMsg = "請先重新輸入密碼"; renderPanel(); return; }
    const u = {}; u[key() + "/friends/" + k] = val; u[k + "/friends/" + key()] = val;
    return getDb().ref("accounts").update(u);
  }
  const nameOf = k => esc(names[k] || k);
  function watchFriends() {
    R(key() + "/friends").on("value", s => {
      friendsCache = s.val() || {};
      Object.keys(friendsCache).forEach(k => {
        if (names[k] === undefined) { names[k] = ""; R(k + "/auth/user").once("value", n => { names[k] = n.val() || k; renderPanel(); }); }
      });
      renderPanel(); dot();
    });
    getDb().ref("presence").on("value", s => { online = s.val() || {}; renderPanel(); });
    R(key() + "/invites").on("value", s => { invites = s.val() || {}; renderToasts(); });
  }
  function dot() {
    const n = Object.values(friendsCache).filter(v => v === "in").length + Object.keys(invites).length;
    const b = $("acct-fab"); if (b) b.dataset.n = needRelogin ? "!" : n ? String(n) : "";
  }
  function setupPresence() {
    const p = getDb().ref("presence/" + key());
    getDb().ref(".info/connected").on("value", c => {
      if (c.val() !== true) return;
      p.onDisconnect().remove();
      p.set({ name: LS.getItem("party_name") || LS.getItem("party_acct_name") || "", t: Date.now() });
    });
  }

  // ===== 邀請 =====
  function invite(toKey) {
    if (!ctx || !sessionOK()) return;
    R(toKey + "/invites").push({ from: LS.getItem("party_name") || LS.getItem("party_acct_name"), page: ctx.page, code: ctx.code, title: ctx.title, t: Date.now() });
  }
  function renderToasts() {
    let box = $("acct-toasts");
    if (!box) { box = document.createElement("div"); box.id = "acct-toasts"; document.body.appendChild(box); }
    const now = Date.now();
    box.innerHTML = Object.keys(invites).filter(id => now - invites[id].t < 600000).map(id => {
      const v = invites[id];
      return `<div class="acct-toast"><b>${esc(v.from)}</b> 邀你玩 <b>${esc(v.title)}</b>（房號 ${esc(v.code)}）
        <div><button class="btn btn-green" data-join="${esc(id)}">加入</button><button class="btn btn-sec" data-no="${esc(id)}">忽略</button></div></div>`;
    }).join("");
    Object.keys(invites).filter(id => now - invites[id].t >= 600000).forEach(id => R(key() + "/invites/" + id).remove());
    box.onclick = e => {
      const j = e.target.dataset.join, n = e.target.dataset.no;
      if (j && invites[j]) { const v = invites[j]; R(key() + "/invites/" + j).remove(); if (/^[a-z_]+\.html$/.test(v.page) && /^[A-Za-z0-9]{4}$/.test(v.code)) location.href = v.page + "?room=" + v.code; }
      if (n) R(key() + "/invites/" + n).remove();
    };
    dot();
  }

  // ===== 面板 =====
  function open() { $("acct-modal").classList.remove("hidden"); renderPanel(); }
  function close() { $("acct-modal").classList.add("hidden"); }
  function renderPanel() {
    const box = $("acct-body"); if (!box || $("acct-modal").classList.contains("hidden")) return;
    if (!logged()) {
      box.innerHTML = `<p class="note">登入後，寵物、金幣與頭貼可以在不同手機／電腦同步，也能加好友、邀請好友一起玩。</p>
        <input type="text" id="ac-user" placeholder="帳號（2～12 字）" maxlength="12" autocomplete="username">
        <input type="password" id="ac-pw" placeholder="密碼（至少 6 字）" autocomplete="current-password">
        <p class="note" id="ac-msg" style="color:#ff7597;"></p>
        <div class="row"><button class="btn btn-primary" id="ac-login">登入</button><button class="btn btn-green" id="ac-reg">註冊新帳號</button></div>
        <p class="note">⚠️ 這是小型派對網站，安全性不比銀行。請不要使用你在其他網站用過的密碼。</p>`;
      const go = async fn => {
        $("ac-msg").textContent = "處理中…";
        try { await fn($("ac-user").value.trim(), $("ac-pw").value); } catch (e) { $("ac-msg").textContent = e.message || String(e); }
      };
      $("ac-login").onclick = () => go(login); $("ac-reg").onclick = () => go(register);
      return;
    }
    if (needRelogin) {
      box.innerHTML = `<p class="note" style="color:#ffbe0b;">🔐 為了安全，網站更新了登入方式。請再輸入一次「${esc(LS.getItem("party_acct_name"))}」的密碼，這台裝置才能繼續同步與加好友（你的資料都還在）。</p>
        <input type="password" id="ac-pw" placeholder="密碼" autocomplete="current-password">
        <p class="note" id="ac-msg" style="color:#ff7597;">${esc(panelMsg)}</p>
        <div class="row"><button class="btn btn-primary" id="ac-relogin">確認</button><button class="btn btn-sec" id="ac-out">登出</button></div>`;
      $("ac-out").onclick = logout;
      $("ac-relogin").onclick = async () => {
        panelMsg = "";
        try { await claimSession(key(), $("ac-pw").value); pulled = false; await pull(); renderPanel(); dot(); } catch (e) { panelMsg = e.message || String(e); renderPanel(); }
      };
      return;
    }
    const ks = Object.keys(friendsCache), inn = ks.filter(k => friendsCache[k] === "in"), ok = ks.filter(k => friendsCache[k] === "ok"), out = ks.filter(k => friendsCache[k] === "out");
    ok.sort((a, b) => (online[b] ? 1 : 0) - (online[a] ? 1 : 0));
    box.innerHTML = `<p>已登入：<b>${esc(LS.getItem("party_acct_name"))}</b> <button class="btn btn-sec" id="ac-out" style="width:auto;padding:4px 10px;margin:0 0 0 6px;font-size:.8rem;">登出</button></p>
      <div class="row"><input type="text" id="ac-add" placeholder="輸入好友的帳號" maxlength="12" style="margin-bottom:0"><button class="btn btn-green" id="ac-addbtn">加好友</button></div>
      <p class="note" id="ac-msg">${esc(panelMsg)}</p>
      ${inn.length ? "<h3>想加你為好友</h3>" + inn.map(k => `<div class="frow"><span>${nameOf(k)}</span><span><button class="btn btn-green" data-ok="${esc(k)}">接受</button><button class="btn btn-sec" data-del="${esc(k)}">拒絕</button></span></div>`).join("") : ""}
      <h3>好友（${ok.length}）</h3>
      ${ok.length ? ok.map(k => `<div class="frow"><span><span style="color:${online[k] ? "#8ac926" : "#6b5a85"}">●</span> ${nameOf(k)}</span><span>${online[k] && ctx ? `<button class="btn btn-primary" data-inv="${esc(k)}">邀請</button>` : ""}<button class="btn btn-sec" data-del="${esc(k)}">✕</button></span></div>`).join("") : '<p class="note">還沒有好友，輸入對方帳號送出邀請吧。</p>'}
      ${out.length ? "<h3>等待對方接受</h3>" + out.map(k => `<div class="frow"><span>${nameOf(k)}</span><button class="btn btn-sec" data-del="${esc(k)}">取消</button></div>`).join("") : ""}
      ${ctx ? `<p class="note">目前房間：${esc(ctx.title)} ${esc(ctx.code)}，按好友旁的「邀請」。</p>` : ""}`;
    $("ac-out").onclick = logout;
    $("ac-addbtn").onclick = async () => { try { panelMsg = await addFriend($("ac-add").value); } catch (e) { panelMsg = e.message; } renderPanel(); };
    box.onclick = e => {
      const t = e.target.dataset;
      if (t.ok) setFriend(t.ok, "ok"); if (t.del) setFriend(t.del, null);
      if (t.inv) { invite(t.inv); e.target.textContent = "已邀請"; e.target.disabled = true; }
    };
  }
  function build() {
    const st = document.createElement("style");
    st.textContent = `#acct-fab{position:fixed;left:8px;bottom:8px;z-index:150;width:42px;height:42px;border-radius:50%;border:3px solid #000;background:#ffbe0b;font-size:1.3rem;cursor:pointer;box-shadow:3px 3px 0 #000;padding:0}
#acct-fab[data-n]:not([data-n=""])::after{content:attr(data-n);position:absolute;top:-6px;right:-6px;background:#ff4d6d;color:#fff;border:2px solid #000;border-radius:50%;min-width:20px;height:20px;font-size:.75rem;line-height:16px}
body{padding-bottom:58px}
#acct-toasts{position:fixed;left:0;right:0;top:8px;z-index:300;display:flex;flex-direction:column;align-items:center;gap:8px;pointer-events:none}
.acct-toast{pointer-events:auto;background:#2d1b42;border:4px solid #ffbe0b;outline:3px solid #000;padding:10px 14px;max-width:92vw;text-align:center}
.acct-toast .btn{width:auto;display:inline-block;margin:6px 4px 0;padding:6px 14px}
.frow{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 0;border-bottom:2px dashed #4a2c6b}
.frow .btn{width:auto;display:inline-block;margin:0 0 0 4px;padding:4px 10px;font-size:.85rem}
#acct-body h3{margin:12px 0 4px;font-size:1rem;color:#ffbe0b}`;
    document.head.appendChild(st);
    document.body.insertAdjacentHTML("beforeend", `<button id="acct-fab" title="帳號與好友">${typeof pix === "function" ? pix("people", 28) : "好友"}</button>
<div class="modal hidden" id="acct-modal"><div class="modal-box" style="max-height:90vh;overflow-y:auto;"><h2>${typeof pix === "function" ? pix("people", 26) + " " : ""}帳號與好友</h2><div id="acct-body"></div>
<button class="btn btn-primary" id="acct-close" style="margin:14px 0 0;">關閉</button></div></div>`);
    $("acct-fab").onclick = open; $("acct-close").onclick = close;
  }
  function init() {
    build();
    if (!logged()) return;
    const go = () => {
      if (!getDb()) return setTimeout(go, 300);
      setupPresence(); watchFriends();
      ensureAuth().then(() => { if (!sessionOK()) { needRelogin = true; dot(); } pull(); }).catch(() => { pull(); });
      document.addEventListener("visibilitychange", () => { if (!document.hidden) pull(); });
    };
    go();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();

  return {
    logged, key, touch, pull, open, saveProfile,
    setRoom(c) { ctx = c; renderPanel(); },
    onPulled(f) { onPulled = f; },
    whenReady() { return new Promise(r => { const t = () => (!logged() || pulled) ? r() : setTimeout(t, 100); t(); }); }
  };
})();
