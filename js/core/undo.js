import { change, currentUser } from "./db.js";
import { log } from "./history.js";

export const snapshot = record => {
  const { undo, ...rest } = record || { status: "empty" };
  return rest;
};

export async function undoCell(cell, record) {
  const { prev, papers = {}, request } = record.undo;
  const by = currentUser(), at = Date.now();
  const done = await change("shelves", cell, old => !old ? null : old.at !== record.at ? undefined : { ...prev, by, at });
  if (!done) return false;
  for (const [key, qty] of Object.entries(papers)) {
    await change("papers", key, old => !old ? null : { ...old, qty: old.qty + qty, by, at });
  }
  for (const key of Object.values(record.undo.slabs || {})) {
    await change("printQueue", key, () => null);
  }
  if (request) {
    let issued = {};
    await change("paperRequests", request, old => {
      issued = old?.issued || {};
      return null;
    });
    for (const [key, qty] of Object.entries(issued)) {
      await change("papers", key, old => !old ? null : { ...old, qty: old.qty + qty, by, at });
    }
  }
  await log(cell, "Hoàn tác", `Khôi phục lại trước thao tác: ${record.undo.action}`);
  return true;
}
