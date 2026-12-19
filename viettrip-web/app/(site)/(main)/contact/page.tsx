// Chuyển từ user/contact.html (trang tĩnh)
import '@/styles/pages/user-contact.css';
import BodyClass from '@/components/common/BodyClass';

export const metadata = { title: "Liên hệ" };

export default function ContactPage() {
  return (
    <>
      <BodyClass name="contact-page pg-user-contact" />
      <main className="main">
        <div className="page-title dark-background" style={{ backgroundImage: "url(/assets/img/travel/hero-ha-long.webp)" }}>
          <div className="container position-relative">
            <h1>
              Liên Hệ
            </h1>
            <nav className="breadcrumbs">
              <ol>
                <li>
                  <a href="/">
                    Trang chủ
                  </a>
                </li>
                <li className="current">
                  Liên hệ
                </li>
              </ol>
            </nav>
          </div>
        </div>
        <section id="contact" className="contact section">
          <div className="container">
            <div className="row gy-4 mb-5">
              <div className="col-lg-4">
                <div className="contact-info-box">
                  <div className="icon-box">
                    <i className="bi bi-geo-alt"></i>
                  </div>
                  <div className="info-content">
                    <h4>
                      Địa Chỉ
                    </h4>
                    <p>
                      Số 123 Đường Cầu Diễn
                    </p>
                    <p>
                      Phú Diễn, Bắc Từ Liêm
                    </p>
                  </div>
                </div>
              </div>
              <div className="col-lg-4">
                <div className="contact-info-box">
                  <div className="icon-box">
                    <i className="bi bi-envelope"></i>
                  </div>
                  <div className="info-content">
                    <h4>
                      Email
                    </h4>
                    <p>
                      <a href="mailto:lienhe@viettrip.vn">
                        lienhe@viettrip.vn
                      </a>
                    </p>
                    <p>
                      Phản hồi trong vòng 24 giờ
                    </p>
                  </div>
                </div>
              </div>
              <div className="col-lg-4">
                <div className="contact-info-box">
                  <div className="icon-box">
                    <i className="bi bi-headset"></i>
                  </div>
                  <div className="info-content">
                    <h4>
                      Hotline
                    </h4>
                    <p>
                      <a href="tel:+84123456789">
                        +84 123 456 789
                      </a>
                    </p>
                    <p>
                      8:00 – 21:00, tất cả các ngày
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div className="map-section">
            <iframe src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3723.652562268144!2d105.76077337599723!3d21.046583987165796!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x313454c3ce577141%3A0xb1a1ac92701777bc!2zMTIzIMSQxrDhu51uZyBD4bqndSBEaeG7hW4sIFBow7ogRGnhu4VuLCBC4bqvYyBU4burIExpw6ptLCBIw6AgTuG7mWksIFZp4buHdCBOYW0!5e0!3m2!1svi!2s!4v1709628000000!5m2!1svi!2s" width="100%" height="500" style={{ border: "0" }} allowFullScreen loading="lazy" referrerPolicy="no-referrer-when-downgrade"></iframe>
          </div>
          <div className="container form-container-overlap">
            <div className="row justify-content-center">
              <div className="col-lg-10">
                <div className="contact-form-wrapper">
                  <h2 className="text-center mb-2">
                    Cần Tư Vấn Chọn Tour?
                  </h2>
                  <p className="text-center text-muted mb-4">
                    Chọn cách liên hệ thuận tiện nhất, VietTrip sẽ hỗ trợ bạn ngay.
                  </p>
                  <div className="row g-3 ct-actions">
                    <div className="col-md-4">
                      <a href="tel:+84123456789" className="ct-action">
                        <span className="ct-icon">
                          <i className="bi bi-telephone-fill"></i>
                        </span>
                        {' '}
                        <span>
                          <b>
                            Gọi hotline
                          </b>
                          <small>
                            +84 123 456 789
                          </small>
                        </span>
                      </a>
                    </div>
                    <div className="col-md-4">
                      <a href="mailto:lienhe@viettrip.vn?subject=T%C6%B0%20v%E1%BA%A5n%20tour%20du%20l%E1%BB%8Bch" className="ct-action">
                        <span className="ct-icon">
                          <i className="bi bi-envelope-fill"></i>
                        </span>
                        {' '}
                        <span>
                          <b>
                            Gửi email
                          </b>
                          <small>
                            lienhe@viettrip.vn
                          </small>
                        </span>
                      </a>
                    </div>
                    <div className="col-md-4">
                      <a href="https://zalo.me/84123456789" target="_blank" rel="noopener" className="ct-action">
                        <span className="ct-icon">
                          <i className="bi bi-chat-dots-fill"></i>
                        </span>
                        {' '}
                        <span>
                          <b>
                            Nhắn Zalo
                          </b>
                          <small>
                            Phản hồi nhanh
                          </small>
                        </span>
                      </a>
                    </div>
                  </div>
                  <div className="text-center mt-4">
                    <a href="/tours" className="btn btn-primary btn-submit">
                      XEM DANH SÁCH TOUR
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>
    </>
  );
}
