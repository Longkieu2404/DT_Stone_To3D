import { notify, ask } from "../../core/popup.js";
import { watch, change, currentUser } from "../../core/db.js";
import { showPaperHistory } from "./paper-history.js";
import { mountSummary } from "./summary.js";
import { mountRequests } from "../requests/requests.js";
import { log } from "../../core/history.js";

const PATH = "papers";
const keyOf = p => encodeURIComponent([p.code, p.type, p.width, p.height].join("|")).replaceAll(".", "%2E");
const stamp = () => ({ by: currentUser(), at: Date.now() });
const fail = () => notify("Chưa lưu được. Kiểm tra mạng và quyền truy cập rồi thử lại.");

let tab = "out";

function mount(root) {
  root.innerHTML = `
    <div class="subtabs">
      <button type="button" data-tab="out">Xuất giấy</button>
      <button type="button" data-tab="in">Thêm giấy</button>
    </div>
    <div data-panel="out">
    <section class="requests"></section>
    <h2>Kho giấy</h2>
    <div class="toolbar"><input autocomplete="off" type="search" placeholder="Tìm mã giấy" aria-label="Tìm mã giấy"></div>
    <div class="table-wrap"><table>
      <thead><tr><th>Mã giấy</th><th>Loại</th><th>Dài × Ngang (cm)</th><th>Số lượng</th><th>Cập nhật</th><th>Xuất giấy</th></tr></thead>
      <tbody></tbody>
    </table></div>
    <p><button type="button" data-history="out">Xem lịch sử xuất giấy</button></p>
    </div>
    <div data-panel="in">
    <section class="summary"></section>
    <h2>Thêm giấy</h2>
    <form autocomplete="off" class="paper-form">
      <label class="sample">Chọn mẫu trên kệ <select></select></label>
      <label>Mã giấy <input autocomplete="off" name="code" required maxlength="40"></label>
      <label>Loại <select name="type"><option>T</option><option>S</option></select></label>
      <label>Dài (cm) <input autocomplete="off" name="height" type="number" required min="0.01" step="any"></label>
      <label>Ngang (cm) <input autocomplete="off" name="width" type="number" required min="0.01" step="any"></label>
      <label>Số lượng <input autocomplete="off" name="qty" type="number" required min="1" step="1"></label>
      <button class="primary">Thêm giấy</button>
    </form>
    <p><button type="button" data-history="in">Xem lịch sử thêm giấy</button></p>
    </div>`;
  const show = name => {
    tab = name;
    root.querySelectorAll("[data-panel]").forEach(el => el.hidden = el.dataset.panel !== name);
    root.querySelectorAll("[data-tab]").forEach(el => el.setAttribute("aria-pressed", el.dataset.tab === name));
  };
  root.querySelectorAll("[data-tab]").forEach(el => el.onclick = () => show(el.dataset.tab));
  root.querySelectorAll("[data-history]").forEach(el => el.onclick = () => showPaperHistory(el.dataset.history));
  show(tab);

  const find = s => root.querySelector(s);
  const form = find("form"), search = find("[type=search]"), body = find("tbody");
  const picker = find(".sample select");
  let data = {}, samples = new Map();

  picker.onchange = () => {
    const sample = samples.get(picker.value);
    if (!sample) return form.reset();
    for (const name of ["code", "type", "width", "height"]) form.elements[name].value = sample[name] ?? "";
    form.elements.qty.focus();
  };

  function row(key, p) {
    const tr = document.createElement("tr");
    for (const text of [p.code, p.type, `${p.height} × ${p.width}`, p.qty, `${new Date(p.at).toLocaleString("vi-VN")}, ${p.by}`]) {
      tr.insertCell().textContent = text;
    }
    const actions = tr.insertCell();
    actions.innerHTML = `<input autocomplete="off" type="number" min="1" step="1" value="1" aria-label="Số lượng xuất"> <button>Xuất</button> <button>Xóa</button>`;
    const [amount, take, remove] = actions.children;
    take.onclick = async () => {
      const n = Number(amount.value);
      if (!Number.isInteger(n) || n < 1) return notify("Nhập số lượng là số nguyên từ 1 trở lên.");
      try {
        const done = await change(PATH, key, old => !old ? null : old.qty < n ? undefined : { ...old, qty: old.qty - n, ...stamp() });
        if (!done) return notify("Số lượng xuất lớn hơn số còn lại.");
        await log("Giấy in", "Xuất giấy", `${p.code} (${p.type}) ${p.height}×${p.width}: ${n}`);
      } catch { fail(); }
    };
    remove.onclick = () => ask(`Xóa dòng ${p.code} (${p.type})?`).then(ok => ok && change(PATH, key, () => null)
      .then(() => log("Giấy in", "Xóa dòng", `${p.code} (${p.type}) ${p.height}×${p.width}, còn ${p.qty}`)).catch(fail));
    return tr;
  }

  function render() {
    const q = search.value.trim().toUpperCase();
    const list = Object.entries(data)
      .filter(([, p]) => p.code.includes(q))
      .sort(([, a], [, b]) => a.code.localeCompare(b.code) || a.type.localeCompare(b.type));
    body.replaceChildren(...list.map(([key, p]) => row(key, p)));
    if (!list.length) Object.assign(body.insertRow().insertCell(), { colSpan: 6 }).textContent = q ? "Không tìm thấy mã giấy." : "Chưa có giấy. Thêm mẫu đầu tiên ở trên.";
  }

  form.onsubmit = async e => {
    e.preventDefault();
    const input = Object.fromEntries(new FormData(form));
    const paper = { code: input.code.trim().toUpperCase(), type: input.type, width: Number(input.width), height: Number(input.height) };
    const qty = Number(input.qty);
    if (!paper.code) return;
    const key = keyOf(paper), existed = key in data;
    form.reset();
    try {
      await change(PATH, key, old => ({ ...paper, qty: (old?.qty || 0) + qty, ...stamp() }));
      await log("Giấy in", "Thêm giấy", `${paper.code} (${paper.type}) ${paper.height}×${paper.width}: ${qty}`);
      notify(existed ? `Đã cộng thêm ${qty} vào ${paper.code} (${paper.type}).` : `Đã tạo dòng mới ${paper.code} (${paper.type}).`);
    } catch { fail(); }
  };

  search.oninput = render;
  render();
  const stopPapers = watch(PATH, value => { data = value; render(); }, () => notify("Không đọc được dữ liệu. Kiểm tra Database Rules."));
  const stopShelves = watch("shelves", value => {
    const stones = Object.values(value).flatMap(cell => Object.values(cell.stones || {}));
    samples = new Map(stones.map(x => {
      const sample = { ...x, code: x.code.trim().toUpperCase() };
      return [`${sample.code} (${sample.type}): ${sample.height || "?"} × ${sample.width || "?"} cm`, sample];
    }));
    const chosen = picker.value;
    picker.replaceChildren(
      new Option(samples.size ? "Nhập tay (mẫu mới)" : "Kệ chưa có mẫu, hãy nhập tay", ""),
      ...[...samples.keys()].sort().map(label => new Option(label))
    );
    picker.value = samples.has(chosen) ? chosen : "";
  });
  const stopRequests = mountRequests(find(".requests"));
  const stopSummary = mountSummary(find(".summary"));
  return () => { stopPapers(); stopShelves(); stopRequests(); stopSummary(); };
}

export default { id: "giay-in", title: "Giấy in", mount };
