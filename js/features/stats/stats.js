import { watch } from "../../core/db.js";
import { HISTORY } from "../../core/history.js";
import { mountShift } from "./shift.js";
import { records } from "./parse.js";

const KINDS = { printed: ["Đá đã in xong", "tấm"], craned: ["Đá cẩu đi in", "tấm"], added: ["Giấy in (nhập kho)", "tờ"], issued: ["Giấy đã xuất", "tờ"] };
const PERIODS = { day: ["Theo ngày", 14], week: ["Theo tuần", 12], month: ["Theo tháng", 12] };
const options = map => Object.entries(map).map(([value, [label]]) => `<option value="${value}">${label}</option>`).join("");
const add = (parent, tag, className, text = "") => parent.appendChild(Object.assign(document.createElement(tag), { className, textContent: text }));
const short = d => `${d.getDate()}/${d.getMonth() + 1}`;

function startOf(time, period) {
  const d = new Date(time);
  d.setHours(0, 0, 0, 0);
  if (period === "week") d.setDate(d.getDate() - (d.getDay() + 6) % 7);
  if (period === "month") d.setDate(1);
  return d;
}

function buckets(period) {
  const [, count] = PERIODS[period];
  return Array.from({ length: count }, (_, i) => {
    const d = startOf(Date.now(), period), back = count - 1 - i;
    if (period === "month") d.setMonth(d.getMonth() - back);
    else d.setDate(d.getDate() - back * (period === "week" ? 7 : 1));
    const label = period === "month" ? `T${d.getMonth() + 1}/${d.getFullYear() % 100}` : short(d);
    return { key: d.getTime(), label, total: 0 };
  });
}

function mount(root) {
  root.innerHTML = `
    <section class="shift"></section>
    <h2>Biểu đồ</h2>
    <div class="toolbar">
      <select name="kind" aria-label="Loại thống kê">${options(KINDS)}</select>
      <select name="period" aria-label="Kỳ thống kê">${options(PERIODS)}</select>
      <select name="code" aria-label="Mẫu đá"></select>
    </div>
    <p class="stat-total" aria-live="polite"></p>
    <h2>Diễn biến theo thời gian</h2>
    <div class="chart-wrap"><div class="columns"></div></div>
    <h2 class="by-title"></h2>
    <div class="bars"></div>`;
  const find = s => root.querySelector(s);
  const [kind, period, code] = ["kind", "period", "code"].map(n => find(`[name=${n}]`));
  const updateShift = mountShift(find(".shift"));
  let entries = [], picked = null;

  function render() {
    const unit = KINDS[kind.value][1], all = records(entries, kind.value);
    const codes = [...new Set(all.map(r => r.code))].sort(), chosen = codes.includes(code.value) ? code.value : "";
    code.replaceChildren(new Option("Tổng tất cả mẫu", ""), ...codes.map(c => new Option(`Mẫu ${c}`, c)));
    code.value = chosen;

    const columns = buckets(period.value), byKey = new Map(columns.map(c => [c.key, c]));
    const inRange = all.filter(r => (!chosen || r.code === chosen) && byKey.has(startOf(r.at, period.value).getTime()));
    for (const r of inRange) byKey.get(startOf(r.at, period.value).getTime()).total += r.qty;
    if (!byKey.has(picked)) picked = null;

    const max = Math.max(1, ...columns.map(c => c.total));
    find(".columns").replaceChildren();
    for (const c of columns) {
      const column = add(find(".columns"), "div", `column${picked === c.key ? " picked" : ""}`);
      column.tabIndex = 0;
      column.setAttribute("role", "button");
      column.setAttribute("aria-label", `${c.label}: ${c.total} ${unit}`);
      add(column, "span", "value", c.total || "");
      add(add(column, "div", "track"), "i", "").style.height = `${c.total / max * 100}%`;
      add(column, "span", "label", c.label);
      column.onclick = () => { picked = picked === c.key ? null : c.key; render(); };
      column.onkeydown = e => { if (e.key === "Enter") column.onclick(); };
    }

    const shown = picked === null ? inRange : inRange.filter(r => startOf(r.at, period.value).getTime() === picked);
    const when = picked === null ? `${columns.length} ${{ day: "ngày", week: "tuần", month: "tháng" }[period.value]} gần nhất`
      : `${{ day: "ngày", week: "tuần từ", month: "tháng" }[period.value]} ${byKey.get(picked).label}`;
    find(".stat-total").textContent = `Tổng ${when}: ${shown.reduce((n, r) => n + r.qty, 0)} ${unit}`;
    find(".by-title").textContent = `Theo từng mẫu (${when})`;

    const models = new Map();
    for (const r of shown) models.set(`${r.code} ${r.type}`, (models.get(`${r.code} ${r.type}`) || 0) + r.qty);
    const rows = [...models].sort((a, b) => b[1] - a[1]), top = rows[0]?.[1] || 1;
    find(".bars").replaceChildren();
    for (const [name, qty] of rows) {
      const row = add(find(".bars"), "div", "bar");
      add(row, "span", "", name);
      add(add(row, "div", "track"), "i", "").style.width = `${qty / top * 100}%`;
      add(row, "b", "", `${qty} ${unit}`);
    }
    if (!rows.length) add(find(".bars"), "p", "", "Chưa có số liệu trong khoảng này.");
    const wrap = find(".chart-wrap");
    wrap.scrollLeft = wrap.scrollWidth;
  }

  kind.onchange = period.onchange = () => { picked = null; render(); };
  code.onchange = render;
  render();
  updateShift(entries);
  return watch(HISTORY, value => { entries = Object.values(value); updateShift(entries); render(); },
    () => { find(".stat-total").textContent = "Không đọc được số liệu. Kiểm tra mạng và Database Rules."; }, 10000);
}

export default { id: "thong-ke", title: "Thống kê", mount };
