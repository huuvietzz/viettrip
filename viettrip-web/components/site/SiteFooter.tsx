import Link from 'next/link';

export default function SiteFooter() {
  return (
    <footer id="footer" className="footer position-relative dark-background">
      <div className="container footer-top">
        <div className="row gy-4">
          <div className="col-lg-4 col-md-6 footer-about">
            <Link href="/" className="d-flex align-items-center"><span className="sitename">VietTrip</span></Link>
            <div className="footer-contact pt-3">
              <p>Số 123 Đường Cầu Diễn</p>
              <p>Phú Diễn, Bắc Từ Liêm</p>
              <p className="mt-3"><strong>Hotline:</strong> <span>+84 123 456 789</span></p>
              <p><strong>Email:</strong> <span>lienhe@viettrip.vn</span></p>
            </div>
          </div>
          <div className="col-lg-2 col-md-3 footer-links">
            <h4>Liên Kết Nhanh</h4>
            <ul>
              <li><i className="bi bi-chevron-right" /> <Link href="/">Trang chủ</Link></li>
              <li><i className="bi bi-chevron-right" /> <Link href="/about">Về chúng tôi</Link></li>
              <li><i className="bi bi-chevron-right" /> <Link href="/destinations">Điểm đến</Link></li>
              <li><i className="bi bi-chevron-right" /> <Link href="/tours">Tours</Link></li>
              <li><i className="bi bi-chevron-right" /> <Link href="/contact">Liên hệ</Link></li>
            </ul>
          </div>
          <div className="col-lg-2 col-md-3 footer-links">
            <h4>Hỗ Trợ</h4>
            <ul>
              <li><i className="bi bi-chevron-right" /> <Link href="/terms">Điều khoản dịch vụ</Link></li>
              <li><i className="bi bi-chevron-right" /> <Link href="/privacy">Chính sách bảo mật</Link></li>
              <li><i className="bi bi-chevron-right" /> <Link href="/contact">Câu hỏi thường gặp</Link></li>
            </ul>
          </div>
          <div className="col-lg-4 col-md-12">
            <h4>Kết Nối Với Chúng Tôi</h4>
            <p>Theo dõi VietTrip để cập nhật tour mới và ưu đãi sớm nhất.</p>
            <div className="social-links d-flex">
              <a href="#" aria-label="Facebook"><i className="bi bi-facebook" /></a>
              <a href="#" aria-label="Instagram"><i className="bi bi-instagram" /></a>
              <a href="#" aria-label="TikTok"><i className="bi bi-tiktok" /></a>
              <a href="#" aria-label="YouTube"><i className="bi bi-youtube" /></a>
            </div>
          </div>
        </div>
      </div>
      <div className="container copyright text-center mt-4">
        <p>© Bản quyền thuộc về <strong className="sitename">VietTrip</strong>. Bảo lưu mọi quyền.</p>
      </div>
    </footer>
  );
}
