# VietTrip — Frontend Next.js

Frontend của dự án đặt tour VietTrip, chuyển từ HTML + JS thuần (`static/user`, `static/admin`) sang **Next.js 15 (App Router) + React 19 + TypeScript**.
Backend Spring Boot giữ nguyên, không cần sửa API.

## Chạy dự án

```bash
npm install
cp .env.example .env.local      # sửa BACKEND_URL nếu BE không chạy ở :8080
npm run dev                     # http://localhost:3000
```

Build bản chạy thật:

```bash
npm run build
npm start                       # cổng 3000
```

Yêu cầu Node.js 18.18 trở lên (khuyên dùng 20 hoặc 22).

## Kết nối với backend

- FE vẫn gọi `/api/...` cùng origin như bản cũ. `next.config.ts` chuyển tiếp `/api/*` và `/uploads/*` sang `BACKEND_URL`, nên **không cần cấu hình CORS**.
- Nếu BE trả đường dẫn ảnh tương đối với tiền tố khác `/uploads`, thêm một dòng `rewrites` tương tự trong `next.config.ts`.
- Link cũ dạng `.html` vẫn chạy nhờ redirect: `/user/tours.html` → `/tours`, `/admin/bookings.html` → `/admin/bookings`, `/verify-email.html?token=...` → `/verify-email?token=...`, `pages-login.html` → `/login`...
  Vì vậy link trong email xác thực / đặt lại mật khẩu, trang trả về của VNPay và link chatbot không phải sửa ngay.
- Nên đổi URL gốc của FE trong cấu hình BE (vd. `app.base-url` hoặc biến tương tự dùng để tạo link email / VNPay return) thành `http://localhost:3000`, và khi đã đổi thì có thể bỏ đuôi `.html` khỏi các link đó.

## Cấu trúc

```
app/
  (site)/                 Trang khách hàng (layout riêng, CSS của template user)
    (main)/               Trang có header + footer: /, /tours, /tour-details, /destinations,
                          /about, /contact, /privacy, /terms, /login, /register, /reset-password, /profile
    booking, payment, review, verify-email   Trang thanh toán có header rút gọn
  (admin)/admin/          Trang quản trị (layout riêng, CSS của template admin)
    login/                /admin/login
    (panel)/              Có sidebar: dashboard, tours, tour-form, tour-schedules, bookings, payments,
                          promotions, reviews, reports, categories, locations, customers, staff, profile
components/
  common/                 Modal, SweetAlert, BodyClass, Spinner, ô mật khẩu
  site/                   Header, footer, chatbot, thẻ tour, yêu thích...
  admin/                  AdminShell (sidebar + header), phân trang, sắp xếp, bộ lọc, SearchSelect,
                          MoneyInput, DateTimePicker, biểu đồ Chart.js, Quill editor
lib/                      api.ts (gọi API, tải file), userAuth.ts, adminAuth.ts, format.ts
styles/pages/             CSS riêng của từng trang cũ, giới hạn theo class trên <body>
public/assets             Ảnh, vendor CSS của template khách hàng
public/admin-assets       Ảnh, vendor CSS của template quản trị
```

## Những gì đã thay khi chuyển sang React

| Bản cũ | Bản Next.js |
|---|---|
| Modal / tab / dropdown của Bootstrap JS | State React (`components/common/Modal.tsx`, `ActionMenu`) |
| Choices.js (ô chọn có tìm kiếm) | `SearchSelect` (tìm không dấu, chọn 1 hoặc nhiều) |
| GLightbox, PureCounter | `Lightbox`, `CountUp` |
| Chart.js, Quill, flatpickr, SweetAlert2 qua `<script>` | Cài bằng npm, import trong component |
| `<style>` trong từng file HTML | `styles/pages/*.css`, mỗi trang thêm class `pg-...` cho `<body>` để CSS không lẫn nhau |

Token đăng nhập vẫn lưu trong `localStorage` với các khoá như bản cũ (`token`, `userId`, `fullName`... cho khách; `admin_token`, `admin_user` cho quản trị), nên người dùng đang đăng nhập không bị đăng xuất khi chuyển sang bản mới cùng domain.
