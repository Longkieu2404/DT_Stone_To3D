import { notify } from "./core/popup.js";
import * as db from "./core/db.js";
import shelves from "./features/shelves/shelves.js";
import suggest from "./features/suggest/suggest.js";
import requests, { isPrinter } from "./features/requests/requests.js";
import papers from "./features/papers/papers.js";
import history from "./features/history/history.js";

const features = [shelves, suggest, requests, papers, history];

const $ = id => document.getElementById(id);
let unmount, stopRequests, known, pending = 0, signedIn = false;

function badge() {
  const link = document.querySelector('nav a[href="#can-in"]');
  if (link) link.textContent = pending ? `${requests.title} (${pending})` : requests.title;
}

function follow() {
  stopRequests?.();
  known = undefined;
  stopRequests = db.watch("paperRequests", value => {
    const keys = Object.keys(value);
    pending = keys.length;
    badge();
    if (isPrinter() && keys.some(key => !known?.has(key))) notify(`Có ${pending} yêu cầu in giấy đang chờ. Mở mục "Cần in giấy".`);
    known = new Set(keys);
  });
}

function route() {
  if (!signedIn) return;
  const feature = features.find(f => `#${f.id}` === location.hash) || features[0];
  unmount?.();
  unmount = feature.mount($("view"));
  $("nav").replaceChildren(...features.map(f => {
    const a = Object.assign(document.createElement("a"), { href: `#${f.id}`, textContent: f.title });
    a.classList.toggle("active", f === feature);
    return a;
  }));
  badge();
}

function onUser(user) {
  signedIn = !!user;
  $("login").hidden = signedIn;
  $("logout").hidden = !signedIn || db.isDemo;
  if (signedIn) {
    route();
    return follow();
  }
  stopRequests?.();
  unmount?.();
  unmount = null;
  $("view").replaceChildren();
  $("nav").replaceChildren();
  $("status").textContent = "Chưa đăng nhập";
}

const onConnection = ok => $("status").textContent =
  ok === null ? "Dùng thử: chưa đồng bộ" : ok ? "Đã đồng bộ" : "Mất kết nối";

$("login").onsubmit = async e => {
  e.preventDefault();
  try { await db.login(e.target.email.value, e.target.password.value); e.target.reset(); }
  catch { notify("Không đăng nhập được. Kiểm tra email, mật khẩu và mạng."); }
};
$("logout").onclick = () => db.logout();
window.onhashchange = route;
db.init(onUser, onConnection).catch(() => {
  $("status").textContent = "Chưa kết nối được";
  notify("Không tải được Firebase. Kiểm tra mạng và cấu hình.");
});
