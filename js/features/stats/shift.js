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
    <h2>Tổng hợp theo ca</h2>
    <div class="toolbar">
      <input type="date" aria-label="Ngày bắt đầu ca">
      <select aria-label="Ca làm"><option value="day">Ca ngày (7h đến 19h)</option><option value="night">Ca đêm (19h đến 7h hôm sau)</option></select>
    </div>
    <div class="table-wrap"><table>
      <thead><tr><th>Mã</th>${COLUMNS.map(([, label]) => `<th>${label}</th>`).join("")}</tr></thead>
      <tbody></tbody>
    </table></div>`;
  const date = root.querySelector("input"), shift = root.querySelector("select"), body = root.querySelector("tbody");
  ({ date: date.value, shift: shift.value } = currentShift());
  let entries = [];

  const describe = rows => {
    if (!rows.length) return "0";
    const sum = list => list.reduce((n, r) => n + r.qty, 0);
    const types = ["T", "S"].map(type => [type, sum(rows.filter(r => r.type === type))]).filter(([, n]) => n);
    return `${sum(rows)} (${types.map(([type, n]) => `${type}: ${n}`).join(", ")})`;
  };

  function render() {
    body.replaceChildren();
    if (!date.value) return;
    const [start, end] = range(date.value, shift.value);
    const data = COLUMNS.map(([kind]) => records(entries, kind).filter(r => r.at >= start && r.at < end));
    const codes = [...new Set(data.flat().map(r => r.code))].sort();
    for (const code of codes) {
      const tr = body.insertRow();
      for (const text of [code, ...data.map(rows => describe(rows.filter(r => r.code === code)))]) tr.insertCell().textContent = text;
    }
    if (!codes.length) {
      Object.assign(body.insertRow().insertCell(), { colSpan: 5, textContent: "Ca này chưa có số liệu." });
      return;
    }
    const tr = body.insertRow();
    tr.style.fontWeight = "700";
    for (const text of ["Tổng cộng", ...data.map(describe)]) tr.insertCell().textContent = text;
  }

  date.onchange = shift.onchange = render;
  return value => { entries = value; render(); };
}
