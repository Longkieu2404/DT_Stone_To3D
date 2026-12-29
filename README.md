# Quản lý công việc Phòng in 3D

## Phương án thiết kế
- Giao diện: HTML/CSS/JS thuần (ES modules), không cần build. Host: GitHub Pages.
- Dữ liệu: Firebase Realtime Database. Đăng nhập: Firebase Authentication (email/mật khẩu).
- Dữ liệu mỗi khoang `shelves/D{dãy}-K{khoang}`: status (empty/new/waiting/done), stones (danh sách: code, type T/S, height = dài, width = ngang, đơn vị cm, qty), note, by, at.

## Cấu trúc
    index.html              khung trang
    css/                    base.css (chung), mỗi chức năng 1 file
    js/app.js               đăng ký chức năng, chuyển trang
    js/config/              cấu hình Firebase
    js/core/                db, history, popup, printing
    js/features/            shelves, requests, papers, history (lịch sử từng khoang)
    database.rules.json     quy tắc bảo mật

## Chạy thử trên máy
Trong thư mục dự án: `python -m http.server 8000`, mở http://localhost:8000
(Mở trực tiếp file index.html sẽ không chạy.)

## Cài Firebase
1. console.firebase.google.com → Add project.
2. Build → Realtime Database → Create database (chọn Singapore, locked mode).
3. Tab Rules: dán nội dung database.rules.json → Publish.
4. Build → Authentication → bật Email/Password, thêm tài khoản cho từng người ở tab Users.
5. Authentication → Settings: tắt "Enable create (sign-up)" để người ngoài không tự tạo tài khoản.
6. Authentication → Settings → Authorized domains: thêm `<tên-github>.github.io`.
7. Project settings → Your apps → Web (</>) → chép cấu hình vào js/config/firebase-config.js (phải có databaseURL).

## Đưa lên GitHub Pages
1. Tạo repository, tải toàn bộ file trong thư mục này lên (index.html nằm ở gốc).
2. Settings → Pages → Deploy from a branch → main / (root).

## Thêm chức năng mới
1. Tạo js/features/<ten>/<ten>.js, export default { id, title, mount(root) }; mount trả về hàm hủy theo dõi.
2. Khai báo vào mảng features trong js/app.js.
3. Thêm CSS vào index.html và quyền cho nhánh dữ liệu mới trong database.rules.json.

## Chức năng
Kệ hàng (tìm mã đá sẽ xếp chồng theo giấy đang có), Giấy in (gồm giấy cần in). Lịch sử xem trong từng khoang.

## Cập nhật bản online
`git pull`, sửa file, `git add .`, `git commit -m "..."`, `git push`.
Khi database.rules.json thay đổi phải dán lại vào Firebase rồi Publish.
