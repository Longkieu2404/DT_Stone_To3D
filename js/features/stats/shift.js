import { records } from "./parse.js";

const COLUMNS = [["craned", "Đá cẩu đi in (tấm)"], ["printed", "Đá in xong (tấm)"], ["added", "Giấy thêm (tờ)"], ["issued", "Giấy xuất (tờ)"]];
const pad = n => String(n).padStart(2, "0");
const dateValue = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function currentShift() {
  const d = new Date(), hour = d.getHours();
  if (hour < 7) d.setDate(d.getDate() - 1);
  return { date: dateValue(d), shift: hour >= 7 && hour < 19 ? "day" : "night" };
}

function range(date, shift) {
  const [y, m, d] = date.split("-").map(Number);
  return shift === "day"
    ? [new Date(y, m - 1, d, 7), new Date(y, m - 1, d, 19)]
    : [new Date(y, m - 1, d, 19), new Date(y, m - 1, d + 1, 7)];
}

export function mountShift(root) {
  root.innerHTML = `
    <div class="shift-head">
      <h2>Tổng hợp theo ca</h2>
      <input type="date" aria-label="Ngày bắt đầu ca">
      <select aria-label="Ca làm"><option value="day">Ca ngày (7h đến 19h)</option><option value="night">Ca đêm (19h đến 7h hôm sau)</option></select>
    </div>
    <p class="shift-info" aria-live="polite"></p>
    <div class="table-wrap"><table>
      <thead><tr><th>Mã</th><th>Loại</th>${COLUMNS.map(([, label]) => `<th>${label}</th>`).join("")}</tr></thead>
      <tbody></tbody>
    </table></div>`;
  const date = root.querySelector("input"), shift = root.querySelector("select"), body = root.querySelector("tbody");
  ({ date: date.value, shift: shift.value } = currentShift());
  const info = root.querySelector(".shift-info");
  let entries = [], follow = true;

  const sum = rows => rows.reduce((n, r) => n + r.qty, 0);

  function render() {
    body.replaceChildren();
    if (!date.value) return;
    const [start, end] = range(date.value, shift.value);
    const stamp = d => `${d.getHours()}h ngày ${d.getDate()}/${d.getMonth() + 1}`;
    info.textContent = `${follow ? "Ca đang làm" : "Đang xem ca khác"}: từ ${stamp(start)} đến ${stamp(end)}`;
    const data = COLUMNS.map(([kind]) => records(entries, kind).filter(r => r.at >= start && r.at < end));
    const keys = [...new Set(data.flat().map(r => JSON.stringify([r.code, r.type])))].map(key => JSON.parse(key))
      .sort(([a, x], [b, y]) => a.localeCompare(b) || y.localeCompare(x));
    for (const [code, type] of keys) {
      const tr = body.insertRow();
      const totals = data.map(rows => sum(rows.filter(r => r.code === code && r.type === type)));
      for (const text of [code, type, ...totals]) tr.insertCell().textContent = text;
    }
    if (!keys.length) {
      Object.assign(body.insertRow().insertCell(), { colSpan: 6, textContent: "Ca này chưa có số liệu." });
      return;
    }
    const tr = body.insertRow();
    tr.style.fontWeight = "700";
    Object.assign(tr.insertCell(), { colSpan: 2, textContent: "Tổng cộng" });
    for (const rows of data) tr.insertCell().textContent = sum(rows);
  }

  date.onchange = shift.onchange = () => {
    const now = currentShift();
    follow = !date.value || (date.value === now.date && shift.value === now.shift);
    if (!date.value) ({ date: date.value, shift: shift.value } = now);
    render();
  };
  const timer = setInterval(() => {
    if (!root.isConnected) return clearInterval(timer);
    const now = currentShift();
    if (follow && (date.value !== now.date || shift.value !== now.shift)) {
      ({ date: date.value, shift: shift.value } = now);
      render();
    }
  }, 30000);
  return value => { entries = value; render(); };
}
