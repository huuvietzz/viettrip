// Chuyển từ user/terms.html (trang tĩnh)
import BodyClass from '@/components/common/BodyClass';

export const metadata = { title: "Điều khoản dịch vụ" };

export default function TermsPage() {
  return (
    <>
      <BodyClass name="terms-page pg-user-terms" />
      <main className="main">
        <div className="page-title dark-background" style={{ backgroundImage: "url(/assets/img/travel/hero-ha-long.webp)" }}>
          <div className="container position-relative">
            <h1>
              Điều Khoản Dịch Vụ
            </h1>
            <nav className="breadcrumbs">
              <ol>
                <li>
                  <a href="/">
                    Trang chủ
                  </a>
                </li>
                <li className="current">
                  Điều khoản
                </li>
              </ol>
            </nav>
          </div>
        </div>
        <section id="terms-of-service" className="terms-of-service section">
          <div className="container">
            <div className="tos-header text-center">
              <span className="last-updated">
                Cập nhật lần cuối: 09/11/2026
              </span>
              <h2>
                Điều Khoản Đặt Tour
              </h2>
              <p>
                Áp dụng cho mọi đơn đặt tour trên website VietTrip. Vui lòng đọc kỹ trước khi đặt.
              </p>
            </div>
            <div className="tos-content">
              <div id="general" className="content-section">
                <h3>
                  1. Phạm Vi Áp Dụng
                </h3>
                <p>
                  Khi đặt tour hoặc tạo tài khoản trên VietTrip, bạn xác nhận đã đọc và đồng ý với các điều khoản dưới đây. Điều khoản riêng ghi trong chương trình của từng tour (nếu có) được ưu tiên áp dụng.
                </p>
              </div>
              <div id="booking" className="content-section">
                <h3>
                  2. Đặt Tour & Xác Nhận
                </h3>
                <ul className="list-items">
                  <li>
                    Bạn chọn tour, ngày khởi hành và nhập thông tin người liên hệ cùng danh sách hành khách.
                  </li>
                  <li>
                    Số chỗ chỉ được giữ khi đơn được tạo thành công; lịch đã hết chỗ không thể đặt thêm.
                  </li>
                  <li>
                    Đơn mới ở trạng thái{' '}
                    <b>
                      Chờ xác nhận
                    </b>
                    . VietTrip sẽ liên hệ xác nhận trong giờ làm việc.
                  </li>
                  <li>
                    Thông tin hành khách (họ tên, ngày sinh) phải trùng với giấy tờ tuỳ thân để làm vé, bảo hiểm.
                  </li>
                </ul>
              </div>
              <div id="price" className="content-section">
                <h3>
                  3. Giá Tour
                </h3>
                <p>
                  Giá được tính theo{' '}
                  <b>
                    từng lịch khởi hành
                  </b>
                  {' '}và theo độ tuổi của hành khách:
                </p>
                <ul className="list-items">
                  <li>
                    <b>
                      Người lớn
                    </b>
                    {' '}(từ 12 tuổi): giá người lớn.
                  </li>
                  <li>
                    <b>
                      Trẻ em
                    </b>
                    {' '}(5 – 11 tuổi): giá trẻ em.
                  </li>
                  <li>
                    <b>
                      Em bé
                    </b>
                    {' '}(2 – 4 tuổi): giá em bé.
                  </li>
                  <li>
                    <b>
                      Phụ thu phòng đơn
                    </b>
                    : áp dụng khi khách yêu cầu ở phòng riêng.
                  </li>
                </ul>
                <div className="info-box">
                  <i className="bi bi-info-circle"></i>
                  <p>
                    Giá đã gồm các dịch vụ ghi trong chương trình tour. Chi phí cá nhân và dịch vụ ngoài chương trình không bao gồm.
                  </p>
                </div>
              </div>
              <div id="payment" className="content-section">
                <h3>
                  4. Thanh Toán
                </h3>
                <p>
                  VietTrip nhận thanh toán qua{' '}
                  <b>
                    VNPAY
                  </b>
                  ,{' '}
                  <b>
                    chuyển khoản ngân hàng
                  </b>
                  {' '}hoặc{' '}
                  <b>
                    tiền mặt
                  </b>
                  {' '}tại văn phòng. Đơn chỉ được coi là hoàn tất khi đã thanh toán đủ trước ngày khởi hành.
                </p>
              </div>
              <div id="cancel" className="content-section">
                <h3>
                  5. Huỷ Tour Từ Phía Khách Hàng
                </h3>
                <p>
                  Phí huỷ tính trên tổng giá trị đơn, theo thời điểm VietTrip nhận được yêu cầu huỷ:
                </p>
                <div className="prohibited-list">
                  <div className="prohibited-item">
                    <i className="bi bi-calendar-check"></i>
                    <span>
                      Trước ngày đi từ 15 ngày trở lên: phí 10%
                    </span>
                  </div>
                  <div className="prohibited-item">
                    <i className="bi bi-calendar-minus"></i>
                    <span>
                      Trước 7 – 14 ngày: phí 30%
                    </span>
                  </div>
                  <div className="prohibited-item">
                    <i className="bi bi-calendar-x"></i>
                    <span>
                      Trước 3 – 6 ngày: phí 50%
                    </span>
                  </div>
                  <div className="prohibited-item">
                    <i className="bi bi-x-circle"></i>
                    <span>
                      Dưới 3 ngày hoặc không đến: phí 100%
                    </span>
                  </div>
                </div>
                <p className="mt-3">
                  Số tiền còn lại được hoàn qua phương thức bạn đã thanh toán trong vòng 7 – 14 ngày làm việc.
                </p>
              </div>
              <div id="change" className="content-section">
                <h3>
                  6. Thay Đổi, Huỷ Lịch Từ Phía VietTrip
                </h3>
                <p>
                  Trường hợp không đủ số khách tối thiểu, thời tiết xấu, thiên tai hoặc lý do bất khả kháng, VietTrip có thể đổi ngày khởi hành hoặc huỷ lịch.
                </p>
                <div className="alert-box">
                  <i className="bi bi-exclamation-triangle"></i>
                  <div className="alert-content">
                    <h5>
                      Quyền lợi của bạn
                    </h5>
                    <p>
                      Bạn được chọn chuyển sang lịch khởi hành khác hoặc{' '}
                      <b>
                        hoàn 100%
                      </b>
                      {' '}số tiền đã thanh toán.
                    </p>
                  </div>
                </div>
              </div>
              <div id="account" className="content-section">
                <h3>
                  7. Tài Khoản & Trách Nhiệm Của Khách
                </h3>
                <ul className="list-items">
                  <li>
                    Cung cấp thông tin chính xác và tự bảo mật mật khẩu tài khoản.
                  </li>
                  <li>
                    Mang theo giấy tờ tuỳ thân hợp lệ, có mặt đúng giờ tập trung.
                  </li>
                  <li>
                    Tuân thủ hướng dẫn của hướng dẫn viên và quy định tại điểm tham quan.
                  </li>
                </ul>
              </div>
              <div id="changes" className="content-section">
                <h3>
                  8. Sửa Đổi Điều Khoản
                </h3>
                <p>
                  VietTrip có thể cập nhật điều khoản này. Đơn đã đặt được áp dụng theo điều khoản tại thời điểm đặt.
                </p>
                <div className="notice-box">
                  <i className="bi bi-bell"></i>
                  <p>
                    Điều khoản được hiểu và áp dụng theo pháp luật Việt Nam.
                  </p>
                </div>
              </div>
            </div>
            <div className="tos-contact">
              <div className="contact-box">
                <div className="contact-icon">
                  <i className="bi bi-headset"></i>
                </div>
                <div className="contact-content">
                  <h4>
                    Còn Thắc Mắc?
                  </h4>
                  <p>
                    Gọi hotline{' '}
                    <b>
                      +84 123 456 789
                    </b>
                    {' '}hoặc gửi yêu cầu cho chúng tôi.
                  </p>
                  <a href="/contact" className="contact-link">
                    Liên Hệ Hỗ Trợ
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>
    </>
  );
}
