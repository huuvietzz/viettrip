// Chuyển từ user/about.html (trang tĩnh)
import BodyClass from '@/components/common/BodyClass';

export const metadata = { title: "Về chúng tôi" };

export default function AboutPage() {
  return (
    <>
      <BodyClass name="about-page pg-user-about" />
      <main className="main">
        <div className="page-title dark-background" style={{ backgroundImage: "url(/assets/img/travel/hero-ha-long.webp)" }}>
          <div className="container position-relative">
            <h1>
              Về Chúng Tôi
            </h1>
            <nav className="breadcrumbs">
              <ol>
                <li>
                  <a href="/">
                    Trang chủ
                  </a>
                </li>
                <li className="current">
                  Về chúng tôi
                </li>
              </ol>
            </nav>
          </div>
        </div>
        <section id="travel-about" className="travel-about section">
          <div className="container">
            <div className="row">
              <div className="col-lg-8 mx-auto text-center mb-5">
                <div className="intro-content">
                  <h2>
                    Khám Phá Việt Nam,
                    <br />
                    Theo Cách Dễ Dàng Nhất
                  </h2>
                  <p className="lead">
                    VietTrip giúp bạn tìm, so sánh và đặt tour du lịch trong nước chỉ trong vài phút – giá rõ ràng, lịch khởi hành cụ thể, không chi phí ẩn.
                  </p>
                </div>
              </div>
            </div>
            <div className="row align-items-center mb-5">
              <div className="col-lg-5">
                <div className="hero-image">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src="/assets/img/travel/showcase-7.webp" className="img-fluid" alt="Du lịch cùng VietTrip" />
                  <div className="floating-stats">
                    <div className="stat-item">
                      <span className="number">
                        34
                      </span>
                      {' '}
                      <span className="label">
                        Tỉnh Thành
                      </span>
                    </div>
                    <div className="stat-item">
                      <span className="number">
                        100+
                      </span>
                      {' '}
                      <span className="label">
                        Tour Mỗi Tháng
                      </span>
                    </div>
                  </div>
                </div>
              </div>
              <div className="col-lg-6 offset-lg-1">
                <div className="story-content">
                  <div className="story-badge">
                    <i className="bi bi-compass"></i>
                    {' '}
                    <span>
                      Về VietTrip
                    </span>
                  </div>
                  <h3>
                    Đặt Tour Nhanh – Đi Chơi An Tâm
                  </h3>
                  <p>
                    Chúng tôi tập hợp các tour từ Bắc vào Nam: biển đảo, núi rừng, văn hoá – lịch sử. Mỗi tour đều có lịch trình theo ngày, giá theo từng lịch khởi hành và số chỗ còn trống cập nhật liên tục.
                  </p>
                  <p>
                    Bạn chọn ngày, điền thông tin hành khách và thanh toán trực tuyến. Mọi việc còn lại – xe, khách sạn, hướng dẫn viên – để VietTrip lo.
                  </p>
                  <div className="mission-box">
                    <div className="mission-icon">
                      <i className="bi bi-flag"></i>
                    </div>
                    <div className="mission-text">
                      <h4>
                        Sứ Mệnh
                      </h4>
                      <p>
                        "Đưa mọi người đến gần hơn với vẻ đẹp Việt Nam bằng những chuyến đi đơn giản, minh bạch và đáng nhớ."
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div className="row">
              <div className="col-lg-12">
                <div className="features-grid">
                  <div className="section-header text-center mb-5">
                    <h3>
                      Vì Sao Chọn VietTrip
                    </h3>
                    <p>
                      Ba cam kết trong mọi chuyến đi
                    </p>
                  </div>
                  <div className="row g-4">
                    <div className="col-lg-4 col-md-6">
                      <div className="feature-card">
                        <div className="feature-front">
                          <div className="feature-icon">
                            <i className="bi bi-cash-coin"></i>
                          </div>
                          <h4>
                            Giá Minh Bạch
                          </h4>
                          <p>
                            Giá đã gồm mọi chi phí chính
                          </p>
                        </div>
                        <div className="feature-back">
                          <p>
                            Giá người lớn, trẻ em, em bé và phụ thu phòng đơn được ghi rõ theo từng lịch khởi hành. Thấy giá nào, trả giá đó.
                          </p>
                        </div>
                      </div>
                    </div>
                    <div className="col-lg-4 col-md-6">
                      <div className="feature-card">
                        <div className="feature-front">
                          <div className="feature-icon">
                            <i className="bi bi-calendar-check"></i>
                          </div>
                          <h4>
                            Lịch Khởi Hành Rõ Ràng
                          </h4>
                          <p>
                            Chọn ngày, giữ chỗ ngay
                          </p>
                        </div>
                        <div className="feature-back">
                          <p>
                            Số chỗ trống cập nhật theo thời gian thực. Đặt xong là có chỗ, không lo hết chỗ vào phút chót.
                          </p>
                        </div>
                      </div>
                    </div>
                    <div className="col-lg-4 col-md-6">
                      <div className="feature-card">
                        <div className="feature-front">
                          <div className="feature-icon">
                            <i className="bi bi-headset"></i>
                          </div>
                          <h4>
                            Hỗ Trợ Tận Tâm
                          </h4>
                          <p>
                            Luôn có người đồng hành
                          </p>
                        </div>
                        <div className="feature-back">
                          <p>
                            Tư vấn trước chuyến đi, hướng dẫn viên trong suốt hành trình và hotline hỗ trợ khi bạn cần.
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div className="row mt-5">
              <div className="col-lg-12">
                <div className="cta-banner">
                  <div className="cta-overlay">
                    <div className="cta-content">
                      <h3>
                        Chuyến Đi Tiếp Theo Của Bạn Ở Đâu?
                      </h3>
                      <p>
                        Hàng trăm tour trong nước đang chờ bạn khám phá.
                      </p>
                      <div className="cta-buttons">
                        <a href="/tours" className="btn btn-primary me-3">
                          Xem Tour
                        </a>
                        {' '}
                        <a href="/contact" className="btn btn-outline">
                          Liên Hệ Tư Vấn
                        </a>
                      </div>
                    </div>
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
