const num = "[\\d.]+";
const PAPER = new RegExp(`^(.*) \\(([TS])\\) ${num}×${num}: (\\d+)$`);
const ISSUE = new RegExp(`^(.*) ([TS]) \\(${num}×${num}\\): (\\d+) tờ$`);
const STONE = new RegExp(`^(.*) ([TS]) SL (\\d+)`);

const items = (text, pattern) => text.split(", ").map(part => part.match(pattern)).filter(Boolean)
  .map(([, code, type, qty]) => ({ code, type, qty: Number(qty) }));

const PARSERS = {
  printed: x => {
    if (x.action !== "In xong trên kệ in") return [];
    const found = x.detail.match(/^(.*?) ([TS])(?: \(.*?\))?, kệ in/);
    return found ? [{ code: found[1], type: found[2], qty: 1 }] : [];
  },
  craned: x => x.action === "Cẩu đá đi in" ? items(x.detail.split(" | ")[0], STONE)
    : x.action === "Lấy tất cả đá đi in" ? items(x.detail.split(" → ")[0].split(" | ")[1] || "", STONE) : [],
  added: x => x.action === "Thêm giấy" ? items(x.detail, PAPER) : [],
  issued: x => x.action === "Xuất giấy" ? items(x.detail, PAPER)
    : x.action === "Xuất giấy cho đá đã cẩu" ? items(x.detail, ISSUE) : []
};

export function records(entries, kind) {
  const groups = [];
  for (const x of [...entries].sort((a, b) => a.at - b.at)) {
    if (kind === "craned" && x.action === "Hoàn tác" && /: (Cẩu đá đi in|Lấy tất cả đá đi in)$/.test(x.detail)) {
      const last = groups.map(g => g.place).lastIndexOf(x.place);
      if (last >= 0) groups.splice(last, 1);
      continue;
    }
    const rows = PARSERS[kind]({ ...x, detail: x.detail || "" });
    if (rows.length) groups.push({ place: x.place, rows: rows.map(r => ({ ...r, at: x.at })) });
  }
  return groups.flatMap(g => g.rows);
}
