import { watch } from "../../core/db.js";
import { compare } from "../../core/printing.js";

export function mountSummary(root) {
  root.innerHTML = `
    <h2>Tổng hợp giấy cần in cho đá trên kệ</h2>
    <p class="total" aria-live="polite"></p>
    <div class="table-wrap"><table>
      <thead><tr><th>Mã giấy</th><th>Loại</th><th>Dài × Ngang (cm)</th><th>Đá chờ in</th><th>Giấy đang có</th><th>Cần in</th><th>Vị trí đá</th></tr></thead>
      <tbody></tbody>
    </table></div>`;
  const body = root.querySelector("tbody"), total = root.querySelector(".total");
  let shelves = {}, papers = {};

  function render() {
    const groups = new Map();
    for (const [cell, record] of Object.entries(shelves)) {
      if (!["waiting", "full"].includes(record.status)) continue;
      for (const x of Object.values(record.stones || {})) {
        const code = String(x.code).trim().toUpperCase();
        const key = JSON.stringify([code, x.type, Number(x.height), Number(x.width)]);
        const group = groups.get(key) || { code, type: x.type, height: x.height, width: x.width, qty: 0, cells: new Set() };
        group.qty += Number(x.qty) || 0;
        group.cells.add(cell);
        groups.set(key, group);
      }
    }
    const rows = compare([...groups.values()], papers)
      .filter(x => x.short)
      .sort((a, b) => a.code.localeCompare(b.code) || a.type.localeCompare(b.type));
    body.replaceChildren();
    for (const x of rows) {
      const tr = body.insertRow();
      for (const text of [x.code, x.type, `${x.height} × ${x.width}`, x.need, x.have, x.short, [...x.cells].join(", ")]) tr.insertCell().textContent = text;
    }
    total.textContent = rows.length ? `${rows.length} mẫu, tổng cộng ${rows.reduce((n, x) => n + x.short, 0)} tờ cần in.` : "";
    if (!rows.length) body.insertRow().insertCell().textContent = "Đủ giấy cho toàn bộ đá đang chờ in.";
  }

  render();
  const a = watch("shelves", value => { shelves = value; render(); });
  const b = watch("papers", value => { papers = value; render(); });
  return () => { a(); b(); };
}
