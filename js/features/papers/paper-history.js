import { watch } from "../../core/db.js";
import { HISTORY } from "../../core/history.js";

const ADDED = /^(.*) \(([TS])\) ([\d.]+×[\d.]+): (\d+)$/;
const ISSUED = /^(.*) ([TS]) \(([\d.]+×[\d.]+)\): (\d+) tờ$/;
const KINDS = {
  out: { label: "Xuất giấy", actions: { "Xuất giấy": ADDED, "Xuất giấy cho đá đã cẩu": ISSUED } },
  in: { label: "Thêm giấy", actions: { "Thêm giấy": ADDED } }
};

export function showPaperHistory() {
  const dialog = document.createElement("dialog");
  dialog.className = "paper-history";
  dialog.innerHTML = `<h2>Lịch sử giấy</h2>
    <div class="subtabs">${Object.entries(KINDS).map(([key, k]) => `<button type="button" data-kind-tab="${key}">Đã ${k.label.toLowerCase()}</button>`).join("")}</div>
    <div class="table-wrap"><table>
      <thead><tr><th>Thời gian</th><th>Người làm</th><th>Mã</th><th>Loại</th><th>Dài × Ngang (cm)</th><th>Số lượng</th><th class="place">Cho khoang</th></tr></thead>
      <tbody></tbody>
    </table></div>
    <div class="actions"><button type="button" class="close">Đóng</button></div>`;
  const body = dialog.querySelector("tbody"), tabs = dialog.querySelectorAll("[data-kind-tab]");
  let entries = [], kind = "out", problem = "";

  function render() {
    tabs.forEach(tab => tab.setAttribute("aria-pressed", tab.dataset.kindTab === kind));
    dialog.querySelector(".place").hidden = kind !== "out";
    body.replaceChildren();
    const { actions } = KINDS[kind];
    for (const x of entries.filter(x => actions[x.action]).sort((a, b) => b.at - a.at)) {
      for (const part of String(x.detail).split(", ")) {
        const found = part.match(actions[x.action]);
        if (!found) continue;
        const [, code, type, size, qty] = found;
        const cols = [new Date(x.at).toLocaleString("vi-VN"), String(x.by).split("@")[0], code, type, size, qty];
        if (kind === "out") cols.push(x.place === "Giấy in" ? "Xuất lẻ" : x.place);
        const tr = body.insertRow();
        for (const text of cols) tr.insertCell().textContent = text;
      }
    }
    if (!body.rows.length) Object.assign(body.insertRow().insertCell(), { colSpan: 7, textContent: problem || "Chưa có lịch sử." });
  }

  tabs.forEach(tab => tab.onclick = () => { kind = tab.dataset.kindTab; render(); });
  dialog.querySelector(".close").onclick = () => dialog.close();
  document.body.append(dialog);
  dialog.showModal();
  render();
  const stop = watch(HISTORY, value => { entries = Object.values(value); render(); },
    () => { problem = "Không đọc được lịch sử. Kiểm tra mạng và Database Rules."; render(); }, 5000);
  dialog.onclose = () => { stop(); dialog.remove(); };
}
