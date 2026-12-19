'use client';
// Trang chủ (chuyển từ user/index.html)

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import '@/styles/pages/user-index.css';
import BodyClass from '@/components/common/BodyClass';
import TourCard, { type TourCardData } from '@/components/site/TourCard';
import { BarSelect, DatePickerDD, type DDHandle } from '@/components/site/SearchControls';
import CountUp from '@/components/site/CountUp';
import useScrollNav from '@/components/site/useScrollNav';
import copyText from '@/components/site/copyText';
import { getData, type PageData } from '@/lib/api';
import { cx, fmtDate } from '@/lib/format';
import { useCurrentUser } from '@/lib/userAuth';

interface Location { locationId: number; locationName: string; description?: string; imageUrl?: string }
interface Category { categoryId: number; categoryName: string; displayOrder?: number }
interface Promotion {
  promotionId?: number; promotionName: string; promotionCode: string; discountType: 'PERCENT' | 'AMOUNT' | string;
  discountValue: number; minOrderAmount?: number; endDate: string;
}

function Img({ src, alt, className = 'img-fluid' }: { src?: string; alt: string; className?: string }) {
  const [broken, setBroken] = useState(false);
  if (!src || broken) return <div className="hp-noimg"><i className="bi bi-image" /></div>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} className={className} loading="lazy" onError={() => setBroken(true)} />;
}

const descOf = (l: Location) => l.description?.trim() || `Khám phá các tour du lịch đến ${l.locationName}.`;
const linkOf = (l: Location) => `/tours?locationId=${l.locationId}`;

/* ===== Ưu đãi ===== */
const PROMO_MAX = 9;
const moneyFmt = new Intl.NumberFormat('vi-VN');
/** Ô giá trị: 200000 → "200K", 1500000 → "1,5TR" */
function promoShort(v: number) {
  v = Number(v) || 0;
  if (v >= 1e6) return (v / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + 'TR';
  if (v >= 1e3) return Math.round(v / 1e3) + 'K';
  return moneyFmt.format(v);
}
/** Đơn tối thiểu: 5000000 → "≥ 5.000k" */
const promoMin = (v?: number) => Number(v) > 0 ? '≥ ' + moneyFmt.format(Math.round(Number(v) / 1000)) + 'k' : 'Mọi đơn hàng';

function Voucher({ p }: { p: Promotion }) {
  const [copied, setCopied] = useState(false);
  const percent = p.discountType === 'PERCENT';
  const soon = new Date(p.endDate).getTime() - Date.now() <= 3 * 24 * 3600 * 1000;   // còn ≤ 3 ngày → chữ đỏ
  return (
    <div className="hp-promo-item">
      <div className="hp-voucher">
        <div className="hp-voucher-left">
          <div className="hp-voucher-value">{percent ? `${Number(p.discountValue)}%` : promoShort(p.discountValue)}</div>
          <div className="hp-voucher-unit">GIẢM GIÁ</div>
        </div>
        <div className="hp-voucher-body">
          <div className="hp-voucher-name" title={p.promotionName}>{p.promotionName}</div>
          <div className="hp-voucher-code-row">
            Mã: <span className="hp-voucher-code">{p.promotionCode}</span>
            <button type="button" className={cx('hp-voucher-copy', copied && 'copied')} title={copied ? 'Đã sao chép' : 'Sao chép mã'}
              aria-label={`Sao chép mã ${p.promotionCode}`}
              onClick={async () => { await copyText(p.promotionCode); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
              <i className={copied ? 'bi bi-check2' : 'bi bi-copy'} />
            </button>
          </div>
          <div className="hp-voucher-meta" title="Đơn tối thiểu"><i className="bi bi-basket2" />{promoMin(p.minOrderAmount)}</div>
          <div className={cx('hp-voucher-meta', soon && 'soon')} title="Ngày hết hạn"><i className="bi bi-clock" />{fmtDate(p.endDate)}</div>
        </div>
      </div>
    </div>
  );
}

/* ===== Tour trọn gói: tab danh mục + băng chuyền ===== */
const PKG_SIZE = 8;
type PkgState = { status: 'loading' } | { status: 'error' } | { status: 'ok'; tours: TourCardData[] };

export default function HomeView() {
  const router = useRouter();
  const user = useCurrentUser();

  const [locations, setLocations] = useState<Location[] | null>(null);
  const [departures, setDepartures] = useState<string[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [promos, setPromos] = useState<Promotion[]>([]);

  // Form tìm kiếm
  const [departure, setDeparture] = useState('');
  const [locationId, setLocationId] = useState('');
  const [date, setDate] = useState('');
  const depRef = useRef<DDHandle>(null);
  const destRef = useRef<DDHandle>(null);
  const dateRef = useRef<DDHandle>(null);

  // Tour trọn gói
  const [pkgCat, setPkgCat] = useState('');
  const [pkg, setPkg] = useState<PkgState>({ status: 'loading' });
  const [pkgHidden, setPkgHidden] = useState(false);
  const pkgCache = useRef(new Map<string, Promise<TourCardData[]>>());
  const tabs = useScrollNav([categories.length]);
  const car = useScrollNav([pkg]);
  const promoNav = useScrollNav([promos.length]);
  const tabRefs = useRef(new Map<string, HTMLButtonElement>());

  useEffect(() => {
    getData<Location[]>('/api/public/locations').then(l => setLocations(l || [])).catch(e => { console.error(e); setLocations([]); });
    // Điểm khởi hành lấy từ chính dữ liệu tour đang bán, không viết cứng
    getData<string[]>('/api/public/tours/departure-locations').then(l => setDepartures(l || [])).catch(console.error);
    getData<Category[]>('/api/public/categories')
      .then(c => setCategories((c || []).slice().sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0))))
      .catch(console.error);   // lỗi → vẫn còn tab "Tất cả"
    // Mã đang dùng được; không có / lỗi → giữ ẩn cả khu
    getData<Promotion[]>('/api/public/promotions').then(l => setPromos(l || [])).catch(console.error);
  }, []);

  function getPkgTours(categoryId: string) {
    const cache = pkgCache.current;
    if (!cache.has(categoryId)) {
      const q = new URLSearchParams({ sort: 'departure', page: '0', size: String(PKG_SIZE) });
      if (categoryId) q.set('categoryId', categoryId);
      const p = getData<PageData<TourCardData>>('/api/public/tours?' + q)
        .then(d => (d && d.content) || [])
        .catch(e => { cache.delete(categoryId); throw e; });   // lỗi mạng: bấm lại tab thì thử lại
      cache.set(categoryId, p);
    }
    return cache.get(categoryId)!;
  }

  // Đổi tab danh mục → tải tour (đã có trong cache thì không gọi API nữa)
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let alive = true;
    const cached = pkgCache.current.has(pkgCat);
    if (!cached) setPkg({ status: 'loading' });
    getPkgTours(pkgCat).then(tours => {
      if (!alive) return;
      if (!tours.length && !pkgCat) { setPkgHidden(true); return; }   // "Tất cả" cũng trống → ẩn cả khu
      setPkg({ status: 'ok', tours });
      if (car.ref.current) car.ref.current.scrollLeft = 0;
    }).catch(e => { if (alive) { console.error(e); setPkg({ status: 'error' }); } });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pkgCat, retry]);

  function selectTab(id: string) {
    if (id === pkgCat) return;
    setPkgCat(id);
    // Tab vừa chọn bị nút ‹ › che một nửa → cuộn dãy tab cho hiện trọn
    const b = tabRefs.current.get(id), t = tabs.ref.current;
    if (b && t) {
      const pad = 80;
      const left = b.offsetLeft - t.offsetLeft, right = left + b.offsetWidth;
      if (left < t.scrollLeft + pad) t.scrollTo({ left: left - pad, behavior: 'smooth' });
      else if (right > t.scrollLeft + t.clientWidth - pad) t.scrollTo({ left: right - t.clientWidth + pad, behavior: 'smooth' });
    }
  }

  // Bỏ các ô để trống khỏi URL cho gọn
  function onSearch(e: FormEvent) {
    e.preventDefault();
    const p = new URLSearchParams();
    if (departure) p.set('departure', departure);
    if (locationId) p.set('locationId', locationId);
    if (date) p.set('date', date);
    router.push('/tours' + (p.toString() ? '?' + p : ''));
  }

  // Bấm chỗ nào trong ô (icon, nhãn) cũng mở ô chọn
  const openField = (h: React.RefObject<DDHandle | null>) => (e: MouseEvent) => {
    if ((e.target as HTMLElement).closest('.tl-dd')) return;
    e.preventDefault();
    e.stopPropagation();
    h.current?.open();
  };

  const locs = locations || [];
  const [mainLoc, ...restLocs] = locs;

  return (
    <main className="main">
      <BodyClass name="index-page pg-user-index" />
      <section className="hp-hero" aria-label="Giới thiệu">
        <div className="hp-wrap">
          <h1 className="hp-hero-title">Khám phá Việt Nam cùng VietTrip</h1>
          <p className="hp-hero-sub">Tour trong nước từ Bắc vào Nam – giá rõ ràng, lịch khởi hành cụ thể, đặt chỗ chỉ trong vài phút.</p>
        </div>
      </section>

      <div className="hp-wrap hp-search-wrap">
        <form className="hp-search" autoComplete="off" onSubmit={onSearch}>
          <div className="hp-field" onClick={openField(depRef)}>
            <span className="hp-field-icon"><i className="bi bi-geo-alt" /></span>
            <div className="hp-field-body">
              <label className="hp-field-label" htmlFor="hsDepartureBtn">Điểm khởi hành</label>
              <BarSelect ref={depRef} id="hsDeparture" value={departure} onChange={setDeparture}
                options={[{ value: '', label: 'Tất cả' }, ...departures.map(v => ({ value: v, label: v }))]} />
            </div>
          </div>
          <div className="hp-field" onClick={openField(destRef)}>
            <span className="hp-field-icon"><i className="bi bi-pin-map" /></span>
            <div className="hp-field-body">
              <label className="hp-field-label" htmlFor="hsDestinationBtn">Điểm đến</label>
              <BarSelect ref={destRef} id="hsDestination" value={locationId} onChange={setLocationId} search images heading="Điểm đến"
                options={[{ value: '', label: 'Tất cả' }, ...locs.map(l => ({ value: String(l.locationId), label: l.locationName, img: l.imageUrl }))]} />
            </div>
          </div>
          <div className="hp-field" onClick={openField(dateRef)}>
            <span className="hp-field-icon"><i className="bi bi-calendar3" /></span>
            <div className="hp-field-body">
              <label className="hp-field-label" htmlFor="hsDateBtn">Ngày đi</label>
              <DatePickerDD ref={dateRef} id="hsDateBtn" value={date} onChange={setDate} />
            </div>
          </div>
          <button type="submit" className="hp-search-btn"><i className="bi bi-search" /> Tìm kiếm</button>
        </form>
      </div>

      <section id="why-us" className="why-us section">
        <div className="container">
          <div className="row align-items-center mb-5">
            <div className="col-lg-6">
              <div className="content">
                <h3>Đi Khắp Việt Nam, An Tâm Trọn Hành Trình</h3>
                <p>Từ vịnh Hạ Long, ruộng bậc thang Hà Giang đến biển xanh Phú Quốc – VietTrip tập hợp các tour trong nước với lịch trình rõ ràng theo từng ngày.</p>
                <p>Bạn chỉ cần chọn ngày đi và đặt chỗ. Xe đưa đón, khách sạn và hướng dẫn viên đã có chúng tôi lo.</p>
                <div className="stats-row">
                  <div className="stat-item"><CountUp end={34} /><div className="stat-label">Tỉnh Thành</div></div>
                  <div className="stat-item"><CountUp end={100} /><div className="stat-label">Tour Mỗi Tháng</div></div>
                  <div className="stat-item"><CountUp end={1200} /><div className="stat-label">Khách Hài Lòng</div></div>
                </div>
              </div>
            </div>
            <div className="col-lg-6">
              <div className="about-image">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/assets/img/travel/hero-ha-long.webp" alt="Du lịch Việt Nam" className="img-fluid rounded-4" />
              </div>
            </div>
          </div>
          <div className="why-choose-section">
            <div className="row justify-content-center">
              <div className="col-lg-8 text-center mb-5"><h3>Vì Sao Chọn VietTrip</h3></div>
            </div>
            <div className="row g-4">
              {[
                ['bi-cash-coin', 'Giá Minh Bạch', 'Giá người lớn, trẻ em, em bé và phụ thu phòng đơn ghi rõ theo từng lịch khởi hành. Không chi phí ẩn.'],
                ['bi-calendar-check', 'Lịch Khởi Hành Rõ Ràng', 'Nhiều ngày khởi hành mỗi tháng, số chỗ trống cập nhật liên tục. Đặt xong là có chỗ.'],
                ['bi-headset', 'Hỗ Trợ Tận Tâm', 'Tư vấn trước chuyến đi, hướng dẫn viên suốt hành trình và hotline hỗ trợ khi bạn cần.'],
              ].map(([icon, title, text]) => (
                <div key={title} className="col-lg-4 col-md-6">
                  <div className="feature-card">
                    <div className="feature-icon"><i className={`bi ${icon}`} /></div>
                    <h4>{title}</h4>
                    <p>{text}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Không có dữ liệu → ẩn cả khu */}
      <section id="featured-destinations" className={cx('featured-destinations section', locations && !locations.length && 'd-none')}>
        <div className="container section-title">
          <h2>Điểm Đến Nổi Bật</h2>
          <div><span>Khám Phá</span> <span className="description-title">Việt Nam</span></div>
        </div>
        <div className="container">
          <div className="row">
            {!locations ? (
              <div className="col-12 hp-state"><span className="spinner-border spinner-border-sm me-2" />Đang tải điểm đến…</div>
            ) : mainLoc && (
              <>
                {/* 1 điểm đến lớn bên trái + tối đa 3 điểm đến nhỏ bên phải */}
                <div className="col-lg-6">
                  <div className="featured-destination">
                    <div className="destination-overlay">
                      <Img src={mainLoc.imageUrl} alt={mainLoc.locationName} />
                      <div className="destination-info">
                        <span className="destination-tag">Được yêu thích</span>
                        <h3>{mainLoc.locationName}</h3>
                        <p className="location"><i className="bi bi-geo-alt-fill" /> Việt Nam</p>
                        <p className="description">{descOf(mainLoc)}</p>
                        <Link href={linkOf(mainLoc)} className="explore-btn"><span>Xem tour</span><i className="bi bi-arrow-right" /></Link>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="col-lg-6">
                  <div className="row g-3">
                    {restLocs.slice(0, 3).map(l => (
                      <div key={l.locationId} className="col-12">
                        <div className="compact-destination">
                          <div className="destination-image"><Img src={l.imageUrl} alt={l.locationName} /></div>
                          <div className="destination-details">
                            <h4>{l.locationName}</h4>
                            <p className="location"><i className="bi bi-geo-alt" /> Việt Nam</p>
                            <p className="brief">{descOf(l)}</p>
                            <Link href={linkOf(l)} className="quick-link">Xem tour <i className="bi bi-chevron-right" /></Link>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
          <div className="text-center mt-5">
            <Link href="/destinations" className="btn-view-all">Xem Tất Cả Điểm Đến</Link>
          </div>
        </div>
      </section>

      <section id="package-tours" className={cx('hp-pkg', pkgHidden && 'd-none')}>
        <div className="hp-pkg-wrap">
          <div className="hp-pkg-box">
            <div className="hp-pkg-head">
              <div>
                <h2>Tour trọn gói VietTrip</h2>
                <p>Trải nghiệm du lịch trọn vẹn, đa dạng tour trong nước từ Bắc vào Nam</p>
              </div>
              <Link href="/tours" className="hp-more-btn">Xem thêm <span><i className="bi bi-arrow-right" /></span></Link>
            </div>

            <div className="hp-pkg-tabs-wrap">
              <button type="button" className={cx('hp-tabs-nav prev', tabs.atStart && 'is-hidden')} aria-label="Danh mục trước" tabIndex={-1}
                onClick={() => tabs.scroll(-1, 0.7, true)}><span><i className="bi bi-chevron-left" /></span></button>
              <div className="hp-pkg-tabs" ref={tabs.ref} role="tablist" aria-label="Danh mục tour">
                {[{ id: '', name: 'Tất cả' }, ...categories.map(c => ({ id: String(c.categoryId), name: c.categoryName }))].map(c => (
                  <button key={c.id} ref={el => { if (el) tabRefs.current.set(c.id, el); }} type="button" role="tab"
                    className={cx('hp-pkg-tab', pkgCat === c.id && 'active')} aria-selected={pkgCat === c.id} onClick={() => selectTab(c.id)}>
                    {c.name}
                  </button>
                ))}
              </div>
              <button type="button" className={cx('hp-tabs-nav next', tabs.atEnd && 'is-hidden')} aria-label="Danh mục sau" tabIndex={-1}
                onClick={() => tabs.scroll(1, 0.7, true)}><span><i className="bi bi-chevron-right" /></span></button>
            </div>

            <div className="hp-pkg-carousel">
              <button type="button" className={cx('hp-car-nav prev', car.atStart && 'is-hidden')} aria-label="Tour trước" onClick={() => car.scroll(-1)}>
                <i className="bi bi-chevron-left" /></button>
              <div className="hp-pkg-track" ref={car.ref} aria-live="polite">
                {pkg.status === 'loading' && [0, 1, 2, 3].map(i => <div key={i} className="hp-pkg-item"><div className="tl-skel" /></div>)}
                {pkg.status === 'error' && (
                  <div className="hp-pkg-empty"><i className="bi bi-wifi-off" />Không tải được danh sách tour.
                    <div className="mt-3"><button type="button" className="hp-more-btn" style={{ padding: '8px 22px' }} onClick={() => setRetry(r => r + 1)}>Thử lại</button></div>
                  </div>
                )}
                {pkg.status === 'ok' && (pkg.tours.length
                  ? pkg.tours.map(t => <div key={t.tourId} className="hp-pkg-item"><TourCard t={t} /></div>)
                  : <div className="hp-pkg-empty"><i className="bi bi-compass" />Danh mục này chưa có tour khởi hành.</div>)}
              </div>
              <button type="button" className={cx('hp-car-nav next', car.atEnd && 'is-hidden')} aria-label="Tour sau" onClick={() => car.scroll(1)}>
                <i className="bi bi-chevron-right" /></button>
            </div>

            {/* Tìm kiếm nổi bật: bấm → /tours?locationId=3 (trang tour tự tick sẵn điểm đến) */}
            {locs.length > 0 && (
              <nav className="hp-hot" aria-label="Tìm kiếm nổi bật">
                <span className="hp-hot-label">Tìm kiếm nổi bật:</span>
                <div className="hp-hot-list">
                  {locs.slice(0, 10).map(l => <Link key={l.locationId} href={linkOf(l)}>{l.locationName}</Link>)}
                </div>
              </nav>
            )}
          </div>
        </div>
      </section>

      {promos.length > 0 && (
        <section id="promotions" className="hp-promo" aria-label="Ưu đãi">
          <div className="hp-pkg-wrap">
            <div className="hp-promo-head">
              <div><h2>Ưu đãi dành cho bạn</h2></div>
              {/* "Xem tất cả" dẫn vào trang cá nhân → chỉ hiện khi đã đăng nhập */}
              {user && <Link href="/profile#promo" className="hp-more-btn">Xem tất cả <span><i className="bi bi-arrow-right" /></span></Link>}
            </div>
            <div className="hp-promo-carousel">
              <button type="button" className={cx('hp-car-nav prev', promoNav.atStart && 'is-hidden')} aria-label="Ưu đãi trước" onClick={() => promoNav.scroll(-1)}>
                <i className="bi bi-chevron-left" /></button>
              <div className="hp-promo-track" ref={promoNav.ref}>
                {promos.slice(0, PROMO_MAX).map(p => <Voucher key={p.promotionCode} p={p} />)}
              </div>
              <button type="button" className={cx('hp-car-nav next', promoNav.atEnd && 'is-hidden')} aria-label="Ưu đãi sau" onClick={() => promoNav.scroll(1)}>
                <i className="bi bi-chevron-right" /></button>
            </div>
          </div>
        </section>
      )}

      <section id="call-to-action" className="call-to-action section light-background">
        <div className="container">
          <div className="hero-content">
            <div className="content-wrapper">
              <h2>Chuyến Đi Tiếp Theo Của Bạn Ở Đâu?</h2>
              <p>Biển đảo, núi rừng hay phố cổ – chọn điểm đến, chọn ngày và để VietTrip lo phần còn lại.</p>
              <div className="action-section">
                <div className="main-actions">
                  <Link href="/tours" className="btn btn-explore"><i className="bi bi-compass" /> Tìm Tour Ngay</Link>
                </div>
                <div className="quick-contact">
                  <span className="contact-label">Cần tư vấn chọn tour?</span>{' '}
                  <a href="tel:+84123456789" className="contact-link"><i className="bi bi-telephone" /> Gọi +84 123 456 789</a>
                </div>
              </div>
            </div>
            <div className="visual-element">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/assets/img/travel/cta-hoi-an.webp" alt="Phố cổ Hội An" className="hero-image" loading="lazy" />
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
