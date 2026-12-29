import { watch, change } from "../../core/db.js";
import { log } from "../../core/history.js";
import { REQUESTS, listText } from "../../core/printing.js";
import { notify, ask } from "../../core/popup.js";

export const isPrinter = () => { try { return localStorage.getItem("isPrinter") === "1"; } catch { return false; } };

export function mountRequests(root) {
  root.innerHTML = `
    <h2>Giấy cần in</h2>
    <p><label class="check"><input type="checkbox"> Máy này của nhân viên in giấy (hiện popup khi có yêu cầu mới)</label></p>
    <div class="table-wrap"><table>
      <thead><tr><th>Thời gian</th><th>Vị trí</th><th>Giấy cần in</th><th>Người cẩu</th><th></th></tr></thead>
      <tbody></tbody>
    </table></div>`;
  const check = root.querySelector("input"), body = root.querySelector("tbody");
  check.checked = isPrinter();
  check.onchange = () => { try { localStorage.setItem("isPrinter", check.checked ? "1" : ""); } catch { notify("Trình duyệt không cho lưu lựa chọn này."); } };

  return watch(REQUESTS, value => {
    body.replaceChildren();
    for (const [key, r] of Object.entries(value).sort(([, a], [, b]) => a.at - b.at)) {
      const tr = body.insertRow(), items = Object.values(r.items);
      for (const text of [new Date(r.at).toLocaleString("vi-VN"), r.cell, listText(items), r.by]) tr.insertCell().textContent = text;
      const button = Object.assign(document.createElement("button"), { textContent: "Đã chuẩn bị" });
      button.onclick = async () => {
        if (!(await ask("Đã in và chuẩn bị đủ giấy cho yêu cầu này?"))) return;
        try {
          await change(REQUESTS, key, () => null);
          await log(r.cell, "Đã chuẩn bị giấy", listText(items));
        } catch { notify("Chưa lưu được. Kiểm tra mạng và quyền truy cập."); }
      };
      tr.insertCell().append(button);
    }
    if (!body.rows.length) body.insertRow().insertCell().textContent = "Không có mẫu giấy nào đang thiếu.";
  }, () => {
    body.replaceChildren();
    body.insertRow().insertCell().textContent = "Không đọc được yêu cầu in giấy. Hãy dán lại database.rules.json vào Firebase rồi Publish.";
  });
}
