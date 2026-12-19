// Chuyển từ user/privacy.html (trang tĩnh)
import BodyClass from '@/components/common/BodyClass';

export const metadata = { title: "Chính sách bảo mật" };

export default function PrivacyPage() {
  return (
    <>
      <BodyClass name="privacy-page pg-user-privacy" />
      <main className="main">
        <div className="page-title dark-background" style={{ backgroundImage: "url(/assets/img/travel/hero-ha-long.webp)" }}>
          <div className="container position-relative">
            <h1>
              Chính Sách Bảo Mật
            </h1>
            <nav className="breadcrumbs">
              <ol>
                <li>
                  <a href="/">
                    Trang chủ
                  </a>
                </li>
                <li className="current">
                  Chính sách bảo mật
                </li>
              </ol>
            </nav>
          </div>
        </div>
        <section id="privacy" className="privacy section">
          <div className="container">
            <div className="privacy-header">
              <div className="header-content">
                <div className="last-updated">
                  Ngày hiệu lực: 09/11/2026
                </div>
                <h1>
                  Chính Sách Bảo Mật
                </h1>
                <p className="intro-text">
                  VietTrip chỉ thu thập những thông tin cần thiết để bạn đặt tour và để chúng tôi tổ chức chuyến đi. Trang này cho biết chúng tôi lưu gì, dùng vào việc gì và bạn có những quyền gì.
                </p>
              </div>
            </div>
            <div className="privacy-content">
              <div className="content-section">
                <h2>
                  1. Thông Tin Chúng Tôi Thu Thập
                </h2>
                <h3>
                  1.1 Khi bạn tạo tài khoản
                </h3>
                <ul>
                  <li>
                    Họ tên, email, số điện thoại
                  </li>
                  <li>
                    Mật khẩu (chỉ lưu dạng đã mã hoá, nhân viên VietTrip cũng không xem được)
                  </li>
                  <li>
                    Thông tin tuỳ chọn: địa chỉ, ngày sinh, giới tính, ảnh đại diện
                  </li>
                </ul>
                <h3>
                  1.2 Khi bạn đặt tour
                </h3>
                <ul>
                  <li>
                    Thông tin người liên hệ: họ tên, email, số điện thoại, địa chỉ
                  </li>
                  <li>
                    Danh sách hành khách: họ tên, ngày sinh, giới tính, số điện thoại (nếu có)
                  </li>
                  <li>
                    Yêu cầu riêng như phòng đơn, ghi chú cho đơn
                  </li>
                </ul>
                <h3>
                  1.3 Khi bạn thanh toán
                </h3>
                <p>
                  Thanh toán trực tuyến được xử lý qua cổng{' '}
                  <b>
                    VNPAY
                  </b>
                  . VietTrip{' '}
                  <b>
                    không lưu số thẻ hay thông tin tài khoản ngân hàng
                  </b>
                  {' '}của bạn, chỉ lưu mã giao dịch, số tiền và trạng thái thanh toán.
                </p>
              </div>
              <div className="content-section">
                <h2>
                  2. Chúng Tôi Dùng Thông Tin Để Làm Gì
                </h2>
                <ul>
                  <li>
                    Xác nhận đơn, giữ chỗ và liên hệ với bạn về chuyến đi
                  </li>
                  <li>
                    Làm danh sách đoàn, đặt khách sạn, xe và bảo hiểm du lịch
                  </li>
                  <li>
                    Xử lý thanh toán và hoàn tiền khi huỷ tour
                  </li>
                  <li>
                    Đăng nhập, khôi phục mật khẩu và bảo vệ tài khoản của bạn
                  </li>
                  <li>
                    Ghi nhận đánh giá của bạn sau chuyến đi
                  </li>
                </ul>
              </div>
              <div className="content-section">
                <h2>
                  3. Chia Sẻ Thông Tin
                </h2>
                <p>
                  VietTrip{' '}
                  <b>
                    không bán hay cho thuê
                  </b>
                  {' '}thông tin của bạn. Chúng tôi chỉ chia sẻ phần thông tin cần thiết với:
                </p>
                <ul>
                  <li>
                    Đối tác phục vụ tour: khách sạn, nhà xe, hãng bay, đơn vị bảo hiểm, hướng dẫn viên
                  </li>
                  <li>
                    Cổng thanh toán VNPAY khi bạn thanh toán trực tuyến
                  </li>
                  <li>
                    Cơ quan nhà nước có thẩm quyền khi pháp luật yêu cầu
                  </li>
                </ul>
              </div>
              <div className="content-section">
                <h2>
                  4. Bảo Vệ Thông Tin
                </h2>
                <ul>
                  <li>
                    Mật khẩu được mã hoá một chiều trước khi lưu
                  </li>
                  <li>
                    Phiên đăng nhập dùng mã xác thực có thời hạn, tự hết hiệu lực sau một thời gian
                  </li>
                  <li>
                    Chỉ nhân viên phụ trách mới được xem thông tin đơn hàng, theo đúng phân quyền
                  </li>
                </ul>
                <p>
                  Bạn nên dùng mật khẩu riêng cho VietTrip và đăng xuất khi dùng máy tính công cộng.
                </p>
              </div>
              <div className="content-section">
                <h2>
                  5. Lưu Trữ Trên Trình Duyệt
                </h2>
                <p>
                  Khi bạn đăng nhập, trình duyệt lưu mã đăng nhập và tên hiển thị để bạn không phải đăng nhập lại mỗi lần chuyển trang. Các thông tin này được xoá khi bạn bấm{' '}
                  <b>
                    Đăng xuất
                  </b>
                  . VietTrip không dùng cookie quảng cáo hay theo dõi bên thứ ba.
                </p>
              </div>
              <div className="content-section">
                <h2>
                  6. Thời Gian Lưu Trữ
                </h2>
                <p>
                  Thông tin tài khoản được lưu đến khi bạn yêu cầu xoá. Thông tin đơn đặt tour và thanh toán được giữ lại theo thời hạn mà pháp luật về kế toán, thuế yêu cầu, kể cả khi tài khoản đã bị xoá.
                </p>
              </div>
              <div className="content-section">
                <h2>
                  7. Quyền Của Bạn
                </h2>
                <ul>
                  <li>
                    Xem và sửa thông tin cá nhân, đổi mật khẩu, đổi ảnh đại diện tại trang{' '}
                    <a href="/profile">
                      Tài khoản
                    </a>
                  </li>
                  <li>
                    Yêu cầu cung cấp bản sao dữ liệu của bạn
                  </li>
                  <li>
                    Yêu cầu xoá tài khoản bằng cách liên hệ VietTrip
                  </li>
                  <li>
                    Rút lại sự đồng ý xử lý dữ liệu theo Nghị định 13/2023/NĐ-CP về bảo vệ dữ liệu cá nhân
                  </li>
                </ul>
              </div>
              <div className="content-section">
                <h2>
                  8. Thay Đổi Chính Sách
                </h2>
                <p>
                  Khi chính sách thay đổi, VietTrip sẽ cập nhật trên trang này và ghi lại ngày hiệu lực ở đầu trang.
                </p>
              </div>
            </div>
            <div className="privacy-contact">
              <h2>
                Liên Hệ Về Dữ Liệu Cá Nhân
              </h2>
              <p>
                Mọi yêu cầu xem, sửa hoặc xoá dữ liệu, vui lòng gửi về:
              </p>
              <div className="contact-details">
                <p>
                  <strong>
                    Email:
                  </strong>
                  {' '}
                  <a href="mailto:lienhe@viettrip.vn">
                    lienhe@viettrip.vn
                  </a>
                </p>
                <p>
                  <strong>
                    Hotline:
                  </strong>
                  {' '}
                  <a href="tel:+84123456789">
                    +84 123 456 789
                  </a>
                </p>
                <p>
                  <strong>
                    Địa chỉ:
                  </strong>
                  {' '}Số 123 Đường Cầu Diễn, Phú Diễn, Bắc Từ Liêm, Hà Nội
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>
    </>
  );
}
