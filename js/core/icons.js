const PATHS = {
  printer: "M7 8V3h10v5M7 17H3V8h18v9h-4M7 14h10v7H7z",
  chart: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  menu: "M4 6h16M4 12h16M4 18h16",
  shelf: "M4 3v18M20 3v18M4 9h16M4 16h16",
  paper: "M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7",
  plus: "M12 5v14M5 12h14",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14",
  close: "M6 6l12 12M18 6L6 18",
  check: "M5 12l5 5 9-10",
  save: "M5 3h12l2 2v16H5zM8 3v6h8V3M8 21v-7h8v7",
  bell: "M6 17v-6a6 6 0 0 1 12 0v6l2 2H4zM10 22h4",
  history: "M4 12a8 8 0 1 0 3-6L4 8M4 3v5h5M12 8v5l3 2",
  undo: "M9 7L4 12l5 5M4 12h10a6 6 0 0 1 0 12",
  crane: "M5 21V4h15M5 9l5-5M17 4v7M14 11h6v5h-6z",
  send: "M4 12h13M12 6l6 6-6 6M21 4v16",
  logout: "M10 4H5v16h5M14 8l4 4-4 4M18 12H9",
  login: "M14 4h5v16h-5M10 8l4 4-4 4M14 12H4"
};

const RULES = [
  [/^Đăng nhập/, "login", "main"], [/^Đăng xuất/, "logout", "muted"],
  [/^Thêm/, "plus", "add"], [/^(Xóa|×)/, "trash", "danger"],
  [/^(Đóng|Hủy)/, "close", "muted"], [/^Đồng ý/, "check", "add"],
  [/^(Lưu|Đã cập nhật)/, "save", "main"], [/^Báo/, "bell", "warn"],
  [/^Xem lịch sử/, "history", "info"], [/^Xem chi tiết/, "paper", "info"], [/^Hoàn tác/, "undo", "warn"],
  [/^Cẩu cả/, "crane", "info"], [/^Cẩu/, "crane", "main"],
  [/^Xuất/, "send", "main"], [/^Kệ hàng/, "shelf"], [/^Kệ in/, "printer"], [/^Thống kê/, "chart"],
  [/^Đưa lên kệ/, "plus", "main"], [/^Xác nhận/, "check", "add"], [/^(Trả|Bỏ)/, "undo", "warn"], [/^In xong/, "check", "add"], [/^Giấy in/, "paper"]
];

function decorate() {
  for (const el of document.querySelectorAll("button:not(.cell):not(.chip), nav a")) {
    if (el.querySelector("svg")) continue;
    const rule = RULES.find(([pattern]) => pattern.test(el.textContent.trim()));
    if (!rule) continue;
    const [, icon, kind] = rule;
    if (el.textContent.trim() === "×") el.textContent = "";
    if (kind) el.dataset.kind = kind;
    el.insertAdjacentHTML("afterbegin", `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[icon]}"/></svg>`);
  }
}

new MutationObserver(decorate).observe(document.body, { childList: true, subtree: true });
decorate();
