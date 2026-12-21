# VietTrip – Website đặt tour du lịch

Website đặt tour du lịch trong nước: khách xem tour, chọn lịch khởi hành, đặt chỗ và thanh toán online. Nhân viên quản trị tour, lịch, đơn đặt, khuyến mãi và xem báo cáo thống kê.

- **Trang client:** https://viettrip-eight.vercel.app
- **Trang quản trị:** https://viettrip-eight.vercel.app/admin

---

## Mục lục
- [Kiến trúc](#kiến-trúc)
- [Công nghệ](#công-nghệ)
- [Chức năng](#chức-năng)
- [Cấu trúc thư mục](#cấu-trúc-thư-mục)
- [Chạy trên máy](#chạy-trên-máy)
- [Triển khai](#triển-khai)

---

## Kiến trúc

```mermaid
flowchart LR
    U[Trình duyệt] --> FE["Frontend Next.js<br/>(Vercel)"]
    FE -- "/api/* (rewrite)" --> BE["Backend Spring Boot<br/>(Render, Docker)"]
    BE --> DB[("MySQL<br/>TiDB Cloud")]
    BE --> R[("Redis cache<br/>Upstash")]
    BE --> C["Cloudinary<br/>lưu ảnh"]
    BE --> M["Brevo<br/>gửi email"]
    BE --> AI["Groq<br/>chatbot AI"]
    VN["VNPAY"] -- IPN --> BE
    SP["SePay"] -- Webhook --> BE
```

## Công nghệ

| Phần | Công nghệ |
|---|---|
| **Backend** | Java 17, Spring Boot 3.5, Spring Security + JWT, Spring Data JPA (Hibernate), Validation, Spring Cache + Redis, Spring AI (Groq, chuẩn OpenAI), iText 8 (PDF), EasyExcel, ZXing (QR), Springdoc OpenAPI (Swagger), Lombok |
| **Frontend** | Next.js 15 (App Router), React 19, TypeScript, Bootstrap 5 |
| **Cơ&nbsp;sở&nbsp;dữ&nbsp;liệu** | MySQL 8 (máy cá nhân) / TiDB Cloud (production) |
| **Hạ tầng** | Docker, Render, Vercel, Upstash Redis, Cloudinary, Brevo |
| **Thanh toán** | VNPAY, SePay |

## Chức năng

### Khách hàng
- Trang chủ, danh sách tour: lọc theo điểm khởi hành, điểm đến, ngày đi, danh mục, giá; **lịch khởi hành** theo tháng.
- Chi tiết tour: lịch trình từng ngày, thư viện ảnh, các lịch khởi hành còn chỗ, đánh giá của khách đã đi.
- Đặt tour: chọn lịch, nhập thông tin người liên hệ và từng hành khách (người lớn, trẻ em, trẻ nhỏ, phòng đơn), áp **mã khuyến mãi**.
- Thanh toán: **VNPAY** hoặc **chuyển khoản qua QR (SePay)**. Đơn được giữ chỗ có thời hạn, quá hạn tự huỷ.
- Email xác nhận đặt chỗ có **mã QR** mở trang đơn hàng, không cần đăng nhập.
- Tài khoản: đăng ký, xác thực email, quên mật khẩu, hồ sơ, avatar, lịch sử đơn, **tour yêu thích**, đánh giá tour sau chuyến đi.
- **Chatbot AI** tư vấn tour.

### Quản trị
- **Bảng điều khiển**: doanh thu, đơn mới, việc cần xử lý, điểm đến nổi bật.
- **Quản lý tour**: thông tin, lịch trình (soạn thảo rich text), ảnh, bật / ẩn tour.
- **Lịch khởi hành**: số chỗ, giá theo loại khách, phụ thu phòng đơn, huỷ / mở lại lịch.
- **Đơn đặt tour**: lọc nhiều điều kiện, sửa thông tin khách, huỷ / hoàn thành đơn, **xuất phiếu PDF**, **xuất Excel**.
- **Thanh toán**, **khuyến mãi** (giảm % / số tiền, giới hạn lượt dùng, áp cho tất cả hoặc một số tour), **điểm đến**, **danh mục**.
- **Khách hàng**, **nhân viên** (chỉ admin), **đánh giá** (phản hồi, ẩn đánh giá vi phạm).
- **Báo cáo thống kê**: doanh thu, tỷ lệ lấp đầy tour, phương thức thanh toán, đánh giá; so sánh với kỳ trước; xuất Excel.

## Cấu trúc thư mục

```
viettrip/
├── booking-tour/     # Backend Spring Boot  → xem booking-tour/README.md
│   ├── src/main/java/com/example/tour/
│   ├── Dockerfile
│   └── pom.xml
└── viettrip-web/     # Frontend Next.js     → xem viettrip-web/README.md
    ├── app/(site)/   # Trang khách hàng
    ├── app/(admin)/  # Trang quản trị
    ├── components/  lib/  styles/  public/
    └── next.config.ts
```

## Chạy trên máy

**Yêu cầu:** JDK 17+, Node.js 20+, MySQL 8, Redis.

### 1. Backend
```bash
cd booking-tour
# Tạo src/main/resources/application-local.properties (mật khẩu DB, JWT secret, key Groq, VNPAY, SePay...)
./mvnw spring-boot:run            # Windows: .\mvnw spring-boot:run
```
API chạy ở `http://localhost:8080`, Swagger ở `http://localhost:8080/swagger-ui.html`.

### 2. Frontend
```bash
cd viettrip-web
npm install
npm run dev
```
Mở `http://localhost:3000`. Frontend tự chuyển tiếp `/api/*` sang `http://localhost:8080`. Backend chạy ở địa chỉ khác thì đặt `BACKEND_URL` trong `viettrip-web/.env.local`.

## Triển khai

| Thành phần | Nền tảng | Ghi chú |
|---|---|---|
| Frontend | **Vercel** | Root Directory `viettrip-web`, biến `BACKEND_URL` |
| Backend | **Render** (Docker) | Root Directory `booking-tour`, `TZ=Asia/Ho_Chi_Minh` |
| Database | **TiDB Cloud** Starter | Tương thích MySQL, kết nối TLS cổng 4000 |
| Cache | **Upstash** Redis | TLS |
| Ảnh | **Cloudinary** | `STORAGE_TYPE=cloudinary` |
| Email | **Brevo** HTTP API | `MAIL_PROVIDER=brevo` (gói free của Render chặn cổng SMTP) |
