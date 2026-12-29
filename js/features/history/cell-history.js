import { watch } from "../../core/db.js";
import { HISTORY } from "../../core/history.js";

function parse(text) {
  const [status, ...parts] = text.split(" | ");
  const stones = new Map();
  let note = "";
  for (const part of parts) {
    if (part.startsWith("Ghi chú: ")) { note = part.slice(9); continue; }
    for (const item of part.split(", ")) {
      const found = item.match(/^(.*) ([TS]) SL (\S+) \((.*)\)$/);
      if (found) stones.set(`${found[1]} ${found[2]} (${found[4]})`, found[3]);
    }
  }
  return { status, stones, note };
}

function changes(detail) {
  const [first, second] = detail.split(" → Sau: ");
  if (second === undefined) return detail.split(" | ");
  const a = parse(first.replace("Trước: ", "")), b = parse(second);
  const lines = a.status === b.status ? [] : [`Trạng thái: ${a.status} → ${b.status}`];
  for (const key of new Set([...a.stones.keys(), ...b.stones.keys()])) {
    const from = a.stones.get(key), to = b.stones.get(key);
    if (from === undefined) lines.push(`Thêm ${key}: ${to} tấm`);
    else if (to === undefined) lines.push(`Bỏ ${key}: ${from} tấm`);
    else if (from !== to) lines.push(`${key}: ${from} → ${to} tấm`);
  }
  if (a.note !== b.note) lines.push(b.note ? `Ghi chú: ${b.note}` : "Đã xóa ghi chú");
  return lines.length ? lines : ["Lưu lại, không đổi nội dung"];
}

const add = (parent, tag, text) => parent.appendChild(Object.assign(document.createElement(tag), { textContent: text }));

export function showHistory(cell, title) {
  const dialog = document.createElement("dialog");
  dialog.className = "history";
  add(dialog, "h2", `Lịch sử ${title}`);
  const list = add(dialog, "div", "Đang tải…");
  add(dialog, "button", "Đóng").onclick = () => dialog.close();
  document.body.append(dialog);
  dialog.showModal();

  const stop = watch(HISTORY, value => {
    const entries = Object.values(value).filter(x => x.place === cell).sort((a, b) => b.at - a.at);
    list.textContent = entries.length ? "" : "Khoang này chưa có thay đổi nào được ghi lại.";
    for (const x of entries) {
      const item = add(list, "article", "");
      add(item, "strong", x.action);
      add(item, "small", `${new Date(x.at).toLocaleString("vi-VN")} · ${String(x.by).split("@")[0]}`);
      const ul = add(item, "ul", "");
      for (const line of changes(x.detail || "")) if (line) add(ul, "li", line);
    }
  }, () => { list.textContent = "Không đọc được lịch sử. Kiểm tra mạng và Database Rules."; }, 2000);

  dialog.onclose = () => { stop(); dialog.remove(); };
}
