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

function mount(root) {
  root.innerHTML = `
    <section class="requests"></section>
    <section class="summary"></section>
    <div class="stock-head">
      <h2>Kho giấy</h2>
      <button type="button" class="view-history">Xem lịch sử</button>
      <button type="button" class="open-add">Thêm giấy</button>
    </div>
    <div class="toolbar"><input autocomplete="off" type="search" placeholder="Tìm mã giấy" aria-label="Tìm mã giấy"></div>
    <div class="table-wrap"><table>
      <thead><tr><th>Mã giấy</th><th>Loại</th><th>Dài × Ngang (cm)</th><th>Số lượng</th><th>Cập nhật</th><th></th></tr></thead>
      <tbody></tbody>
    </table></div>
    <dialog class="add-paper">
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
      <div class="actions"><button type="button" class="close-add">Đóng</button></div>
    </dialog>`;
  const addDialog = root.querySelector(".add-paper");
  root.querySelector(".open-add").onclick = () => addDialog.showModal();
  root.querySelector(".close-add").onclick = () => addDialog.close();
  root.querySelector(".view-history").onclick = () => showPaperHistory();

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
    const remove = actions.appendChild(Object.assign(document.createElement("button"), { textContent: "Xóa" }));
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
    if (!list.length) Object.assign(body.insertRow().insertCell(), { colSpan: 6 }).textContent = q ? "Không tìm thấy mã giấy." : "Chưa có giấy. Bấm Thêm giấy để nhập mẫu đầu tiên.";
  }

  form.onsubmit = async e => {
    e.preventDefault();
    const input = Object.fromEntries(new FormData(form));
    const paper = { code: input.code.trim().toUpperCase(), type: input.type, width: Number(input.width), height: Number(input.height) };
    const qty = Number(input.qty);
    if (!paper.code) return;
    const key = keyOf(paper), existed = key in data;
    form.reset();
    addDialog.close();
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
