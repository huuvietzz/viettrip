'use client';
/**
 * Danh sách tour (chuyển từ user/tours.html)
 *   GET /api/public/tours                       → Page<TourCardResponse>
 *   GET /api/public/tours/departure-calendar    → { days: [{ date, tourCount }], totalUpcomingSchedules }
 *   GET /api/public/tours/departure-locations   → List<String>
 *   GET /api/public/locations                   → List<LocationResponse>
 * Nhận ?departure=Hà Nội&locationId=3&date=2026-11-20 từ trang chủ / trang điểm đến.
 */

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import '@/styles/pages/user-tours.css';
import BodyClass from '@/components/common/BodyClass';
import TourCard, { type TourCardData } from '@/components/site/TourCard';
import { BarSelect, DatePickerDD, useDD } from '@/components/site/SearchControls';
import { getData } from '@/lib/api';
import { TOUR_CLASS_LABELS, cx, fmtMoney, parseIso, removeAccents, toIso } from '@/lib/format';

interface Location { locationId: number; locationName: string; imageUrl?: string }

/* Thanh kéo mức giá: 1 triệu → 100 triệu, mỗi nấc 500.000 ₫ */
const PRICE_MIN = 1000000, PRICE_MAX = 100000000, PRICE_STEP = 500000;
const PAGE_SIZE = 9;   // 3 hàng x 3 thẻ
const VIEW_KEY = 'viettrip.tourView';
const SORTS = [
  { value: 'price_desc', label: 'Giá từ cao đến thấp' },
  { value: 'price_asc', label: 'Giá từ thấp đến cao' },
  { value: 'departure', label: 'Ngày khởi hành gần nhất' },
];

interface Filters {
  departure: string;          // departureLocation: khớp chính xác Tour.departureLocation
  destinations: string[];     // locationIds
  date: string;               // departureDate "yyyy-mm-dd"
  classes: string[];          // tourClasses
  minPrice: number;
  maxPrice: number;
}
const EMPTY: Filters = { departure: '', destinations: [], date: '', classes: [], minPrice: PRICE_MIN, maxPrice: PRICE_MAX };

/** Spring Page: mặc định { content, totalElements, last } hoặc VIA_DTO { content, page: {...} } */
function readPage(data: { content?: TourCardData[]; totalElements?: number; last?: boolean; page?: { number: number; totalPages: number; totalElements: number } }) {
  const meta = data.page;
  return {
    content: data.content || [],
    total: meta ? meta.totalElements : data.totalElements || 0,
    last: meta ? meta.number + 1 >= meta.totalPages : !!data.last,
  };
}

/** Tham số lọc dùng chung cho danh sách tour và lịch */
function filterParams(f: Filters) {
  const p = new URLSearchParams();
  if (f.departure) p.set('departureLocation', f.departure);
  if (f.destinations.length) p.set('locationIds', f.destinations.join(','));
  if (f.date) p.set('departureDate', f.date);
  if (f.classes.length) p.set('tourClasses', f.classes.join(','));
  // Nút kéo ở đầu mút = không giới hạn phía đó → không gửi
  if (f.minPrice > PRICE_MIN) p.set('minPrice', String(f.minPrice));
  if (f.maxPrice < PRICE_MAX) p.set('maxPrice', String(f.maxPrice));
  return p;
}

const todayDate = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };

/** Đọc filter từ URL (chỉ nhận ngày sau hôm nay) */
function filtersFromUrl(q: URLSearchParams): Filters {
  const f: Filters = { ...EMPTY, departure: q.get('departure') || '' };
  const locId = q.get('locationId');
  if (locId && /^\d+$/.test(locId)) f.destinations = [locId];
  const date = q.get('date');
  if (date && /^\d{4}-\d{2}-\d{2}$/.test(date) && date > toIso(todayDate())) f.date = date;
  return f;
}

export default function ToursView() {
  const sp = useSearchParams();
  const [filters, setFilters] = useState<Filters>(() => filtersFromUrl(new URLSearchParams(sp.toString())));
  const [sort, setSort] = useState('departure');
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [calMonth, setCalMonth] = useState(() => {
    const d = filters.date ? parseIso(filters.date) : todayDate();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  // Thanh tìm kiếm: giá trị đang nhập, chỉ áp dụng khi bấm "Tìm kiếm"
  const [sb, setSb] = useState({ departure: filters.departure, destination: filters.destinations[0] || '', date: filters.date });

  // Giá đang kéo (chưa lọc cho tới khi dừng tay 0,4 giây)
  const [price, setPrice] = useState({ min: PRICE_MIN, max: PRICE_MAX });

  const [departures, setDepartures] = useState<string[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [destSearch, setDestSearch] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);

  // Danh sách tour đã tải, cộng dồn qua các lần "Xem thêm"
  const [tours, setTours] = useState<TourCardData[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [last, setLast] = useState(true);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState<'none' | 'reset' | 'more'>('none');
  const pageRef = useRef(0);
  const seqRef = useRef(0);   // bấm lọc liên tục → kết quả về không phải lần mới nhất thì bỏ

  // Lịch "Ngày khởi hành"
  const [calCounts, setCalCounts] = useState<Record<string, number>>({});
  const [calTotal, setCalTotal] = useState<number | null>(null);
  const [calLoading, setCalLoading] = useState(false);
  const calSeq = useRef(0);

  const destDD = useDD();
  const sortDD = useDD();

  // Kiểu hiển thị lưới / danh sách: nhớ trong trình duyệt
  useEffect(() => {
    try { const v = localStorage.getItem(VIEW_KEY); if (v === 'list' || v === 'grid') setView(v); } catch { /* dùng lưới */ }
  }, []);
  function changeView(v: 'grid' | 'list') {
    setView(v);
    try { localStorage.setItem(VIEW_KEY, v); } catch { /* không lưu được thì thôi */ }
  }

  // Dropdown điểm khởi hành + điểm đến
  useEffect(() => {
    getData<string[]>('/api/public/tours/departure-locations').then(d => setDepartures(d || [])).catch(console.error);
    getData<Location[]>('/api/public/locations')
      .then(l => setLocations((l || []).slice().sort((a, b) => a.locationName.localeCompare(b.locationName, 'vi'))))
      .catch(console.error);
  }, []);

  const loadTours = useCallback(async (reset: boolean) => {
    const seq = ++seqRef.current;
    if (reset) { pageRef.current = 0; setTotal(null); }
    setLoading(true);
    setFailed('none');
    const p = filterParams(filters);
    p.set('sort', sort);
    p.set('page', String(pageRef.current));
    p.set('size', String(PAGE_SIZE));
    try {
      const page = readPage(await getData('/api/public/tours?' + p));
      if (seq !== seqRef.current) return;
      setTours(prev => {
        const base = reset ? [] : prev;
        // Giữa 2 lần "Xem thêm" admin thêm / ẩn tour → trang sau có thể lặp tour đã hiện → bỏ trùng
        const shown = new Set(base.map(t => t.tourId));
        return [...base, ...page.content.filter(t => !shown.has(t.tourId))];
      });
      setTotal(page.total);
      setLast(page.last);
      pageRef.current++;
    } catch (e) {
      if (seq !== seqRef.current) return;
      console.error(e);
      if (reset) { setTours([]); setLast(true); setTotal(0); setFailed('reset'); }
      else setFailed('more');   // giữ các thẻ đã có, nút đổi thành "Thử lại"
    } finally {
      if (seq === seqRef.current) setLoading(false);
    }
  }, [filters, sort]);

  // Đổi bộ lọc / sắp xếp → tải lại từ trang đầu
  useEffect(() => { loadTours(true); }, [loadTours]);

  // Lịch: days = số tour mỗi ngày (BE bỏ qua ngày đang chọn), totalUpcomingSchedules = dòng "N lịch khởi hành sắp tới"
  useEffect(() => {
    const seq = ++calSeq.current;
    const p = filterParams(filters);
    p.set('year', String(calMonth.getFullYear()));
    p.set('month', String(calMonth.getMonth() + 1));
    setCalLoading(true);
    getData<{ days?: { date: string; tourCount: number }[]; totalUpcomingSchedules: number }>('/api/public/tours/departure-calendar?' + p)
      .then(data => {
        if (seq !== calSeq.current) return;
        const counts: Record<string, number> = {};
        (data.days || []).forEach(d => { counts[d.date] = d.tourCount; });
        setCalCounts(counts);
        setCalTotal(data.totalUpcomingSchedules);
      })
      .catch(e => { if (seq === calSeq.current) { console.error(e); setCalCounts({}); setCalTotal(null); } })
      .finally(() => { if (seq === calSeq.current) setCalLoading(false); });
  }, [filters, calMonth]);

  // Điện thoại / máy tính bảng: bộ lọc mở thành tấm che toàn màn hình → khoá cuộn trang phía sau
  useEffect(() => {
    const lock = filterOpen && window.matchMedia('(max-width: 991.98px)').matches;
    document.body.classList.toggle('tl-sheet-lock', lock);
    return () => document.body.classList.remove('tl-sheet-lock');
  }, [filterOpen]);
  const activeFilterCount = (filters.departure ? 1 : 0) + filters.destinations.length + (filters.date ? 1 : 0)
    + filters.classes.length + (filters.minPrice > PRICE_MIN || filters.maxPrice < PRICE_MAX ? 1 : 0);

  /** Bộ lọc bên trái đổi → đồng bộ thanh tìm kiếm */
  function applyFilters(next: Filters) {
    setFilters(next);
    setSb({
      departure: next.departure,
      destination: next.destinations.length > 1 ? '__multi' : next.destinations[0] || '',
      date: next.date,
    });
  }

  function pickDate(iso: string) {
    applyFilters({ ...filters, date: filters.date === iso ? '' : iso });   // bấm lại ngày đang chọn → bỏ chọn
  }

  function resetFilters() {
    setDestSearch('');
    setPrice({ min: PRICE_MIN, max: PRICE_MAX });
    const t = todayDate();
    setCalMonth(new Date(t.getFullYear(), t.getMonth(), 1));
    applyFilters({ ...EMPTY });
  }

  function onSearch(e: FormEvent) {
    e.preventDefault();
    // "N điểm đến" → giữ nguyên lựa chọn bên trái
    const destinations = sb.destination === '__multi' ? filters.destinations : sb.destination ? [sb.destination] : [];
    if (sb.date) { const d = parseIso(sb.date); setCalMonth(new Date(d.getFullYear(), d.getMonth(), 1)); }
    applyFilters({ ...filters, departure: sb.departure, destinations, date: sb.date });
    document.querySelector('.tl-result-bar')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // Kéo giá: dừng tay 0,4 giây mới lọc
  useEffect(() => {
    if (price.min === filters.minPrice && price.max === filters.maxPrice) return;
    const t = setTimeout(() => setFilters(f => ({ ...f, minPrice: price.min, maxPrice: price.max })), 400);
    return () => clearTimeout(t);
  }, [price, filters.minPrice, filters.maxPrice]);

  /* ===== Ghim thanh tìm kiếm khi cuộn (chỉ màn ≥ 768px) ===== */
  const slotRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [pinned, setPinned] = useState<{ on: boolean; h: number }>({ on: false, h: 0 });
  useEffect(() => {
    const wide = window.matchMedia('(min-width: 768px)');
    function update() {
      const slot = slotRef.current, form = formRef.current;
      if (!slot || !form) return;
      const headerH = document.getElementById('header')?.offsetHeight || 0;
      const pin = wide.matches && slot.getBoundingClientRect().top <= headerH;
      setPinned(p => (p.on === pin ? p : { on: pin, h: pin ? form.offsetHeight : 0 }));   // đo TRƯỚC khi đổi sang fixed
    }
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
    return () => { window.removeEventListener('scroll', update); window.removeEventListener('resize', update); };
  }, []);
  useEffect(() => {
    document.body.classList.toggle('tl-search-pinned', pinned.on);
    return () => document.body.classList.remove('tl-search-pinned');
  }, [pinned.on]);

  /* ===== Hiển thị ===== */
  const today = todayDate();
  const todayIso = toIso(today);
  const y = calMonth.getFullYear(), m = calMonth.getMonth();
  const lead = (new Date(y, m, 1).getDay() + 6) % 7;
  const nDays = new Date(y, m + 1, 0).getDate();

  const nameOf = (id: string) => locations.find(l => String(l.locationId) === id)?.locationName || '';
  const chosen = filters.destinations.map(nameOf).filter(Boolean);
  const nq = removeAccents(destSearch.trim());
  const destItems = locations.filter(l => !nq || removeAccents(l.locationName).includes(nq));
  const pct = (v: number) => (v - PRICE_MIN) / (PRICE_MAX - PRICE_MIN) * 100;

  const depOptions = [{ value: '', label: 'Tất cả' },
    ...(filters.departure && !departures.includes(filters.departure) ? [...departures, filters.departure] : departures).map(v => ({ value: v, label: v }))];
  const destOptions = [{ value: '', label: 'Tất cả' },
    ...locations.map(l => ({ value: String(l.locationId), label: l.locationName, img: l.imageUrl })),
    ...(filters.destinations.length > 1 ? [{ value: '__multi', label: `${filters.destinations.length} điểm đến` }] : [])];

  const col = view === 'list' ? 'col-12' : 'col-xl-4 col-md-6';
  const showSkeleton = loading && total === null;
  const sortLabel = SORTS.find(s => s.value === sort)?.label;

  return (
    <main className="main">
      <BodyClass name="tours-page pg-user-tours" />
      <div className="page-title dark-background" style={{ backgroundImage: 'url(/assets/img/travel/hero-ha-long.webp)' }}>
        <div className="container position-relative">
          <h1>Danh Sách Tour</h1>
          <nav className="breadcrumbs">
            <ol>
              <li><Link href="/">Trang chủ</Link></li>
              <li className="current">Tours</li>
            </ol>
          </nav>
        </div>
      </div>

      <section className="tours-list-page">
        <div className="tl-wrap">
          <div className="row g-4">
            <aside className="col-lg-3">
              <button className="tl-filter-toggle d-lg-none mb-3" type="button" aria-expanded={filterOpen} onClick={() => setFilterOpen(o => !o)}>
                <span><i className="bi bi-sliders me-2" />Bộ lọc</span>
                <i className="bi bi-chevron-down" />
              </button>
              {filterOpen && <div className="tl-sheet-backdrop d-lg-none" onClick={() => setFilterOpen(false)} />}
              <div className={cx('collapse d-lg-block tl-sheet', filterOpen && 'show')}>
                <div className="tl-filter">
                  <div className="tl-filter-head">
                    <h5><i className="bi bi-sliders me-2" />Bộ lọc</h5>
                    <button type="button" className="tl-link-btn" onClick={resetFilters}>Đặt lại</button>
                    <button type="button" className="tl-sheet-close d-lg-none" aria-label="Đóng bộ lọc" onClick={() => setFilterOpen(false)}><i className="bi bi-x-lg" /></button>
                  </div>

                  <div className="tl-filter-section">
                    <div className="tl-filter-title">Ngày khởi hành</div>
                    <div className="tl-cal-nav">
                      <button type="button" aria-label="Tháng trước" disabled={y === today.getFullYear() && m === today.getMonth()}
                        onClick={() => setCalMonth(new Date(y, m - 1, 1))}><i className="bi bi-chevron-left" /></button>
                      <span>Tháng {m + 1} / {y}</span>
                      <button type="button" aria-label="Tháng sau" onClick={() => setCalMonth(new Date(y, m + 1, 1))}>
                        <i className="bi bi-chevron-right" /></button>
                    </div>
                    <div className={cx('tl-cal-grid', calLoading && 'is-loading')}>
                      {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((w, i) => <div key={w} className={cx('tl-cal-wd', i === 6 && 'sun')}>{w}</div>)}
                      {Array.from({ length: lead }, (_, i) => <div key={'e' + i} />)}
                      {Array.from({ length: nDays }, (_, i) => {
                        const d = i + 1;
                        const iso = toIso(new Date(y, m, d));
                        const count = calCounts[iso] || 0;
                        const selected = iso === filters.date;
                        const isToday = iso === todayIso;
                        return (
                          <button key={iso} type="button" disabled={!count && !selected} onClick={() => pickDate(iso)}
                            className={cx('tl-cal-day', new Date(y, m, d).getDay() === 0 && 'sun', selected && 'selected', isToday && 'today')}
                            aria-label={`Ngày ${d}${isToday ? ' (hôm nay)' : ''}, ${count ? `${count} tour` : 'không có tour'}`}>
                            <b>{d}</b>{count ? <small>{count} tour</small> : <small className="none">-</small>}
                          </button>
                        );
                      })}
                    </div>
                    <div className="tl-hint"><i className="bi bi-info-circle me-1" />Chọn ngày để lọc tour khởi hành</div>
                  </div>

                  <div className="tl-filter-section">
                    <div className="tl-filter-title">Điểm đến</div>
                    <div ref={destDD.rootRef} className={cx('tl-dd', destDD.open && 'open')}>
                      <button type="button" className="tl-dd-toggle" aria-expanded={destDD.open} onClick={() => destDD.setOpen(!destDD.open)}>
                        <span className={cx('tl-dd-label', !chosen.length && 'is-placeholder')}>{chosen.length ? chosen.join(', ') : 'Chọn điểm đến'}</span>
                        <i className="bi bi-chevron-down" />
                      </button>
                      <div className="tl-dd-panel">
                        <label className="tl-dd-search">
                          <i className="bi bi-search" />
                          <input type="text" placeholder="Tìm kiếm" autoComplete="off" aria-label="Tìm điểm đến"
                            value={destSearch} onChange={e => setDestSearch(e.target.value)} />
                        </label>
                        <div className="tl-dd-options">
                          {destItems.length ? destItems.map(l => {
                            const id = String(l.locationId);
                            return (
                              <label key={id} className="tl-check">
                                <input type="checkbox" value={id} checked={filters.destinations.includes(id)}
                                  onChange={e => applyFilters({
                                    ...filters,
                                    destinations: e.target.checked ? [...filters.destinations, id] : filters.destinations.filter(x => x !== id),
                                  })} />
                                {' '}{l.locationName}
                              </label>
                            );
                          }) : <div className="tl-dd-empty">Không tìm thấy điểm đến</div>}
                        </div>
                        <div className={cx('tl-dd-foot', !chosen.length && 'd-none')}>
                          <button type="button" className="tl-link-btn" onClick={() => applyFilters({ ...filters, destinations: [] })}>Bỏ chọn</button>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="tl-filter-section">
                    <div className="tl-filter-title">Dòng tour</div>
                    <div>
                      {Object.entries(TOUR_CLASS_LABELS).map(([key, label]) => (
                        <label key={key} className="tl-check">
                          <input type="checkbox" value={key} checked={filters.classes.includes(key)}
                            onChange={e => applyFilters({
                              ...filters,
                              classes: e.target.checked ? [...filters.classes, key] : filters.classes.filter(x => x !== key),
                            })} />
                          {' '}Tour {label.toLowerCase()}
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="tl-filter-section">
                    <div className="tl-filter-title">Mức giá</div>
                    <div className="tl-range">
                      <div className="tl-range-track">
                        <div className="tl-range-fill" style={{ left: pct(price.min) + '%', right: (100 - pct(price.max)) + '%' }} />
                      </div>
                      <input type="range" aria-label="Giá thấp nhất" min={PRICE_MIN} max={PRICE_MAX} step={PRICE_STEP} value={price.min}
                        style={{ zIndex: price.min >= PRICE_MAX - PRICE_STEP ? 2 : 1 }}
                        onChange={e => setPrice(p => ({ ...p, min: Math.min(Number(e.target.value), p.max - PRICE_STEP) }))} />
                      <input type="range" aria-label="Giá cao nhất" min={PRICE_MIN} max={PRICE_MAX} step={PRICE_STEP} value={price.max}
                        onChange={e => setPrice(p => ({ ...p, max: Math.max(Number(e.target.value), p.min + PRICE_STEP) }))} />
                    </div>
                    <div className="tl-range-values">
                      <span>{fmtMoney(price.min)}</span>
                      <span>{fmtMoney(price.max)}</span>
                    </div>
                  </div>
                </div>
                <div className="tl-sheet-foot d-lg-none">
                  <button type="button" onClick={() => setFilterOpen(false)}>
                    {total === null ? 'Xem kết quả' : `Xem ${total} chương trình tour`}
                  </button>
                </div>
              </div>
            </aside>

            <div className="col-lg-9">
              <div ref={slotRef} style={{ minHeight: pinned.on ? pinned.h : undefined }}>
                <form ref={formRef} className={cx('tl-search', pinned.on && 'is-pinned')} autoComplete="off" onSubmit={onSearch}>
                  <div className="tl-search-field">
                    <div className="tl-search-icon"><i className="bi bi-geo-alt" /></div>
                    <div className="flex-grow-1" style={{ minWidth: 0 }}>
                      <label htmlFor="sbDepartureBtn">Điểm khởi hành</label>
                      <BarSelect id="sbDeparture" value={sb.departure} options={depOptions} onChange={v => setSb(s => ({ ...s, departure: v }))} />
                    </div>
                  </div>
                  <div className="tl-search-field">
                    <div className="tl-search-icon"><i className="bi bi-pin-map" /></div>
                    <div className="flex-grow-1" style={{ minWidth: 0 }}>
                      <label htmlFor="sbDestinationBtn">Điểm đến</label>
                      <BarSelect id="sbDestination" value={sb.destination} options={destOptions} search images heading="Điểm đến"
                        onChange={v => setSb(s => ({ ...s, destination: v }))} />
                    </div>
                  </div>
                  <div className="tl-search-field">
                    <div className="tl-search-icon"><i className="bi bi-calendar3" /></div>
                    <div className="flex-grow-1" style={{ minWidth: 0 }}>
                      <label htmlFor="sbDateBtn">Ngày đi</label>
                      <DatePickerDD id="sbDateBtn" value={sb.date} onChange={v => setSb(s => ({ ...s, date: v }))} />
                    </div>
                  </div>
                  <button type="submit" className="tl-search-btn"><i className="bi bi-search me-2" />Tìm kiếm</button>
                </form>
              </div>

              <div className="tl-result-bar">
                <div>
                  <h2>Kết quả: <span>{total === null ? '…' : total}</span> chương trình tour</h2>
                  <p>{calTotal != null ? `${calTotal} lịch khởi hành sắp tới` : ''}</p>
                </div>
                <div className="tl-sort">
                  <button type="button" className="tl-filter-btn-m d-lg-none" onClick={() => setFilterOpen(true)}>
                    <i className="bi bi-sliders" />Lọc{activeFilterCount > 0 && <span className="tl-filter-badge">{activeFilterCount}</span>}
                  </button>
                  <span id="sortTitle">Sắp xếp theo:</span>
                  <div ref={sortDD.rootRef} className={cx('tl-dd', sortDD.open && 'open')}>
                    <button type="button" className="tl-dd-toggle" aria-haspopup="listbox" aria-expanded={sortDD.open}
                      onClick={() => sortDD.setOpen(!sortDD.open)}>
                      <span className="tl-dd-label">{sortLabel}</span><i className="bi bi-chevron-down" />
                    </button>
                    <ul className="tl-dd-menu" role="listbox" aria-labelledby="sortTitle">
                      {SORTS.map(s => (
                        <li key={s.value} role="option" tabIndex={0} className={s.value === sort ? 'active' : ''} aria-selected={s.value === sort}
                          onClick={() => { setSort(s.value); sortDD.setOpen(false); }}
                          onKeyDown={e => {
                            const li = e.currentTarget;
                            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSort(s.value); sortDD.setOpen(false); }
                            if (e.key === 'ArrowDown') { e.preventDefault(); (li.nextElementSibling as HTMLElement)?.focus(); }
                            if (e.key === 'ArrowUp') { e.preventDefault(); (li.previousElementSibling as HTMLElement)?.focus(); }
                          }}>{s.label}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="tl-view d-none d-md-flex" role="group" aria-label="Kiểu hiển thị">
                    <button type="button" className={cx('tl-view-btn', view === 'grid' && 'active')} title="Dạng lưới" aria-pressed={view === 'grid'} onClick={() => changeView('grid')}>
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <rect x="3" y="3" width="7.5" height="7.5" rx="2" /><rect x="13.5" y="3" width="7.5" height="7.5" rx="2" />
                        <rect x="3" y="13.5" width="7.5" height="7.5" rx="2" /><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2" />
                      </svg>
                    </button>
                    <button type="button" className={cx('tl-view-btn', view === 'list' && 'active')} title="Dạng danh sách" aria-pressed={view === 'list'} onClick={() => changeView('list')}>
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <rect x="3" y="3.5" width="18" height="4" rx="2" /><rect x="3" y="10" width="18" height="4" rx="2" /><rect x="3" y="16.5" width="18" height="4" rx="2" />
                      </svg>
                    </button>
                  </div>
                </div>
              </div>

              <div className="row g-4">
                {showSkeleton ? Array.from({ length: view === 'list' ? 3 : 6 }, (_, i) => (
                  <div key={i} className={col}><div className={view === 'list' ? 'tl-skel tl-skel--list' : 'tl-skel'} /></div>
                )) : failed === 'reset' ? (
                  <div className="col-12">
                    <div className="tl-empty">
                      <i className="bi bi-wifi-off" />Không tải được danh sách tour. Vui lòng thử lại.
                      <div className="mt-3"><button type="button" className="tl-more-btn" onClick={() => loadTours(true)}>Thử lại</button></div>
                    </div>
                  </div>
                ) : !tours.length ? (
                  <div className="col-12">
                    <div className="tl-empty">
                      <i className="bi bi-compass" />Không tìm thấy tour phù hợp.
                      <div className="mt-3"><button type="button" className="tl-more-btn" onClick={resetFilters}>Đặt lại bộ lọc</button></div>
                    </div>
                  </div>
                ) : tours.map(t => (
                  <div key={t.tourId} className={col}><TourCard t={t} view={view} selectedDate={filters.date} /></div>
                ))}
              </div>
              {tours.length > 0 && !(last && !loading) && (
                <div className="text-center mt-4">
                  <button type="button" className="tl-more-btn" disabled={loading} onClick={() => { if (!loading) loadTours(false); }}>
                    {loading ? 'Đang tải...' : failed === 'more' ? 'Tải lỗi, bấm để thử lại' : 'Xem thêm'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
