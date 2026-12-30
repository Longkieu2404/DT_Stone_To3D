import { notify, ask } from "../../core/popup.js";
import { watch, save, currentUser } from "../../core/db.js";
import { showHistory } from "../history/cell-history.js";
import { snapshot, undoCell } from "../../core/undo.js";
import { log } from "../../core/history.js";
import { compare, shortageOf, requestPaper, takeToPrint, listText, rankStacks, available, sheetsOf } from "../../core/printing.js";
import { ROWS, COLUMNS, PATH, STATUSES, FEW_SHORT } from "./shelves.config.js";

const statusOptions = Object.entries(STATUSES).map(([value, label]) => `<option value="${value}">${label}</option>`).join("");
const statusOf = d => d?.status === "full" ? "waiting" : d?.status || "empty";
const describe = d => [
  STATUSES[statusOf(d)],
  Object.values(d?.stones || {}).map(x => `${x.code} ${x.type} SL ${x.qty || "?"} (${x.height || "?"}×${x.width || "?"})`).join(", "),
  d?.note ? `Ghi chú: ${d.note}` : ""
].filter(Boolean).join(" | ");

const TAKE_ALL = "Lấy tất cả đá đi in";

function mount(root) {
  root.innerHTML = `
    <div class="toolbar">
      <input autocomplete="off" id="q" type="search" placeholder="Tìm mã đá hoặc ghi chú" aria-label="Tìm kiếm">
      <select id="filter" aria-label="Lọc trạng thái">
        <option value="">Tất cả trạng thái</option>${statusOptions}<option value="flag">Cần cập nhật</option>
      </select>
      <div id="summary" aria-live="polite"></div>
    </div>
    <ol class="picks"></ol>
    <div class="rack-wrap"><div class="rack"></div></div>
    <dialog><form autocomplete="off">
      <h2></h2>
      <p class="flags" role="status"></p>
      <fieldset class="report">
        <legend>Vừa lấy hoặc thêm đá? Báo để người khác cập nhật</legend>
        <select name="report" aria-label="Nội dung thay đổi"></select>
        <button type="button" class="send-report">Báo thay đổi</button>
      </fieldset>
      <label>Trạng thái <select name="status">${statusOptions}</select></label>
      <div class="stones"></div>
      <p><button type="button" class="add">Thêm mã đá</button></p>
      <label>Ghi chú bàn giao <textarea autocomplete="off" name="note" maxlength="300" rows="3"></textarea></label>
      <p class="meta"></p>
      <p><button type="button" class="view-history">Xem lịch sử khoang này</button> <button type="button" class="undo">Hoàn tác thay đổi gần nhất</button></p>
      <div class="actions"><button type="button" class="cancel">Đóng</button><button class="primary">Lưu khoang</button></div>
    </form></dialog>`;

  const find = s => root.querySelector(s);
  const rack = find(".rack"), dialog = find("dialog"), form = find("form");
  const cells = {};
  let data = {}, selected, openedAt, papers = {}, requests = {};

  for (let r = 1; r <= ROWS; r++) {
    const row = document.createElement("div");
    row.className = "row";
    row.innerHTML = `<b>Dãy ${r}</b>`;
    for (let c = 1; c <= COLUMNS; c++) {
      const id = `D${r}-K${c}`;
      cells[id] = document.createElement("button");
      cells[id].onclick = () => open(id, r, c);
      row.append(cells[id]);
    }
    rack.append(row);
  }

  const stonesOf = d => Object.values(d?.stones || {});

  function addType(block, item = {}) {
    const list = block.querySelector(".types");
    const line = document.createElement("div");
    line.className = "type-row";
    line.innerHTML = `
      <label>Loại <select data-key="type"><option>T</option><option>S</option></select></label>
      <label>Số lượng <input autocomplete="off" data-key="qty" type="number" required min="1" step="1"></label>
      <button type="button" aria-label="Xóa loại">×</button>`;
    const used = [...list.querySelectorAll("select")].map(el => el.value);
    line.querySelector("select").value = item.type || (used.includes("T") ? "S" : "T");
    line.querySelector("input").value = item.qty ?? "";
    line.querySelector("button").onclick = () => {
      line.remove();
      if (!list.children.length) block.remove();
      else block.querySelector(".add-type").hidden = false;
    };
    list.append(line);
    block.querySelector(".add-type").hidden = list.children.length >= 2;
  }

  function addStone(items = [{}]) {
    const block = document.createElement("fieldset");
    block.className = "stone";
    block.innerHTML = `
      <div class="stone-head">
        <label>Mã đá <input autocomplete="off" data-key="code" required pattern=".*\\S.*" maxlength="40"></label>
        <label>Dài (cm) <input autocomplete="off" data-key="height" type="number" required min="0.01" step="any"></label>
        <label>Ngang (cm) <input autocomplete="off" data-key="width" type="number" required min="0.01" step="any"></label>
      </div>
      <div class="types"></div>
      <div class="stone-actions">
        <button type="button" class="add-type">Thêm loại</button>
        <button type="button" class="remove">Xóa mã đá</button>
      </div>`;
    block.querySelectorAll(".stone-head [data-key]").forEach(el => el.value = items[0][el.dataset.key] ?? "");
    block.querySelector(".add-type").onclick = () => addType(block);
    block.querySelector(".remove").onclick = () => block.remove();
    items.forEach(item => addType(block, item));
    find(".stones").append(block);
  }

  function render() {
    const q = find("#q").value.trim().toLowerCase(), filter = find("#filter").value;
    const counts = Object.fromEntries(Object.keys(STATUSES).map(key => [key, 0]));
    let flagged = 0;
    for (const [id, el] of Object.entries(cells)) {
      const d = data[id] || {};
      const stones = stonesOf(d);
      const status = statusOf(d);
      counts[status]++;
      const flags = Object.values(d.flags || {});
      if (flags.length) flagged++;
      const text = `${stones.map(x => x.code).join(" ")} ${d.note || ""}`.toLowerCase();
      const match = (!filter || (filter === "flag" ? flags.length > 0 : filter === status)) && (!q || text.includes(q));
      el.className = `cell ${status}${flags.length ? " flagged" : ""}${match ? "" : " dim"}`;
      const code = Object.assign(document.createElement("span"), { textContent: flags.length ? `⚠ ${id}` : id });
      const title = Object.assign(document.createElement("strong"), { textContent: stones.length ? stones.map(x => `${x.code} (${x.type})`).join(", ") : STATUSES[status] });
      const info = Object.assign(document.createElement("span"), { textContent: stones.length ? STATUSES[status] : d.note || "" });
      el.replaceChildren(code, title, info);
      const sheets = stones.reduce((n, x) => n + (Number(x.qty) || 0), 0);
      if (sheets) el.append(Object.assign(document.createElement("b"), { className: "count", textContent: sheets, title: `${sheets} tấm` }));
      el.title = stones.map(x => `${x.code} ${x.type}: ${x.height || "?"} × ${x.width || "?"} cm, SL ${x.qty || "?"}`).join("\n");
    }
    for (const row of rack.children) row.hidden = (q !== "" || filter === "flag") && !row.querySelector(".cell:not(.dim)");
    renderPicks(q);
    const found = rack.querySelectorAll(".cell:not(.dim)").length;
    if (q) {
      find("#summary").textContent = found ? `Tìm thấy ở ${found} khoang` : "Không tìm thấy. Thử mã khác hoặc bỏ bộ lọc.";
    } else {
      find("#summary").replaceChildren(...Object.entries(STATUSES).map(([key, label]) =>
        Object.assign(document.createElement("span"), { className: `chip ${key}`, textContent: `${label}: ${counts[key]}` })));
      const alertChip = Object.assign(document.createElement("button"), { className: "chip alert", textContent: `⚠ Cần cập nhật: ${flagged}` });
      alertChip.onclick = () => {
        find("#filter").value = filter === "flag" ? "" : "flag";
        render();
      };
      find("#summary").append(alertChip);
    }
  }

  async function takeStack(s, whole) {
    const match = whole ? () => true : x => x.code === s.code && x.height === s.height && x.width === s.width;
    const missing = shortageOf(whole ? [...s.rows, ...s.others] : s.rows);
    const title = whole ? `Cẩu cả chồng ở ${s.cell}?` : `Cẩu mã ${s.code} ở ${s.cell}?`;
    const paper = missing.length ? `Thiếu giấy:\n${missing.map(x => `${x.code} ${x.type}: ${x.qty} tờ`).join("\n")}` : "Đủ giấy.";
    if (!(await ask(`${title}\n${paper}`))) return;
    try {
      const result = await takeToPrint(s.cell, s.record, match, available(papers, requests));
      if (!result) return notify("Khoang vừa được người khác thay đổi. Hãy chọn lại.");
      notify("Đã gửi yêu cầu xuất giấy.");
    } catch { notify("Chưa lưu được. Kiểm tra mạng và quyền truy cập rồi thử lại."); }
  }

  function renderPicks(q) {
    const stacks = q ? rankStacks(data, available(papers, requests), q) : [];
    [...rack.children].forEach((row, i) => {
      const best = stacks.findIndex(s => s.cell.startsWith(`D${i + 1}-`));
      row.style.order = q ? (best < 0 ? stacks.length : best) : "";
    });
    find(".picks").replaceChildren(...stacks.map(s => {
      const item = document.createElement("li");
      const total = s.short + s.otherShort;
      item.className = !total ? "enough" : total <= FEW_SHORT ? "few" : "many";
      const lack = rows => rows.filter(x => x.short).map(x => `${x.code} ${x.type}: ${x.short}`).join(", ");
      const text = Object.assign(document.createElement("span"), {
        textContent: [
          `${s.record.flags ? "⚠ " : ""}${s.cell}`,
          `${s.code} (${s.height}×${s.width})`,
          s.short ? `Thiếu ${lack(s.rows)}` : "Đủ giấy",
          s.otherShort ? `Mẫu khác cùng chồng thiếu ${lack(s.others)}` : s.others.length ? "Có mẫu khác cùng chồng" : "",
          total ? `Tổng thiếu ${total} tờ` : ""
        ].filter(Boolean).join(" · ")
      });
      const addButton = (label, whole, className) => {
        const button = Object.assign(document.createElement("button"), { textContent: label, className });
        button.onclick = () => takeStack(s, whole);
        item.append(button);
      };
      item.append(text);
      addButton(s.others.length ? `Cẩu mã ${s.code}` : "Cẩu đi in", false, "primary");
      if (s.others.length) addButton("Cẩu cả chồng", true, "");
      return item;
    }));
  }

  function open(id, r, c) {
    selected = id;
    const d = data[id] || {};
    find(".stones").replaceChildren();
    const groups = new Map();
    for (const x of stonesOf(d)) {
      const key = JSON.stringify([x.code, x.height, x.width]);
      groups.set(key, [...(groups.get(key) || []), x]);
    }
    groups.forEach(addStone);
    form.elements.note.value = d.note || "";
    form.elements.status.value = statusOf(d);
    find("h2").textContent = `Dãy ${r}, khoang ${c}`;
    find(".meta").textContent = d.at ? `Cập nhật: ${new Date(d.at).toLocaleString("vi-VN")} bởi ${d.by}` : "Chưa có cập nhật";
    openedAt = d.at;
    const flags = Object.values(d.flags || {});
    find(".flags").textContent = flags.map(x => `⚠ ${x.reason} (${x.by}, ${new Date(x.at).toLocaleString("vi-VN")})`).join("\n");
    find(".actions .primary").textContent = flags.length ? "Đã cập nhật" : "Lưu khoang";
    const taken = new Set(stonesOf(d).map(x => `Lấy ${x.code} (${x.type}) đi in`));
    form.elements.report.replaceChildren(...[...taken, ...(taken.size ? [TAKE_ALL] : []), "Thêm tấm đá mới", "Thay đổi khác"].map(text => new Option(text)));
    find(".report").hidden = statusOf(d) === "empty";
    find(".undo").hidden = !d.undo;
    dialog.showModal();
  }

  form.onsubmit = async e => {
    e.preventDefault();
    const read = el => Object.fromEntries([...el.querySelectorAll("[data-key]")].map(x => [x.dataset.key, x.value.trim()]));
    const stones = [...form.querySelectorAll(".stone")].flatMap(block => {
      const head = read(block.querySelector(".stone-head"));
      return [...block.querySelectorAll(".type-row")].map(line => ({ ...head, ...read(line) }));
    });
    if (new Set(stones.map(x => JSON.stringify([x.code, x.height, x.width, x.type]))).size < stones.length) {
      return notify("Một mã đá đang bị trùng loại. Mỗi loại T, S chỉ nhập một dòng.");
    }
    const note = form.elements.note.value.trim();
    const status = form.elements.status.value;
    const needsStones = status === "waiting" || status === "done";
    if (needsStones && !stones.length) return notify("Hãy thêm ít nhất một mã đá cho trạng thái này.");
    if (!needsStones && stones.length && !(await ask(`Chuyển sang "${STATUSES[status]}" sẽ xóa danh sách mã đá trong khoang. Tiếp tục?`))) return;
    try {
      const before = data[selected];
      if (before?.at !== openedAt) return notify("Khoang vừa được người khác thay đổi. Hãy đóng và mở lại.");
      const next = { status, stones: needsStones ? stones : [], note, by: currentUser(), at: Date.now(), undo: { prev: snapshot(before), action: "Cập nhật khoang" } };
      const action = before?.flags ? "Cập nhật khoang (xử lý báo thay đổi)" : "Cập nhật khoang";
      const saving = Promise.all([
        save(PATH, selected, next),
        log(selected, action, `Trước: ${describe(before)} → Sau: ${describe(next)}`)
      ]);
      dialog.close();
      await saving;
    } catch { notify("Chưa lưu được. Kiểm tra mạng và quyền truy cập rồi thử lại."); }
  };

  find(".add").onclick = () => {
    addStone();
    form.elements.status.value = "waiting";
  };
  find(".stones").onclick = e => {
    const select = form.elements.status;
    if (e.target.classList.contains("add-type")) select.value = "waiting";
    else if (!form.querySelector(".stone") && ["waiting", "done"].includes(select.value)) select.value = "empty";
  };
  find(".send-report").onclick = async () => {
    const d = data[selected] || {};
    const reason = form.elements.report.value;
    const by = currentUser(), at = Date.now();
    if (reason === TAKE_ALL) return takeAll();
    dialog.close();
    const cell = selected;
    try {
      const request = await requestPaper(cell, sheetsOf(Object.values(d.stones || {}).filter(x => reason === `Lấy ${x.code} (${x.type}) đi in`)));
      const undo = { prev: snapshot(d), action: "Báo thay đổi", request: request || null };
      await Promise.all([
        save(PATH, cell, { ...d, status: statusOf(d), flags: [...Object.values(d.flags || {}), { reason, by, at }], by, at, undo }),
        log(cell, "Báo thay đổi", reason)
      ]);
    } catch { notify("Chưa lưu được. Kiểm tra mạng và quyền truy cập rồi thử lại."); }
  };

  async function takeAll() {
    if (!(await ask("Đã lấy hết đá trong khoang đi in? Khoang sẽ chuyển về Trống."))) return;
    const before = data[selected];
    if (before?.at !== openedAt) return notify("Khoang vừa được người khác thay đổi. Hãy đóng và mở lại.");
    dialog.close();
    try {
      const missing = await takeToPrint(selected, before, () => true, available(papers, requests));
      if (!missing) return notify("Khoang vừa được người khác thay đổi. Hãy mở lại.");
      notify(missing.length ? `Đã báo xuất giấy. Còn thiếu: ${listText(missing)}` : "Đã báo nhân viên in giấy xuất giấy.");
    } catch { notify("Chưa lưu được. Kiểm tra mạng và quyền truy cập rồi thử lại."); }
  }

  find(".view-history").onclick = () => showHistory(selected, find("h2").textContent);
  find(".undo").onclick = async () => {
    const cell = selected, record = data[cell];
    if (record?.at !== openedAt || !record.undo) return notify("Khoang vừa được người khác thay đổi. Hãy đóng và mở lại.");
    if (!(await ask(`Hoàn tác "${record.undo.action}" của ${record.by}? Khoang sẽ trở về: ${describe(record.undo.prev)}`))) return;
    dialog.close();
    try {
      if (!(await undoCell(cell, record))) notify("Khoang vừa được người khác thay đổi, chưa hoàn tác.");
    } catch { notify("Chưa hoàn tác được trọn vẹn. Kiểm tra lại khoang, kho giấy và giấy cần in."); }
  };

  find(".cancel").onclick = () => dialog.close();
  find("#q").oninput = find("#filter").onchange = render;
  render();
  const stopPapers = watch("papers", value => { papers = value; render(); });
  const stopShelves = watch(PATH, value => { data = value; render(); }, () => notify("Không đọc được dữ liệu. Kiểm tra Database Rules."));
  const stopRequests = watch("paperRequests", value => { requests = value; render(); });
  return () => { stopPapers(); stopShelves(); stopRequests(); };
}

export default { id: "ke-hang", title: "Kệ hàng", mount };
