import { save, change, once, currentUser } from "./db.js";
import { notify } from "./popup.js";
import { snapshot } from "./undo.js";
import { log } from "./history.js";

export const REQUESTS = "paperRequests";
export const idOf = x => [String(x.code).trim().toUpperCase(), x.type, Number(x.height), Number(x.width)].join("|");

export function compare(stones, papers) {
  const stock = {};
  for (const p of Object.values(papers)) stock[idOf(p)] = p.qty;
  return stones.map(x => {
    const need = Number(x.qty) || 0, have = stock[idOf(x)] || 0;
    return { ...x, need, have, short: Math.max(0, need - have) };
  });
}

export function available(papers, requests) {
  const reserved = {};
  for (const r of Object.values(requests)) {
    if (!r.done) for (const x of Object.values(r.items || {})) reserved[idOf(x)] = (reserved[idOf(x)] || 0) + x.qty;
  }
  return Object.fromEntries(Object.entries(papers).map(([key, p]) => {
    const used = Math.min(p.qty, reserved[idOf(p)] || 0);
    if (used) reserved[idOf(p)] -= used;
    return [key, { ...p, qty: p.qty - used }];
  }));
}

export const sheetsOf = stones => stones.filter(x => Number(x.qty) > 0).map(({ code, type, height, width, qty }) => ({ code, type, height, width, qty: Number(qty) }));

export const listText = items => items.map(x => `${x.code} ${x.type} (${x.height}×${x.width}): ${x.qty} tờ`).join(", ");

export async function requestPaper(cell, items) {
  if (!items.length) return;
  const at = Date.now();
  const key = `${at}-${Math.random().toString(36).slice(2, 8)}`;
  await save(REQUESTS, key, { cell, items, by: currentUser(), at });
  return key;
}

export const shortageOf = rows => rows.filter(x => x.short).map(({ code, type, height, width, short }) => ({ code, type, height, width, qty: short }));

export async function takeToPrint(cell, record, match, papers) {
  const stones = Object.values(record.stones || {});
  const taken = stones.filter(match), left = stones.filter(x => !match(x));
  const by = currentUser(), at = Date.now();
  const next = left.length ? { ...record, stones: left, by, at } : { status: "empty", note: record.note || "", by, at };
  next.undo = { prev: snapshot(record), action: "Cẩu đá đi in" };
  const done = await change("shelves", cell, old => !old ? null : old.at !== record.at ? undefined : next);
  if (!done) return null;
  const missing = shortageOf(compare(taken, papers)), items = sheetsOf(taken);
  let request;
  try {
    request = await requestPaper(cell, items);
  } catch {
    notify(`Đá đã cẩu nhưng CHƯA gửi được yêu cầu xuất giấy (kiểm tra Database Rules). Hãy báo trực tiếp: ${listText(items)}`);
  }
  let slabs = [];
  try {
    slabs = await queueSlabs(cell, taken);
  } catch {
    notify("Đá đã cẩu nhưng chưa đưa được vào Kệ in (kiểm tra Database Rules).");
  }
  await change("shelves", cell, old => !old ? null : old.at !== at ? undefined : { ...old, undo: { ...old.undo, request: request || null, slabs } });
  await log(cell, "Cẩu đá đi in", `${taken.map(x => `${x.code} ${x.type} SL ${x.qty}`).join(", ")}${missing.length ? ` | Thiếu giấy: ${listText(missing)}` : " | Đủ giấy"}`);
  return missing;
}

const totalShort = rows => rows.reduce((n, x) => n + x.short, 0);

export function rankStacks(shelves, papers, q) {
  const stacks = [];
  for (const [cell, record] of Object.entries(shelves)) {
    if (!["waiting", "full"].includes(record.status)) continue;
    const groups = {};
    for (const x of Object.values(record.stones || {})) {
      if (String(x.code).toLowerCase().includes(q)) (groups[JSON.stringify([x.code, x.height, x.width])] ||= []).push(x);
    }
    for (const stones of Object.values(groups)) {
      const rows = compare(stones, papers);
      const { code, height, width } = stones[0];
      const others = compare(Object.values(record.stones).filter(x => !stones.includes(x)), papers);
      stacks.push({ cell, record, code, height, width, rows, short: totalShort(rows), others, otherShort: totalShort(others) });
    }
  }
  return stacks.sort((a, b) => !!a.record.flags - !!b.record.flags || !!a.others.length - !!b.others.length || a.short - b.short || a.otherShort - b.otherShort || a.record.at - b.record.at);
}

export const QUEUE = "printQueue";
export const RACKS = [1, 2];

export async function queueSlabs(cell, stones) {
  const at = Date.now(), by = currentUser();
  const current = Object.values(await once(QUEUE));
  const rack = RACKS.find(r => !current.some(x => x.rack === r)) || 0;
  const slabs = sheetsOf(stones).flatMap(({ qty, ...stone }) => Array.from({ length: qty }, () => stone));
  const keys = slabs.map((_, i) => `${at}-${String(i).padStart(3, "0")}-${Math.random().toString(36).slice(2, 6)}`);
  await Promise.all(slabs.map((stone, i) => save(QUEUE, keys[i], { ...stone, from: cell, rack, pos: rack ? at + i : 0, by, at })));
  return keys;
}
