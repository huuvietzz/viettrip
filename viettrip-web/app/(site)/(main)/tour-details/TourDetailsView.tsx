'use client';
/**
 * CHI TIẾT TOUR — /tour-details?id=5[&date=2026-11-20]
 *   GET /api/public/tours/{id}            → TourResponse (tăng lượt xem)
 *   GET /api/public/tours/{id}/schedules  → List<ScheduleResponse>: lịch sắp tới, chưa huỷ, tăng dần
 *   GET /api/public/tours?categoryId=...  → "Các chương trình khác"
 *   GET /api/public/tours/{id}/reviews[/summary] → Đánh giá của khách
 */

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import '@/styles/pages/user-tour-details.css';
import BodyClass from '@/components/common/BodyClass';
import TourCard, { FavButton, type TourCardData } from '@/components/site/TourCard';
import Lightbox from '@/components/site/Lightbox';
import { ApiError, getData, type PageData } from '@/lib/api';
import { TOUR_CLASS_LABELS, cx, durationText, fmtMoney, parseIso, removeAccents } from '@/lib/format';
import TourNotes from './TourNotes';

interface Tour {
  tourId: number; tourCode: string; tourName: string; thumbnailUrl?: string; images?: { imageUrl: string }[];
  categoryId?: number; categoryName?: string; locationId?: number; locationName?: string; departureLocation?: string;
  duration?: string; tourClass?: string; basePrice?: number; description?: string;
  itineraries?: { dayNumber: number; title: string; description?: string }[];
}
interface Schedule {
  scheduleId: number; scheduleCode: string; departureDate: string; returnDate?: string; transport?: string;
  status?: string; availableSlots: number; adultPrice: number; childPrice?: number; toddlerPrice?: number; singleRoomSupplement?: number;
}
interface Summary { averageRating: number; totalReviews: number; ratingCounts: Record<string, number> }
interface Review { reviewId?: number; reviewerName: string; reviewerAvatar?: string; rating: number; comment?: string; createdAt?: string; adminResponse?: string }

const WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
/** "2026-11-11" → "T4, 11/11/2026" */
function longDate(iso: string) {
  const d = parseIso(iso);
  return `${WEEKDAYS[d.getDay()]}, ${d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })}`;
}
const shortVnDate = (iso: string) => parseIso(iso).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
const money = (v?: number | null) => fmtMoney(v, '—');
const monthKey = (iso: string) => iso.slice(0, 7);
/** "2026-11-19T14:05:33.12" → "2026-11-19 14:05" */
const reviewTime = (s?: string) => (s ? String(s).slice(0, 16).replace('T', ' ') : '');

function transportIcon(text: string) {
  const v = removeAccents(text);
  if (v.includes('bay')) return 'bi-airplane';
  if (v.includes('tau hoa') || v.includes('tau lua')) return 'bi-train-front';
  if (v.includes('thuyen') || v.includes('tau')) return 'bi-water';
  return 'bi-bus-front';
}

function Stars({ n }: { n: number }) {
  const full = Math.round(n);
  return (
    <span className="td-stars" aria-label={`${n} trên 5 sao`}>
      {[1, 2, 3, 4, 5].map(i => <i key={i} className={cx('bi bi-star-fill', i > full && 'off')} />)}
    </span>
  );
}

function ReviewAvatar({ url }: { url?: string }) {
  const [broken, setBroken] = useState(false);
  return (
    <span className="td-rv-avatar" aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url && !broken ? <img src={url} alt="" loading="lazy" onError={() => setBroken(true)} /> : <i className="bi bi-person" />}
    </span>
  );
}

/** Bấm tiêu đề ngày / mục lưu ý → mở / đóng (bắt ở khung cha như bản cũ) */
function toggleDay(e: MouseEvent) {
  const head = (e.target as HTMLElement).closest('.td-day-head');
  if (head) head.setAttribute('aria-expanded', String(head.parentElement!.classList.toggle('open')));
}

const RV_SIZE = 5;

export default function TourDetailsView() {
  const sp = useSearchParams();
  const router = useRouter();
  const tourId = Number(sp.get('id'));
  const wantDate = /^\d{4}-\d{2}-\d{2}$/.test(sp.get('date') || '') ? sp.get('date')! : '';

  const [tour, setTour] = useState<Tour | null>(null);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [schedErr, setSchedErr] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeMonth, setActiveMonth] = useState('');
  const [selected, setSelected] = useState<Schedule | null>(null);
  const [lightbox, setLightbox] = useState(false);
  const [others, setOthers] = useState<TourCardData[]>([]);
  const [descCollapsible, setDescCollapsible] = useState(false);
  const [descCollapsed, setDescCollapsed] = useState(true);
  const descRef = useRef<HTMLDivElement>(null);

  // Đánh giá
  const [summary, setSummary] = useState<Summary | null | 'error'>(null);
  const [rvRating, setRvRating] = useState<number | null>(null);
  const [reviews, setReviews] = useState<Review[] | null | 'error'>(null);
  const [rvPage, setRvPage] = useState({ next: 0, total: 0 });
  const [rvLoading, setRvLoading] = useState(false);

  // Thanh mục lục dính
  const [barShow, setBarShow] = useState(false);
  const [activeTab, setActiveTab] = useState<string | null>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);

  /* ===== Tải dữ liệu ===== */
  useEffect(() => {
    if (!Number.isInteger(tourId) || tourId <= 0) { setError('Đường dẫn tour không hợp lệ.'); return; }
    let alive = true;
    (async () => {
      let sErr = false;
      try {
        const [t, s] = await Promise.all([
          getData<Tour>(`/api/public/tours/${tourId}`),
          getData<Schedule[]>(`/api/public/tours/${tourId}/schedules`).catch(() => { sErr = true; return [] as Schedule[]; }),
        ]);
        if (!alive) return;
        document.title = `${t.tourName} - VietTrip`;
        setTour(t);
        setSchedules(s || []);
        setSchedErr(sErr);
        const months = [...new Set((s || []).map(x => monthKey(x.departureDate)))];
        setActiveMonth(wantDate && months.includes(monthKey(wantDate)) ? monthKey(wantDate) : months[0] || '');
        // Đến từ ô ngày trên thẻ tour (?date=...) → còn chỗ thì chọn sẵn, cuộn tới
        if (wantDate) {
          const row = (s || []).find(x => x.departureDate === wantDate);
          if (row) {
            if (row.status !== 'FULL' && row.availableSlots > 0) setSelected(row);
            setTimeout(() => document.querySelector(`.td-sched[data-date="${wantDate}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 300);
          }
        }
      } catch (e) {
        if (!alive) return;
        console.error(e);
        const st = e instanceof ApiError ? e.status : 0;
        setError(st === 404 || st === 400 ? 'Không tìm thấy tour hoặc tour đã ngừng hiển thị.' : 'Không tải được thông tin tour. Vui lòng thử lại sau.');
      }
    })();
    return () => { alive = false; };
  }, [tourId, wantDate]);

  // Các chương trình khác: cùng loại tour
  useEffect(() => {
    if (!tour) return;
    const q = new URLSearchParams({ sort: 'departure', page: '0', size: '5' });
    if (tour.categoryId) q.set('categoryId', String(tour.categoryId));
    getData<PageData<TourCardData>>('/api/public/tours?' + q)
      .then(p => setOthers((p.content || []).filter(t => t.tourId !== tour.tourId).slice(0, 4)))
      .catch(console.error);   // phần phụ: lỗi thì thôi không hiện
    getData<Summary>(`/api/public/tours/${tour.tourId}/reviews/summary`).then(setSummary).catch(e => { console.error(e); setSummary('error'); });
  }, [tour]);

  /* ===== Đánh giá ===== */
  const fetchReviews = useCallback(async (reset: boolean, page: number, rating: number | null) => {
    setRvLoading(true);
    if (reset) setReviews(null);
    try {
      const q = new URLSearchParams({ page: String(page), size: String(RV_SIZE) });
      if (rating) q.set('rating', String(rating));
      const data = await getData<PageData<Review> & { page?: { number: number; totalPages: number } }>(`/api/public/tours/${tourId}/reviews?${q}`);
      const info = data.page || { number: data.number, totalPages: data.totalPages };
      setReviews(prev => (reset || !Array.isArray(prev) ? data.content : [...prev, ...data.content]));
      setRvPage({ next: info.number + 1, total: info.totalPages });
    } catch (e) {
      console.error(e);
      if (reset) setReviews('error');
    } finally {
      setRvLoading(false);
    }
  }, [tourId]);

  useEffect(() => {
    if (summary && summary !== 'error') fetchReviews(true, 0, rvRating);
  }, [summary, rvRating, fetchReviews]);

  /* ===== Giới thiệu: HTML đã được BE lọc (Jsoup safelist) → chèn thẳng ===== */
  useLayoutEffect(() => {
    const box = descRef.current;
    if (!box) return;
    const id = requestAnimationFrame(() => setDescCollapsible(box.scrollHeight > 340));
    return () => cancelAnimationFrame(id);
  }, [tour?.description]);

  /* ===== Mục lục dính + chiều cao header ===== */
  useEffect(() => {
    if (!tour) return;
    const sync = () => {
      if (mainRef.current) mainRef.current.style.paddingTop = ((document.getElementById('header')?.offsetHeight || 90) + 20) + 'px';
      document.documentElement.style.setProperty('--td-bar', (barRef.current?.offsetHeight || 0) + 'px');
    };
    const onScroll = () => {
      const headerBottom = document.getElementById('header')?.offsetHeight || 90;
      setBarShow(window.scrollY > headerBottom);
      const offset = (barRef.current?.offsetHeight || 0) + 40;
      let current: string | null = null;
      document.querySelectorAll<HTMLAnchorElement>('#tdTabs a:not(.d-none)').forEach(a => {
        const sec = document.querySelector(a.getAttribute('href')!);
        if (sec && sec.getBoundingClientRect().top <= offset) current = a.getAttribute('href');
      });
      setActiveTab(current);
    };
    sync();
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', sync);
    return () => { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', sync); };
  }, [tour]);
  // trước khi có dữ liệu vẫn chừa chỗ cho header
  useLayoutEffect(() => {
    if (mainRef.current) mainRef.current.style.paddingTop = ((document.getElementById('header')?.offsetHeight || 90) + 20) + 'px';
  }, []);

  function selectSchedule(s: Schedule | null, scroll = true) {
    setSelected(s);
    if (s) setActiveMonth(monthKey(s.departureDate));
    if (scroll && s && window.innerWidth < 992) setTimeout(() => document.getElementById('tdBook')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 0);
  }
  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });

  /* ===== Hiển thị ===== */
  const hasDesc = !!tour?.description?.trim();
  const days = (tour?.itineraries || []).slice().sort((a, b) => a.dayNumber - b.dayNumber);
  const rvOk = summary !== 'error';
  const tabs = [
    { href: '#sec-schedules', label: 'Lịch khởi hành', show: true },
    { href: '#sec-facts', label: 'Thông tin chuyến đi', show: true },
    { href: '#sec-intro', label: 'Giới thiệu', show: !tour || hasDesc },
    { href: '#sec-itinerary', label: 'Lịch trình', show: !tour || days.length > 0 },
    { href: '#sec-notes', label: 'Lưu ý', show: true },
    { href: '#sec-reviews', label: 'Đánh giá', show: rvOk },
  ];

  const months = [...new Set(schedules.map(s => monthKey(s.departureDate)))];
  const open = schedules.filter(s => s.status !== 'FULL' && s.availableSlots > 0);
  const minPrice = open.length ? Math.min(...open.map(s => Number(s.adultPrice))) : tour?.basePrice;
  const galleryUrls = tour ? [...new Set([tour.thumbnailUrl, ...(tour.images || []).map(i => i.imageUrl)].filter(Boolean) as string[])] : [];
  const transports = [...new Map(schedules.filter(s => s.transport).map(s => [s.transport!.trim().toLowerCase(), s.transport!.trim()])).values()];
  const facts = tour ? ([
    ['bi-pin-map', 'Điểm đến', tour.locationName],
    ['bi-geo-alt', 'Điểm khởi hành', tour.departureLocation],
    ['bi-signpost-2', 'Phương tiện', transports.join(', ') || 'Đang cập nhật'],
    ['bi-gem', 'Dòng tour', tour.tourClass ? TOUR_CLASS_LABELS[tour.tourClass] : ''],
    ['bi-bookmark-star', 'Loại tour', tour.categoryName],
  ] as [string, string, string | undefined][]).filter(f => f[2]) : [];

  const sum = summary && summary !== 'error' ? summary : null;
  const maxCount = sum ? Math.max(...Object.values(sum.ratingCounts), 1) : 1;

  return (
    <>
      <BodyClass name="tour-details-page pg-user-tour-details" />
      <div className={cx('td-bar', barShow && 'show')} id="tdBar" ref={barRef} aria-hidden={!barShow}>
        <div className="td-wrap">
          <nav className="td-tabs" id="tdTabs" aria-label="Mục lục">
            {tabs.map(t => (
              <a key={t.href} href={t.href} className={cx(!t.show && 'd-none', activeTab === t.href && 'active')}>{t.label}</a>
            ))}
          </nav>
        </div>
      </div>

      <main className="main td-page" ref={mainRef}>
        <div className="td-wrap">
          <nav className="td-crumbs" aria-label="Đường dẫn">
            <Link href="/">Trang chủ</Link><span className="sep">/</span><Link href="/tours">Tours</Link>
            {tour?.categoryName && <><span className="sep">/</span><span>{tour.categoryName}</span></>}
            {tour?.locationName && <><span className="sep">/</span><Link href={`/tours?locationId=${tour.locationId}`}>{tour.locationName}</Link></>}
            {tour && <><span className="sep">/</span><span className="current">{tour.tourName}</span></>}
          </nav>

          {!tour && !error && (
            <div>
              <div className="td-skel mb-4" style={{ height: 110 }} />
              <div className="row g-4">
                <div className="col-lg-8"><div className="td-skel" style={{ aspectRatio: '16 / 9' }} /></div>
                <div className="col-lg-4"><div className="td-skel" style={{ height: 300 }} /></div>
              </div>
            </div>
          )}

          {error && (
            <div className="td-error">
              <i className="bi bi-compass" />
              <div>{error}</div>
              <Link href="/tours">Xem các tour khác</Link>
            </div>
          )}

          {tour && (
            <div>
              <div className="td-box mb-4">
                <h1 className="td-title">{tour.tourName}</h1>
                {sum && sum.totalReviews > 0 && (
                  <a href="#sec-reviews" className="td-rating-line">
                    <Stars n={sum.averageRating} /><b>{sum.averageRating.toFixed(1)}</b><span>({sum.totalReviews} đánh giá)</span>
                  </a>
                )}
              </div>

              <div className="row g-4">
                <div className="col-lg-8">
                  <div className="td-box">
                    <div className="td-gallery">
                      {galleryUrls.length ? (
                        <button type="button" className="td-main-img" aria-label="Xem ảnh lớn" onClick={() => setLightbox(true)}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={galleryUrls[0]} alt={tour.tourName} />
                          <span className="td-zoom"><i className="bi bi-arrows-angle-expand" /></span>
                        </button>
                      ) : (
                        <div className="td-main-img" style={{ cursor: 'default' }}><span className="td-noimg"><i className="bi bi-image" /></span></div>
                      )}
                      <FavButton tourId={tour.tourId} />
                    </div>
                  </div>

                  <section className="td-section" id="sec-schedules">
                    <h2>Lịch khởi hành</h2>
                    {schedErr ? (
                      <div className="td-empty"><i className="bi bi-wifi-off" />Không tải được lịch khởi hành. Vui lòng tải lại trang.</div>
                    ) : !schedules.length ? (
                      <div className="td-empty"><i className="bi bi-calendar-x" />Tour hiện chưa có lịch khởi hành.
                        Gọi <a href="tel:+84123456789">+84 123 456 789</a> để được báo khi có lịch mới.</div>
                    ) : (
                      <>
                        <div className="td-months" role="tablist" aria-label="Tháng khởi hành">
                          {months.map(mk => {
                            const [y, mm] = mk.split('-');
                            return (
                              <button key={mk} type="button" className={cx('td-month', mk === activeMonth && 'active')} role="tab"
                                aria-selected={mk === activeMonth} onClick={() => setActiveMonth(mk)}>
                                Tháng {Number(mm)}<br />{y}
                              </button>
                            );
                          })}
                        </div>
                        <div>
                          {schedules.filter(s => monthKey(s.departureDate) === activeMonth).map(s => {
                            const full = s.status === 'FULL' || s.availableSlots <= 0;
                            const on = selected?.scheduleId === s.scheduleId;
                            const from = tour.departureLocation || '', to = tour.locationName || '';
                            const pick = () => { if (!full && !on) selectSchedule(s); };
                            const leg = (label: string, iso: string | undefined, a: string, b: string) => (
                              <div>
                                <div className="td-leg-top">
                                  <span>{label}: <b>{iso ? shortVnDate(iso) : '—'}</b></span>
                                  {s.transport && <span className="td-leg-transport"><i className={`bi ${transportIcon(s.transport)}`} />{s.transport}</span>}
                                </div>
                                <div className="td-leg-line" />
                                <div className="td-leg-places"><span>{a}</span><span>{b}</span></div>
                              </div>
                            );
                            const fare = (name: string, note: string, price?: number) => (
                              <div className="td-fare-row"><div><b>{name}</b>{note && <small>({note})</small>}</div><strong>{money(price)}</strong></div>
                            );
                            return (
                              <div key={s.scheduleId} className={cx('td-sched', on && 'is-selected', full && 'is-full')} data-date={s.departureDate}>
                                <div className="td-sched-row" role={full || on ? undefined : 'button'} tabIndex={full || on ? undefined : 0}
                                  aria-label={`${full ? 'Hết chỗ' : on ? 'Đang chọn' : 'Chọn'} ngày ${longDate(s.departureDate)}`}
                                  onClick={pick} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } }}>
                                  <span className="td-sched-date">{longDate(s.departureDate)}</span>
                                  <span className="td-sched-code"><i className="bi bi-upc-scan" />{s.scheduleCode}</span>
                                  <span className="td-sched-price">{money(s.adultPrice)}</span>
                                  <span className="td-choose">{full ? 'Hết chỗ' : on ? 'Đang chọn' : 'Chọn'}</span>
                                </div>
                                <div className="td-sched-detail">
                                  <div className="td-detail-title">Phương tiện di chuyển</div>
                                  <div className="td-detail-grid">
                                    {leg('Ngày đi', s.departureDate, from, to)}
                                    {leg('Ngày về', s.returnDate, to, from)}
                                  </div>
                                  <div className="td-detail-sep" />
                                  <div className="td-detail-title">Giá chuyến đi</div>
                                  <div className="td-detail-grid">
                                    <div>
                                      {fare('Người lớn', 'Từ 12 tuổi trở lên', s.adultPrice)}
                                      {fare('Trẻ em', 'Từ 5 đến 11 tuổi', s.childPrice)}
                                    </div>
                                    <div>
                                      {fare('Trẻ nhỏ', 'Từ 2 đến 4 tuổi', s.toddlerPrice)}
                                      {fare('Phụ thu phòng đơn', '', s.singleRoomSupplement)}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </>
                    )}
                  </section>

                  <section className="td-section" id="sec-facts">
                    <h2>Thông tin thêm về chuyến đi</h2>
                    <div className="td-facts">
                      {facts.map(([icon, title, text]) => (
                        <div key={title} className="td-fact"><h3><i className={`bi ${icon}`} />{title}</h3><p>{text}</p></div>
                      ))}
                    </div>
                  </section>

                  {hasDesc && (
                    <section className="td-section" id="sec-intro">
                      <h2>Giới thiệu chương trình</h2>
                      <div className="td-box">
                        <div ref={descRef} className={cx('td-desc', descCollapsible && descCollapsed && 'is-collapsed')}
                          dangerouslySetInnerHTML={{ __html: tour.description!.trim() }} />
                        {descCollapsible && (
                          <button type="button" className="td-toggle" onClick={() => {
                            setDescCollapsed(c => !c);
                            if (!descCollapsed) scrollTo('sec-intro');
                          }}>
                            {descCollapsed ? <>Xem thêm <i className="bi bi-chevron-down" /></> : <>Thu gọn <i className="bi bi-chevron-up" /></>}
                          </button>
                        )}
                      </div>
                    </section>
                  )}

                  {days.length > 0 && (
                    <section className="td-section" id="sec-itinerary">
                      <h2>Lịch trình</h2>
                      <div className="td-days" onClick={toggleDay}>
                        {days.map(d => (
                          <div key={d.dayNumber} className="td-day">
                            <button type="button" className="td-day-head" aria-expanded="false">
                              <b><span>Ngày {d.dayNumber}:</span> {d.title}</b><i className="bi bi-chevron-right" />
                            </button>
                            {d.description
                              ? <div className="td-day-body" dangerouslySetInnerHTML={{ __html: d.description }} />
                              : <div className="td-day-body"><em className="text-muted">Đang cập nhật nội dung.</em></div>}
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  <section className="td-section" id="sec-notes">
                    <h2>Những thông tin cần lưu ý</h2>
                    <div className="td-days td-acc" onClick={toggleDay}><TourNotes /></div>
                  </section>

                  {rvOk && (
                    <section className="td-section" id="sec-reviews">
                      <h2>Đánh giá của khách hàng</h2>
                      <div className="td-box">
                        {sum && (
                          <div>
                            <div className="td-rv-title">Tổng quan</div>
                            <div className="td-rv-score">
                              <span className="td-rv-avg">{sum.totalReviews ? sum.averageRating.toFixed(1) : '0'}</span><Stars n={sum.averageRating} />
                            </div>
                            <div className="td-rv-total">({sum.totalReviews} đánh giá)</div>
                            <div className="td-rv-bars">
                              {[5, 4, 3, 2, 1].map(star => {
                                const n = sum.ratingCounts[star] || 0;
                                return (
                                  <div key={star} className="td-rv-bar">
                                    <Stars n={star} />
                                    <span className="track"><span className="fill" style={{ width: `${(n / maxCount) * 100}%` }} /></span>
                                    <span className="cnt">{n}</span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                        <div className="td-rv-filter">
                          <div className="td-rv-title">Lọc theo</div>
                          <div className="td-rv-chips" role="tablist" aria-label="Lọc đánh giá theo số sao">
                            {[0, 5, 4, 3, 2, 1].map(star => {
                              const on = (rvRating ?? 0) === star;
                              return (
                                <button key={star} type="button" className={cx('td-rv-chip', on && 'active')} role="tab" aria-selected={on}
                                  onClick={() => { if (!on) setRvRating(star || null); }}>
                                  {star ? `${star} sao` : 'Tất cả'}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                        <div>
                          {reviews === null ? (
                            <div className="td-rv-empty"><div className="spinner-border text-secondary" /></div>
                          ) : reviews === 'error' ? (
                            <div className="td-rv-empty"><i className="bi bi-wifi-off" />Không tải được đánh giá.</div>
                          ) : !reviews.length ? (
                            rvRating
                              ? <div className="td-rv-empty"><i className="bi bi-chat-square" />Chưa có đánh giá {rvRating} sao.</div>
                              : <div className="td-rv-empty"><i className="bi bi-chat-square-heart" />Tour chưa có đánh giá nào.</div>
                          ) : reviews.map((r, i) => (
                            <div key={r.reviewId ?? i} className="td-rv-item">
                              <ReviewAvatar url={r.reviewerAvatar} />
                              <div className="td-rv-body">
                                <div className="td-rv-name">{r.reviewerName}</div>
                                <Stars n={r.rating} />
                                <div className="td-rv-time">{reviewTime(r.createdAt)}</div>
                                <div className={cx('td-rv-text', !r.comment && 'empty')}>{r.comment || 'Khách không để lại bình luận.'}</div>
                                {r.adminResponse && (
                                  <div className="td-rv-reply">
                                    <div className="td-rv-reply-title">Phản Hồi Của VietTrip</div>
                                    <div className="td-rv-reply-text">{r.adminResponse}</div>
                                  </div>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                        {Array.isArray(reviews) && rvPage.next < rvPage.total && (
                          <button type="button" className="td-rv-more" disabled={rvLoading} onClick={() => fetchReviews(false, rvPage.next, rvRating)}>
                            Xem thêm đánh giá
                          </button>
                        )}
                      </div>
                    </section>
                  )}
                </div>

                <aside className="col-lg-4">
                  <div className="td-side">
                    {!selected ? (
                      <div className="td-price-card">
                        <div className="td-kv"><span><i className="bi bi-upc-scan" />Mã tour:</span><b>{tour.tourCode}</b></div>
                        <div className="td-kv"><span><i className="bi bi-clock" />Thời gian:</span><b>{durationText(tour.duration)}</b></div>
                        <div className="td-price-row">
                          <div className="td-price"><small>Giá từ:</small><strong>{money(minPrice)}</strong></div>
                          <button type="button" className="td-btn-pick" onClick={() => scrollTo('sec-schedules')}>Chọn ngày</button>
                        </div>
                      </div>
                    ) : (
                      <div className="td-price-card">
                        <div className="td-picked-head">
                          <div className="td-price"><small>Giá:</small><strong>{money(selected.adultPrice)}</strong></div>
                          <button type="button" className="td-picked-date" title="Bỏ chọn ngày này"
                            onClick={() => { selectSchedule(null); scrollTo('sec-schedules'); }}>
                            <span>{longDate(selected.departureDate)}</span><i className="bi bi-pencil" />
                          </button>
                        </div>
                        <div className="td-kv"><span><i className="bi bi-upc-scan" />Mã khởi hành:</span><b>{selected.scheduleCode}</b></div>
                        <div className="td-kv"><span><i className="bi bi-geo-alt" />Khởi hành:</span><b>{tour.departureLocation}</b></div>
                        <div className="td-kv"><span><i className="bi bi-clock" />Thời gian:</span><b>{durationText(tour.duration)}</b></div>
                        <div className="td-kv"><span><i className="bi bi-people" />Số chỗ còn:</span><b>Còn {selected.availableSlots} chỗ</b></div>
                        {/* trang đặt tour tự kiểm tra đăng nhập */}
                        <button type="button" className="td-btn-pick td-btn-book" id="tdBook"
                          onClick={() => router.push(`/booking?tourId=${tourId}&scheduleId=${selected.scheduleId}`)}>Đặt ngay</button>
                      </div>
                    )}
                  </div>
                </aside>
              </div>

              {others.length > 0 && (
                <section className="td-section" id="sec-others">
                  <h2>Các chương trình khác</h2>
                  <div className="td-others">{others.map(t => <TourCard key={t.tourId} t={t} />)}</div>
                </section>
              )}
            </div>
          )}
        </div>
      </main>
      {lightbox && <Lightbox urls={galleryUrls} onClose={() => setLightbox(false)} />}
    </>
  );
}
