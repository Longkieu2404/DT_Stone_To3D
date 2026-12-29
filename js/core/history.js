import { save, currentUser } from "./db.js";

export const HISTORY = "history";

export function log(place, action, detail = "") {
  const at = Date.now();
  const key = `${at}-${Math.random().toString(36).slice(2, 8)}`;
  return save(HISTORY, key, { place, action, detail, by: currentUser(), at });
}
