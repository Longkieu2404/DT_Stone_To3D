import { firebaseConfig } from "../config/firebase-config.js";

const SDK = "https://www.gstatic.com/firebasejs/10.12.2/firebase-";
export const isDemo = !firebaseConfig.apiKey;
let fb, auth, database;

export async function init(onUser, onConnection) {
  if (isDemo) { onUser({ email: "Dùng thử" }); onConnection(null); return; }
  const [app, a, d] = await Promise.all(["app", "auth", "database"].map(n => import(`${SDK}${n}.js`)));
  const instance = app.initializeApp(firebaseConfig);
  fb = { ...a, ...d };
  auth = a.getAuth(instance);
  database = d.getDatabase(instance);
  a.onAuthStateChanged(auth, user => {
    onUser(user);
    if (user) d.onValue(d.ref(database, ".info/connected"), s => onConnection(s.val()));
  });
}

export const login = (email, password) => fb.signInWithEmailAndPassword(auth, email, password);
export const logout = () => fb.signOut(auth);
export const currentUser = () => isDemo ? "Dùng thử" : auth.currentUser.email;

const read = path => { try { return JSON.parse(localStorage.getItem(path)) || {}; } catch { return {}; } };
const listeners = {};
const emit = (path, data) => listeners[path]?.forEach(callback => callback(data));

export function watch(path, callback, onError, limit) {
  if (!isDemo) {
    const ref = fb.ref(database, path);
    const source = limit ? fb.query(ref, fb.orderByKey(), fb.limitToLast(limit)) : ref;
    return fb.onValue(source, s => callback(s.val() || {}), onError);
  }
  (listeners[path] ||= new Set()).add(callback);
  callback(read(path));
  return () => listeners[path].delete(callback);
}

export async function save(path, key, value) {
  if (!isDemo) return fb.set(fb.ref(database, `${path}/${key}`), value);
  const data = { ...read(path), [key]: value };
  localStorage.setItem(path, JSON.stringify(data));
  emit(path, data);
}

export async function change(path, key, updater) {
  if (!isDemo) return (await fb.runTransaction(fb.ref(database, `${path}/${key}`), updater)).committed;
  const data = read(path);
  const next = updater(data[key] ?? null);
  if (next === undefined) return false;
  if (next === null) delete data[key]; else data[key] = next;
  localStorage.setItem(path, JSON.stringify(data));
  emit(path, data);
  return true;
}

export async function once(path) {
  if (isDemo) return read(path);
  return (await fb.get(fb.ref(database, path))).val() || {};
}
