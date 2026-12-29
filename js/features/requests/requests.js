import { watch, change, currentUser } from "../../core/db.js";
import { log } from "../../core/history.js";
import { REQUESTS, listText, compare, idOf } from "../../core/printing.js";
import { notify, ask } from "../../core/popup.js";

export const isPrinter = () => { try { return localStorage.getItem("isPrinter") === "1"; } catch { return false; } };

export function mountRequests(root) {
  root.innerHTML = `
    <h2>Giấy cần xuất cho đá đã cẩu</h2>
    <p><label class="check"><input type="checkbox"> Máy này của nhân viên in giấy (hiện popup khi có yêu cầu mới)</label></p>
    <div class="table-wrap"><table>
      <thead><tr><th>Thời gian</th><th>Vị trí</th><th>Giấy cần xuất</th><th>Người cẩu</th><th></th></tr></thead>
      <tbody></tbody>
    </table></div>`;
  const check = root.querySelector("input"), body = root.querySelector("tbody");
  check.checked = isPrinter();
  check.onchange = () => { try { localStorage.setItem("isPrinter", check.checked ? "1" : ""); } catch { notify("Trình duyệt không cho lưu lựa chọn này."); } };

  let requests = {}, papers = {};

  async function issue(key, r) {
    const rows = compare(Object.values(r.items), papers);
    const give = rows.map(x => ({ ...x, qty: Math.min(x.need, x.have) })).filter(x => x.qty);
    if (!give.length) return notify("Kho chưa có giấy cho yêu cầu này. Hãy in rồi nhập ở Thêm giấy.");
    const left = rows.filter(x => x.short).map(({ code, type, height, width, short }) => ({ code, type, height, width, qty: short }));
    if (!(await ask(`Xuất: ${listText(give)}.${left.length ? ` Còn thiếu: ${listText(left)}.` : ""}`))) return;
    const by = currentUser(), at = Date.now(), issued = { ...r.issued };
    for (const x of give) {
      x.key = Object.keys(papers).find(k => idOf(papers[k]) === idOf(x));
      issued[x.key] = (issued[x.key] || 0) + x.qty;
    }
    try {
      const done = await change(REQUESTS, key, old => !old ? null : old.updated !== r.updated || old.done ? undefined : { ...old, items: left, issued, done: !left.length, updated: at });
      if (!done) return notify("Yêu cầu vừa được người khác xử lý.");
      for (const x of give) {
        await change("papers", x.key, old => !old ? null : { ...old, qty: Math.max(0, old.qty - x.qty), by, at });
      }
      await log(r.cell, "Xuất giấy cho đá đã cẩu", listText(give));
    } catch { notify("Chưa xuất được trọn vẹn. Kiểm tra mạng, kho giấy và yêu cầu."); }
  }

  function render() {
    body.replaceChildren();
    const open = Object.entries(requests).filter(([, r]) => !r.done).sort(([, a], [, b]) => a.at - b.at);
    for (const [key, r] of open) {
      const tr = body.insertRow();
      const items = compare(Object.values(r.items || {}), papers)
        .map(x => `${x.code} ${x.type} (${x.height}×${x.width}): cần ${x.need}, kho ${x.have}${x.short ? `, thiếu ${x.short}` : ""}`).join("; ");
      for (const text of [new Date(r.at).toLocaleString("vi-VN"), r.cell, items, r.by]) tr.insertCell().textContent = text;
      const button = Object.assign(document.createElement("button"), { textContent: "Xuất giấy", className: "primary" });
      button.onclick = () => issue(key, r);
      tr.insertCell().append(button);
    }
    if (!open.length) Object.assign(body.insertRow().insertCell(), { colSpan: 5 }).textContent = "Không có yêu cầu xuất giấy nào.";
  }

  const a = watch(REQUESTS, value => { requests = value; render(); }, () => {
    body.replaceChildren();
    Object.assign(body.insertRow().insertCell(), { colSpan: 5 }).textContent = "Không đọc được yêu cầu. Hãy dán lại database.rules.json vào Firebase rồi Publish.";
  });
  const b = watch("papers", value => { papers = value; render(); });
  return () => { a(); b(); };
}
