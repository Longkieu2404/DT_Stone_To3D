import { notify } from "../../core/popup.js";
import { watch } from "../../core/db.js";
import { HISTORY } from "../../core/history.js";

function mount(root) {
  root.innerHTML = `
    <div class="toolbar"><input autocomplete="off" type="search" placeholder="Tìm theo vị trí, mã, người hoặc thao tác" aria-label="Tìm trong lịch sử"></div>
    <p>Hiển thị tối đa 500 thay đổi gần nhất.</p>
    <div class="table-wrap"><table>
      <thead><tr><th>Thời gian</th><th>Người</th><th>Vị trí</th><th>Thao tác</th><th>Chi tiết</th></tr></thead>
      <tbody></tbody>
    </table></div>`;
  const search = root.querySelector("input"), body = root.querySelector("tbody");
  let entries = [];

  function render() {
    const q = search.value.trim().toLowerCase();
    body.replaceChildren();
    for (const x of entries) {
      const cols = [new Date(x.at).toLocaleString("vi-VN"), x.by, x.place, x.action, x.detail];
      if (q && !cols.join(" ").toLowerCase().includes(q)) continue;
      const tr = body.insertRow();
      for (const text of cols) tr.insertCell().textContent = text;
    }
    if (!body.rows.length) body.insertRow().insertCell().textContent = "Chưa có thay đổi nào phù hợp.";
  }

  search.oninput = render;
  render();
  return watch(HISTORY, value => {
    entries = Object.values(value).sort((a, b) => b.at - a.at).slice(0, 500);
    render();
  }, () => notify("Không đọc được lịch sử. Kiểm tra Database Rules."), 500);
}

export default { id: "lich-su", title: "Lịch sử", mount };
