import { watch, change, currentUser } from "../../core/db.js";
import { log } from "../../core/history.js";
import { QUEUE, RACKS } from "../../core/printing.js";
import { notify, ask } from "../../core/popup.js";

function namer(slabs) {
  const short = x => `${x.code} ${x.type}`, sizes = {};
  for (const [, x] of slabs) (sizes[short(x)] ||= new Set()).add(`${x.height}×${x.width}`);
  return x => sizes[short(x)].size > 1 ? `${short(x)} (${x.height}×${x.width})` : short(x);
}
const add = (parent, tag, text = "") => parent.appendChild(Object.assign(document.createElement(tag), { textContent: text }));

function mount(root) {
  root.innerHTML = `
    <h2>Đá chờ lên kệ in</h2>
    <ul class="waiting"></ul>
    <div class="print-racks"></div>`;
  const waiting = root.querySelector(".waiting"), racks = root.querySelector(".print-racks");
  let queue = {};

  const update = (key, patch) => change(QUEUE, key, old => !old ? null : { ...old, ...patch, by: currentUser(), at: Date.now() });
  const run = action => action().catch(() => notify("Chưa lưu được. Kiểm tra mạng và Database Rules."));
  const button = (parent, text, onClick, label) => {
    const el = add(parent, "button", text);
    el.onclick = onClick;
    if (label) el.setAttribute("aria-label", label);
    return el;
  };

  function render() {
    const all = Object.entries(queue), nameOf = namer(all);
    const groups = new Map();
    for (const [key, x] of all.filter(([, x]) => !x.rack).sort(([a], [b]) => a.localeCompare(b))) {
      const id = `${x.from}|${key.split("-")[0]}`;
      groups.set(id, [...(groups.get(id) || []), [key, x]]);
    }
    waiting.replaceChildren();
    for (const slabs of groups.values()) {
      const li = add(waiting, "li"), counts = {};
      for (const [, x] of slabs) counts[nameOf(x)] = (counts[nameOf(x)] || 0) + 1;
      add(li, "span", `Chồng ${slabs.length} tấm (${Object.entries(counts).map(([name, n]) => `${name}: ${n}`).join(", ")})`);
      for (const rack of RACKS) {
        button(li, `Đưa lên kệ ${rack}`, () => run(() => {
          const start = Date.now();
          return Promise.all(slabs.map(([key], i) => update(key, { rack, pos: start + i, confirmed: false })));
        }));
      }
    }
    if (!groups.size) add(waiting, "li", "Không có đá nào đang chờ.");

    racks.replaceChildren();
    for (const rack of RACKS) {
      const onRack = all.filter(([, x]) => x.rack === rack);
      const slabs = onRack.filter(([, x]) => x.confirmed).sort(([, a], [, b]) => a.pos - b.pos);
      const choices = new Map();
      for (const [key, x] of onRack.filter(([, x]) => !x.confirmed).sort(([a], [b]) => a.localeCompare(b))) {
        const name = nameOf(x);
        choices.set(name, [...(choices.get(name) || []), key]);
      }
      const section = add(racks, "section");
      add(section, "h2", `Kệ in ${rack} (${onRack.length} tấm)`);
      const list = add(section, "ol");
      slabs.forEach(([key, x], i) => {
        const li = add(list, "li");
        add(li, "span", `${i + 1}. ${nameOf(x)}`);
        const swap = other => run(() => Promise.all([update(key, { pos: slabs[other][1].pos }), update(slabs[other][0], { pos: x.pos })]));
        button(li, "↑", () => swap(i - 1), "Đưa lên").disabled = i === 0;
        button(li, "↓", () => swap(i + 1), "Đưa xuống").disabled = i === slabs.length - 1;
        button(li, "Bỏ chọn", () => run(() => update(key, { confirmed: false })), "Bỏ chọn");
        button(li, "In xong", async () => {
          if (!(await ask(`Đã in xong tấm ${nameOf(x)}?`))) return;
          run(async () => {
            await change(QUEUE, key, () => null);
            await log(x.from, "In xong trên kệ in", `${nameOf(x)}, kệ in ${rack}`);
          });
        });
      });
      if (choices.size) {
        const select = add(section, "select");
        select.setAttribute("aria-label", `Chọn tấm thứ ${slabs.length + 1} của kệ in ${rack}`);
        select.add(new Option(`Chọn tấm thứ ${slabs.length + 1}…`, ""));
        for (const [name, keys] of choices) select.add(new Option(`${name} (còn ${keys.length})`, name));
        select.onchange = () => {
          const keys = choices.get(select.value);
          if (!keys) return;
          select.disabled = true;
          run(() => update(keys[0], { confirmed: true, pos: Date.now() }));
        };
      }
      if (!onRack.length) add(section, "p", "Kệ đang trống.");
    }
  }

  render();
  return watch(QUEUE, value => { queue = value; render(); }, () => notify("Không đọc được kệ in. Hãy dán lại database.rules.json vào Firebase rồi Publish."));
}

export default { id: "ke-in", title: "Kệ in", mount };
