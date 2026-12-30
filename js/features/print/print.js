import { watch, change, currentUser } from "../../core/db.js";
import { log } from "../../core/history.js";
import { QUEUE } from "../../core/printing.js";
import { notify, ask } from "../../core/popup.js";

const RACKS = [1, 2];
const nameOf = x => `${x.code} ${x.type} (${x.height}×${x.width})`;
const add = (parent, tag, text = "") => parent.appendChild(Object.assign(document.createElement(tag), { textContent: text }));

function mount(root) {
  root.innerHTML = `
    <h2>Đá chờ xếp lên kệ in</h2>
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
    const all = Object.entries(queue);
    const groups = new Map();
    for (const [key, x] of all.filter(([, x]) => !x.rack).sort(([a], [b]) => a.localeCompare(b))) {
      const id = `${nameOf(x)} · từ ${x.from}`;
      groups.set(id, [...(groups.get(id) || []), key]);
    }
    waiting.replaceChildren();
    for (const [id, keys] of groups) {
      const li = add(waiting, "li");
      add(li, "span", `${id} · còn ${keys.length} tấm`);
      for (const rack of RACKS) button(li, `Xếp kệ ${rack}`, () => run(() => update(keys[0], { rack, pos: Date.now() })));
    }
    if (!groups.size) add(waiting, "li", "Không có đá nào đang chờ xếp.");

    racks.replaceChildren();
    for (const rack of RACKS) {
      const slabs = all.filter(([, x]) => x.rack === rack).sort(([, a], [, b]) => a.pos - b.pos);
      const section = add(racks, "section");
      add(section, "h2", `Kệ in ${rack} (${slabs.length} tấm)`);
      const list = add(section, "ol");
      slabs.forEach(([key, x], i) => {
        const li = add(list, "li");
        add(li, "span", `${i + 1}. ${nameOf(x)} · từ ${x.from}`);
        const swap = other => run(() => Promise.all([update(key, { pos: slabs[other][1].pos }), update(slabs[other][0], { pos: x.pos })]));
        button(li, "↑", () => swap(i - 1), "Đưa lên").disabled = i === 0;
        button(li, "↓", () => swap(i + 1), "Đưa xuống").disabled = i === slabs.length - 1;
        button(li, "Trả lại", () => run(() => update(key, { rack: 0, pos: 0 })));
        button(li, "In xong", async () => {
          if (!(await ask(`Đã in xong tấm ${nameOf(x)}?`))) return;
          run(async () => {
            await change(QUEUE, key, () => null);
            await log(x.from, "In xong trên kệ in", `${nameOf(x)}, kệ in ${rack}`);
          });
        });
      });
      if (!slabs.length) add(section, "p", "Kệ đang trống.");
    }
  }

  render();
  return watch(QUEUE, value => { queue = value; render(); }, () => notify("Không đọc được kệ in. Hãy dán lại database.rules.json vào Firebase rồi Publish."));
}

export default { id: "ke-in", title: "Kệ in", mount };
