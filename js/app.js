import { notify } from "./core/popup.js";
import "./core/icons.js";
import * as db from "./core/db.js";
import shelves from "./features/shelves/shelves.js";
import { isPrinter } from "./features/requests/requests.js";
import printRacks from "./features/print/print.js";
import stats from "./features/stats/stats.js";
import papers from "./features/papers/papers.js";

const features = [shelves, printRacks, papers, stats];

const $ = id => document.getElementById(id);
let unmount, stopRequests, known, pending = 0, signedIn = false;

function badge() {
  $("menu").classList.toggle("alerting", pending > 0);
  const link = document.querySelector('nav a[href="#giay-in"]');
  if (link) link.textContent = pending ? `${papers.title} (${pending})` : papers.title;
}

function follow() {
  stopRequests?.();
  known = undefined;
  stopRequests = db.watch("paperRequests", value => {
    const keys = Object.keys(value).filter(key => !value[key].done);
    pending = keys.length;
    badge();
    if (isPrinter() && keys.some(key => !known?.has(key))) notify(`Có ${pending} yêu cầu xuất giấy đang chờ. Mở mục "Giấy in".`);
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
}

$("login").onsubmit = async e => {
  e.preventDefault();
  try { await db.login(e.target.email.value, e.target.password.value); e.target.reset(); }
  catch { notify("Không đăng nhập được. Kiểm tra email, mật khẩu và mạng."); }
};
$("logout").onclick = () => {
  document.querySelector("header").classList.remove("open");
  db.logout();
};
const setMenu = open => {
  document.querySelector("header").classList.toggle("open", open);
  $("menu").setAttribute("aria-expanded", open);
};
$("menu").onclick = () => setMenu($("menu").getAttribute("aria-expanded") !== "true");
$("nav").onclick = $("backdrop").onclick = () => setMenu(false);
document.addEventListener("keydown", e => e.key === "Escape" && setMenu(false));
window.onhashchange = route;
db.init(onUser, () => {}).catch(() => {
  notify("Không tải được Firebase. Kiểm tra mạng và cấu hình.");
});
