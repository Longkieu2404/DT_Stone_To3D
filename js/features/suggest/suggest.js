import { watch } from "../../core/db.js";
import { compare, shortageOf, listText, takeToPrint } from "../../core/printing.js";
import { notify, ask } from "../../core/popup.js";

function mount(root) {
  root.innerHTML = `
    <p>Chồng đủ giấy xếp trước, sau đó đến chồng thiếu ít nhất. Mỗi tấm đá tính 1 tờ giấy.</p>
    <div class="table-wrap"><table>
      <thead><tr><th>Ưu tiên</th><th>Vị trí</th><th>Mã đá</th><th>Đá / giấy đang có</th><th>Tình trạng giấy</th><th></th></tr></thead>
      <tbody></tbody>
    </table></div>`;
  const body = root.querySelector("tbody");
  let shelves = {}, papers = {};

  async function take(s) {
    const missing = shortageOf(s.rows);
    const text = missing.length ? `Còn thiếu: ${listText(missing)}. Nhân viên in giấy sẽ được báo.` : "Đủ giấy.";
    if (!(await ask(`Cẩu mã ${s.code} ở ${s.cell} đi in? ${text} Giấy đang có sẽ được trừ.`))) return;
    try {
      const result = await takeToPrint(s.cell, s.record, x => x.code === s.code && x.height === s.height && x.width === s.width, papers);
      if (!result) return notify("Khoang vừa được người khác thay đổi. Hãy chọn lại.");
      notify(result.length ? `Đã báo in thêm: ${listText(result)}` : "Đã ghi nhận cẩu đá, đủ giấy.");
    } catch { notify("Chưa lưu được. Kiểm tra mạng, quyền truy cập và lịch sử."); }
  }

  function render() {
    const stacks = [];
    for (const [cell, record] of Object.entries(shelves)) {
      if (!["waiting", "full"].includes(record.status)) continue;
      const groups = {};
      for (const x of Object.values(record.stones || {})) (groups[JSON.stringify([x.code, x.height, x.width])] ||= []).push(x);
      for (const stones of Object.values(groups)) {
        const rows = compare(stones, papers);
        const { code, height, width } = stones[0];
        stacks.push({ cell, record, code, height, width, rows, short: rows.reduce((n, x) => n + x.short, 0) });
      }
    }
    stacks.sort((a, b) => !!a.record.flags - !!b.record.flags || a.short - b.short || a.record.at - b.record.at);
    body.replaceChildren();
    stacks.forEach((s, i) => {
      const tr = body.insertRow();
      for (const text of [
        i + 1,
        s.record.flags ? `⚠ ${s.cell} (cần cập nhật)` : s.cell,
        `${s.code} (${s.height}×${s.width})`,
        s.rows.map(x => `${x.type}: ${x.need} / ${x.have}`).join(", "),
        s.short ? `Thiếu ${s.short} tờ` : "Đủ giấy"
      ]) tr.insertCell().textContent = text;
      const button = Object.assign(document.createElement("button"), { textContent: "Cẩu đi in", className: "primary" });
      button.onclick = () => take(s);
      tr.insertCell().append(button);
    });
    if (!stacks.length) body.insertRow().insertCell().textContent = "Không có chồng đá nào đang chờ in.";
  }

  render();
  const a = watch("shelves", value => { shelves = value; render(); });
  const b = watch("papers", value => { papers = value; render(); });
  return () => { a(); b(); };
}

export default { id: "cau-da", title: "Gợi ý cẩu đá", mount };
