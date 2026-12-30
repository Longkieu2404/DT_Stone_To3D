import { watch } from "../../core/db.js";
import { HISTORY } from "../../core/history.js";

const ADDED = /^(.*) \(([TS])\) ([\d.]+×[\d.]+): (\d+)$/;
const ISSUED = /^(.*) ([TS]) \(([\d.]+×[\d.]+)\): (\d+) tờ$/;
const KINDS = {
  out: { title: "Lịch sử xuất giấy", actions: { "Xuất giấy": ADDED, "Xuất giấy cho đá đã cẩu": ISSUED } },
  in: { title: "Lịch sử thêm giấy", actions: { "Thêm giấy": ADDED } }
};

export function showPaperHistory(kind) {
  const { title, actions } = KINDS[kind];
  const dialog = document.createElement("dialog");
  dialog.className = "paper-history";
  dialog.innerHTML = `<h2>${title}</h2>
    <div class="table-wrap"><table>
      <thead><tr><th>Thời gian</th><th>Người làm</th><th>Mã</th><th>Loại</th><th>Dài × Ngang (cm)</th><th>Số lượng</th>${kind === "out" ? "<th>Cho khoang</th>" : ""}</tr></thead>
      <tbody></tbody>
    </table></div>
    <div class="actions"><button type="button">Đóng</button></div>`;
  const body = dialog.querySelector("tbody");
  dialog.querySelector("button").onclick = () => dialog.close();
  document.body.append(dialog);
  dialog.showModal();

  const message = text => {
    body.replaceChildren();
    Object.assign(body.insertRow().insertCell(), { colSpan: 7, textContent: text });
  };
  const stop = watch(HISTORY, value => {
    body.replaceChildren();
    for (const x of Object.values(value).filter(x => actions[x.action]).sort((a, b) => b.at - a.at)) {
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
    if (!body.rows.length) message("Chưa có lịch sử.");
  }, () => message("Không đọc được lịch sử. Kiểm tra mạng và Database Rules."), 5000);

  dialog.onclose = () => { stop(); dialog.remove(); };
}
