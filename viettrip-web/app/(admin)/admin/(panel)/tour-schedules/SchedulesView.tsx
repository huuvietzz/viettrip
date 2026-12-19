'use client';
/**
 * Lịch khởi hành — /api/admin/schedules  (/admin/tour-schedules[?tourId=5] → cố định 1 tour)
 *   GET ?page&size&sortBy&sortDir&keyword&tourId&status&upcomingOnly&fromDate&toDate · GET /{id}
 *   POST · PUT /{id} · PATCH /{id}/cancel · PATCH /{id}/reopen · DELETE /{id} (chỉ khi chưa có booking)
 */

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import '@/styles/pages/admin-tour-schedules.css';
import BodyClass from '@/components/common/BodyClass';
import Modal from '@/components/common/Modal';
import Swal, { confirmBox, toastErr, toastOk } from '@/components/common/swal';
import { ActiveFilterBar, FilterButton, MoneyInput, Pagination, SearchSelect, SortTh, TableLoading, apiErrorText, nextSort, readPageInfo, useDebounced, type Opt, type PageInfo, type SortState } from '@/components/admin/ui';
import { adminGet, adminRequest } from '@/lib/adminAuth';
import { cx, fmtDate, parseIso, toIso } from '@/lib/format';

const API = '/api/admin/schedules';
const TOUR_API = '/api/admin/tours';

const STATUS_META: Record<string, { text: string; cls: string }> = {
  AVAILABLE: { text: 'Còn chỗ', cls: 'st-available' },
  FULL: { text: 'Hết chỗ', cls: 'st-full' },
  CANCELLED: { text: 'Đã huỷ', cls: 'st-cancelled' },
  DEPARTED: { text: 'Đã khởi hành', cls: 'st-departed' },   // đang trong chuyến: ngày đi ≤ hôm nay ≤ ngày về
  FINISHED: { text: 'Đã kết thúc', cls: 'st-finished' },    // ngày về < hôm nay
};
const moneyFmt = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 });
const fmtMoney = (v?: number | null) => (v == null ? '—' : moneyFmt.format(v));
const WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const weekday = (s?: string) => (s ? WEEKDAYS[parseIso(s).getDay()] : '');
const todayIso = () => toIso(new Date());
const tomorrowIso = () => { const d = new Date(); d.setDate(d.getDate() + 1); return toIso(d); };

/** Giống resolveReturnDate ở BE: "3N2Đ" → ngày đi + 2 */
function calcReturnDate(departure: string, duration?: string) {
  if (!departure) return null;
  const m = /^\s*(\d+)\s*N/i.exec(String(duration || ''));
  const days = m ? Math.max(parseInt(m[1], 10), 1) : 1;
  const d = parseIso(departure);
  d.setDate(d.getDate() + days - 1);
  return toIso(d);
}

interface Schedule {
  scheduleId: number; scheduleCode: string; tourId: number; tourCode: string; tourName: string; duration?: string;
  departureDate: string; returnDate: string; totalSlots: number; availableSlots: number; bookedSlots?: number;
  adultPrice: number; childPrice?: number; toddlerPrice?: number; singleRoomSupplement?: number; transport?: string;
  status: string; displayStatus?: string;
}
interface TourInfo { tourId: number; tourCode: string; tourName: string; duration?: string; basePrice?: number }

const isDeparted = (s: Schedule) => s.departureDate <= todayIso();   // khớp isAfter(now) ở BE
/** BE trả sẵn displayStatus; bản cũ chưa có thì tự tính. Ưu tiên: Huỷ > Kết thúc > Khởi hành > Còn / Hết chỗ */
function displayStatus(s: Schedule) {
  if (s.displayStatus && STATUS_META[s.displayStatus]) return STATUS_META[s.displayStatus];
  if (s.status === 'CANCELLED') return STATUS_META.CANCELLED;
  if (s.returnDate < todayIso()) return STATUS_META.FINISHED;
  if (isDeparted(s)) return STATUS_META.DEPARTED;
  return STATUS_META[s.status] || { text: s.status, cls: 'st-finished' };
}
const bookedOf = (s: Schedule) => s.bookedSlots ?? (s.totalSlots - s.availableSlots);

const STATUS_OPTS: [string, string][] = [['AVAILABLE', 'Còn chỗ'], ['FULL', 'Hết chỗ'], ['DEPARTED', 'Đã khởi hành'], ['FINISHED', 'Đã kết thúc'], ['CANCELLED', 'Đã huỷ']];
const FILTERS = [['tourId', 'Tour'], ['status', 'Trạng thái'], ['upcomingOnly', 'Thời gian'], ['fromDate', 'Từ ngày'], ['toDate', 'Đến ngày']] as const;
const DEFAULT_SORT: SortState = { col: 'departureDate', asc: true, user: false };
const EMPTY_FORM = { tourId: '', departure: '', slots: '', transport: '', child: '0', toddler: '0', supplement: '0' };

export default function SchedulesView() {
  const router = useRouter();
  const sp = useSearchParams();
  const lockedTourId = (() => { const v = parseInt(sp.get('tourId') || '', 10); return Number.isInteger(v) && v > 0 ? v : null; })();

  const [page, setPage] = useState(0);
  const [perPage, setPerPage] = useState(10);
  const [keyword, setKeyword] = useState('');
  const kw = useDebounced(keyword.trim());
  const [f, setF] = useState<Record<string, string>>({});
  const [sort, setSort] = useState<SortState>(DEFAULT_SORT);
  const [rows, setRows] = useState<Schedule[] | null>(null);
  const [info, setInfo] = useState<PageInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [filterOpen, setFilterOpen] = useState(false);
  const [busy, setBusy] = useState<number | null>(null);

  const [tourOpts, setTourOpts] = useState<Opt[]>([]);
  const tourActive = useRef<Record<string, boolean>>({});
  const tourCache = useRef<Record<number, TourInfo>>({});
  const [lockedTour, setLockedTour] = useState<TourInfo | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Schedule | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formTour, setFormTour] = useState<TourInfo | null>(null);
  const [adultText, setAdultText] = useState('—');
  const [inv, setInv] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState(false);
  const [view, setView] = useState<{ open: boolean; s: Schedule | null; err?: string }>({ open: false, s: null });

  const badDate = !!(f.fromDate && f.toDate && f.fromDate > f.toDate);
  const active = FILTERS.filter(([k]) => (f[k] || '') !== '' && !(lockedTourId && k === 'tourId'));

  async function getTour(id: number): Promise<TourInfo> {
    if (tourCache.current[id]) return tourCache.current[id];
    const t = await adminGet<TourInfo>(`${TOUR_API}/${id}`);
    return (tourCache.current[id] = { tourId: t.tourId, tourCode: t.tourCode, tourName: t.tourName, duration: t.duration, basePrice: t.basePrice });
  }

  // Danh sách tour: tour đang kích hoạt lên trước
  useEffect(() => {
    adminGet<{ content: { tourId: number; tourCode: string; tourName: string; isActive: boolean }[] }>(`${TOUR_API}?page=0&size=100&sortBy=tourName&sortDir=asc`)
      .then(d => {
        d.content.forEach(t => { tourActive.current[String(t.tourId)] = t.isActive; });
        const opt = (t: { tourId: number; tourCode: string; tourName: string }, hidden: boolean) =>
          ({ value: String(t.tourId), label: `${t.tourCode} · ${t.tourName}${hidden ? ' (đang ẩn)' : ''}` });
        setTourOpts([...d.content.filter(t => t.isActive).map(t => opt(t, false)), ...d.content.filter(t => !t.isActive).map(t => opt(t, true))]);
      })
      .catch(e => console.error('Không tải được danh sách tour', e));
  }, []);

  // Mở từ trang tour (?tourId=) → thẻ tour + ẩn ô lọc tour
  useEffect(() => {
    if (!lockedTourId) { setLockedTour(null); return; }
    getTour(lockedTourId).then(setLockedTour).catch(async e => {
      await Swal.fire({ icon: 'error', title: 'Không tìm thấy tour', text: apiErrorText(e, ''), confirmButtonText: 'Về danh sách tour' });
      router.push('/admin/tours');
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lockedTourId]);

  useEffect(() => { setPage(0); }, [kw, f, perPage, lockedTourId]);

  const fetchList = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ page: String(page), size: String(perPage), sortBy: sort.col, sortDir: sort.asc ? 'asc' : 'desc' });
    if (kw) params.set('keyword', kw);
    FILTERS.forEach(([k]) => {
      const v = f[k] || '';
      if (v === '' || (badDate && (k === 'fromDate' || k === 'toDate'))) return;
      params.set(k, v);
    });
    if (lockedTourId) params.set('tourId', String(lockedTourId));
    try {
      const data = await adminGet<{ content: Schedule[]; page?: PageInfo }>(`${API}?${params}`);
      if (data.content.length === 0 && page > 0) { setPage(p => p - 1); return; }
      setRows(data.content);
      setInfo(readPageInfo(data));
      setError(null);
    } catch (e) {
      setError(apiErrorText(e, 'Không tải được danh sách lịch khởi hành.'));
    } finally {
      setLoading(false);
    }
  }, [page, perPage, sort, kw, f, badDate, lockedTourId]);
  useEffect(() => { fetchList(); }, [fetchList, reload]);

  /* ----- Form thêm / sửa ----- */
  async function applyFormTour(id: number | null) {
    if (!id) { setFormTour(null); setAdultText('—'); return; }
    setAdultText('Đang tải...');
    try {
      const t = await getTour(id);
      setFormTour(t);
      setAdultText(fmtMoney(t.basePrice));
    } catch (e) {
      setFormTour(null);
      setAdultText('—');
      toastErr(apiErrorText(e, ''));
    }
  }

  async function openCreate() {
    setEditing(null);
    setInv({});
    setForm({ ...EMPTY_FORM, tourId: lockedTourId ? String(lockedTourId) : '' });
    setFormTour(null);
    setAdultText('—');
    setFormOpen(true);
    if (lockedTourId) await applyFormTour(lockedTourId);
  }

  async function openEdit(id: number) {
    try {
      const s = await adminGet<Schedule>(`${API}/${id}`);   // bản mới nhất
      setEditing(s);
      setInv({});
      setForm({
        tourId: String(s.tourId), departure: s.departureDate, slots: String(s.totalSlots), transport: s.transport || '',
        child: String(Math.round(s.childPrice ?? 0)), toddler: String(Math.round(s.toddlerPrice ?? 0)), supplement: String(Math.round(s.singleRoomSupplement ?? 0)),
      });
      setFormTour({ tourId: s.tourId, tourCode: s.tourCode, tourName: s.tourName, duration: s.duration, basePrice: s.adultPrice });
      setAdultText(fmtMoney(s.adultPrice));
      setView(v => ({ ...v, open: false }));
      setFormOpen(true);
    } catch (e) {
      Swal.fire({ icon: 'error', title: 'Không mở được lịch', text: apiErrorText(e, 'Vui lòng thử lại.') });
    }
  }

  const booked = editing ? bookedOf(editing) : 0;
  const locked = booked > 0;   // đã có đơn: không đổi ngày / giá, số chỗ ≥ số đã đặt
  const minDep = editing && editing.departureDate < tomorrowIso() ? editing.departureDate : tomorrowIso();
  const minSlots = locked ? booked : 1;
  const ret = formTour ? calcReturnDate(form.departure, formTour.duration) : null;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const slots = Number(form.slots);
    const errs: Record<string, boolean> = {
      tour: !formTour,
      departure: !locked && (!form.departure || form.departure < minDep),
      slots: !Number.isInteger(slots) || slots < minSlots || slots > 1000,
      child: !locked && form.child === '',
      toddler: !locked && form.toddler === '',
      supplement: !locked && form.supplement === '',
    };
    setInv(errs);
    if (Object.values(errs).some(Boolean) || !formTour) return;
    setSubmitting(true);
    try {
      await adminRequest(editing ? `${API}/${editing.scheduleId}` : API, {
        method: editing ? 'PUT' : 'POST',
        body: {
          tourId: formTour.tourId, departureDate: form.departure, totalSlots: slots,
          childPrice: Number(form.child), toddlerPrice: Number(form.toddler), singleRoomSupplement: Number(form.supplement),
          transport: form.transport.trim() || null,
        },
      });
      setFormOpen(false);
      toastOk(editing ? 'Đã cập nhật lịch khởi hành' : 'Đã tạo lịch khởi hành');
      if (!editing) setPage(0);
      setReload(x => x + 1);
    } catch (err) {
      Swal.fire({ icon: 'error', title: editing ? 'Không cập nhật được lịch' : 'Không tạo được lịch', text: apiErrorText(err, 'Vui lòng thử lại.') });
    } finally {
      setSubmitting(false);
    }
  }

  /* ----- Xem ----- */
  async function openView(id: number) {
    setView({ open: true, s: null });
    try { setView({ open: true, s: await adminGet<Schedule>(`${API}/${id}`) }); }
    catch (e) { setView({ open: true, s: null, err: apiErrorText(e, 'Không tải được lịch.') }); }
  }

  /* ----- Huỷ / mở lại / xoá ----- */
  const blocked = (title: string, html: string) => Swal.fire({ icon: 'info', title, html, confirmButtonText: 'Đã hiểu' });
  async function patchStatus(s: Schedule, action: 'cancel' | 'reopen', okMsg: string, errTitle: string) {
    setBusy(s.scheduleId);
    try {
      await adminRequest(`${API}/${s.scheduleId}/${action}`, { method: 'PATCH' });
      toastOk(okMsg);
      setReload(x => x + 1);
    } catch (e) {
      Swal.fire({ icon: 'error', title: errTitle, text: apiErrorText(e, 'Vui lòng thử lại.') });
    } finally {
      setBusy(null);
    }
  }
  async function cancelSchedule(s: Schedule) {
    const b = bookedOf(s);
    if (b > 0) return blocked('Chưa thể huỷ lịch', `Lịch <b>${esc(s.scheduleCode)}</b> còn <b>${b}</b> chỗ khách đang giữ.<br>Hãy huỷ và hoàn tiền các đơn đặt của lịch này trước, sau đó mới huỷ lịch.`);
    const ok = await confirmBox({
      title: 'Huỷ lịch khởi hành?', confirmText: 'Huỷ lịch', danger: true,
      html: `Lịch <b>${esc(s.scheduleCode)}</b> sẽ không còn hiển thị cho khách đặt.<br><small class="text-muted">Lịch còn đơn đang giữ chỗ sẽ không huỷ được — hãy xử lý các đơn đó trước.</small>`,
    });
    if (ok) patchStatus(s, 'cancel', 'Đã huỷ lịch khởi hành', 'Không huỷ được lịch');
  }
  async function remove(s: Schedule) {
    const b = bookedOf(s);
    if (b > 0) return blocked('Không thể xoá lịch', `Lịch <b>${esc(s.scheduleCode)}</b> đã có <b>${b}</b> chỗ được đặt.<br>Lịch có đơn đặt được giữ lại để đối chiếu đơn hàng và thanh toán. Nếu không muốn bán tiếp, hãy dùng <b>Huỷ lịch</b> sau khi xử lý các đơn.`);
    if (!await confirmBox({ title: 'Xoá lịch khởi hành ?', confirmText: 'Xoá', danger: true })) return;
    setBusy(s.scheduleId);
    try {
      await adminRequest(`${API}/${s.scheduleId}`, { method: 'DELETE' });
      toastOk('Đã xoá lịch khởi hành');
      setReload(x => x + 1);
    } catch (e) {
      Swal.fire({ icon: 'error', title: 'Không xoá được lịch', text: apiErrorText(e, 'Vui lòng thử lại.') });
    } finally {
      setBusy(null);
    }
  }

  const chipText = (k: string, v: string) => {
    if (k === 'tourId') return tourOpts.find(o => o.value === v)?.label || v;
    if (k === 'status') return STATUS_OPTS.find(o => o[0] === v)?.[1] || v;
    if (k === 'upcomingOnly') return 'Sắp khởi hành';
    return fmtDate(v);
  };
  const onSort = (c: string) => { setSort(s => nextSort(s, c)); setPage(0); };
  const setFv = (k: keyof typeof EMPTY_FORM, v: string) => { setForm(x => ({ ...x, [k]: v })); setInv(x => ({ ...x, [k]: false })); };
  const vs = view.s;

  return (
    <main id="main" className="main">
      <BodyClass name="pg-admin-tour-schedules" />
      <div className="pagetitle">
        <h1>Quản lý lịch khởi hành</h1>
        <nav>
          <ol className="breadcrumb">
            <li className="breadcrumb-item"><Link href="/admin">Trang chủ</Link></li>
            {lockedTourId
              ? <><li className="breadcrumb-item"><Link href="/admin/tours">Tour</Link></li><li className="breadcrumb-item active">{lockedTour ? `${lockedTour.tourCode} · Lịch khởi hành` : 'Lịch khởi hành'}</li></>
              : <><li className="breadcrumb-item">Sản phẩm</li><li className="breadcrumb-item active">Lịch khởi hành</li></>}
          </ol>
        </nav>
      </div>

      <section className="section">
        <div className="card">
          <div className="card-body">
            <div className="d-flex justify-content-between align-items-center mt-3 mb-3 flex-wrap gap-2">
              <h5 className="card-title p-0 m-0">Danh sách lịch khởi hành</h5>
              <button type="button" className="btn btn-primary" onClick={openCreate}><i className="bi bi-plus-lg me-1" />Thêm lịch</button>
            </div>
            {lockedTour && (
              <div className="tour-banner">
                <i className="bi bi-map fs-4 text-primary" />
                <div className="flex-grow-1">
                  <div className="tb-name">{lockedTour.tourName}</div>
                  <div className="tb-meta">
                    <span><i className="bi bi-upc me-1" /><span>{lockedTour.tourCode}</span></span>{' '}
                    <span><i className="bi bi-clock me-1" /><span>{lockedTour.duration || '—'}</span></span>{' '}
                    <span><i className="bi bi-cash me-1" />Giá người lớn: <b>{fmtMoney(lockedTour.basePrice)}</b></span>
                  </div>
                </div>
                <Link href="/admin/tour-schedules" className="btn btn-sm btn-outline-secondary"><i className="bi bi-list-ul me-1" />Xem lịch của tất cả tour</Link>
              </div>
            )}
            <div className="d-flex flex-wrap align-items-end gap-3 mb-2">
              <div>
                <label className="form-label text-muted small mb-1" htmlFor="selectPerPage">Hiển thị</label>
                <select className="form-select form-select-sm" id="selectPerPage" style={{ minWidth: 95 }} value={perPage} onChange={e => setPerPage(Number(e.target.value))}>
                  <option value={5}>5 mục</option><option value={10}>10 mục</option><option value={20}>20 mục</option>
                </select>
              </div>
              <div className="ms-auto d-flex align-items-end gap-2">
                <div>
                  <label className="form-label text-muted small mb-1" htmlFor="searchInput">Tìm kiếm</label>
                  <div className="input-group input-group-sm">
                    <span className="input-group-text bg-white border-end-0"><i className="bi bi-search text-muted" /></span>
                    <input type="text" className="form-control border-start-0" id="searchInput" placeholder="Mã lịch, mã tour, tên tour..." style={{ minWidth: 260 }}
                      value={keyword} onChange={e => setKeyword(e.target.value)} />
                  </div>
                </div>
                <FilterButton count={active.length} onClick={() => setFilterOpen(true)} />
              </div>
            </div>
            <ActiveFilterBar chips={active.map(([k, l]) => ({ key: k, label: l, text: chipText(k, f[k]) }))} onRemove={k => setF(x => ({ ...x, [k]: '' }))} onClear={() => setF({})} />
            <div className="border-bottom mb-3" />

            <div className="table-wrapper">
              <TableLoading show={loading} />
              <div className="table-responsive">
                <table className="table table-hover align-middle" id="scheduleTable" style={{ minWidth: 1080 }}>
                  <thead>
                    <tr>
                      <th style={{ width: 170 }}>Mã lịch</th>
                      <th className="col-tour" style={{ minWidth: 220 }}>Tour</th>
                      <SortTh col="departureDate" sort={sort} onSort={onSort} style={{ width: 150 }}>Ngày đi / về</SortTh>
                      <SortTh col="availableSlots" sort={sort} onSort={onSort} style={{ width: 150 }}>Số chỗ</SortTh>
                      <SortTh col="adultPrice" sort={sort} onSort={onSort} className="text-end" style={{ width: 140 }}>Giá người lớn</SortTh>
                      <th className="text-center" style={{ width: 130 }}>Trạng thái</th>
                      <th className="text-center" style={{ width: 180 }}>Hành động</th>
                    </tr>
                  </thead>
                  <tbody>
                    {error ? (
                      <tr><td colSpan={7} className="text-center text-danger py-4"><i className="bi bi-exclamation-triangle me-2" />{error}</td></tr>
                    ) : !rows ? (
                      <tr><td colSpan={7} className="text-center py-4">Đang tải dữ liệu...</td></tr>
                    ) : !rows.length ? (
                      <tr><td colSpan={7} className="text-center text-muted py-5"><i className="bi bi-calendar-x fs-3 d-block mb-2 opacity-50" />
                        {kw || active.length ? 'Không có lịch nào khớp bộ lọc.' : 'Chưa có lịch khởi hành. Bấm "Thêm lịch" để tạo.'}</td></tr>
                    ) : rows.map(s => {
                      const st = displayStatus(s), departed = isDeparted(s), cancelled = s.status === 'CANCELLED';
                      const b = bookedOf(s), pct = s.totalSlots ? Math.round(b * 100 / s.totalSlots) : 0;
                      return (
                        <tr key={s.scheduleId}>
                          <td><span className="code-text">{s.scheduleCode}</span></td>
                          <td><div className="tour-name" title={s.tourName}>{s.tourName}</div><div className="date-sub mt-1">{s.tourCode} · {s.duration || ''}</div></td>
                          <td><div className="date-main">{weekday(s.departureDate)}, {fmtDate(s.departureDate)}</div><div className="date-sub">Về: {weekday(s.returnDate)}, {fmtDate(s.returnDate)}</div></td>
                          <td className="slot-cell">
                            <div className="slot-text"><b>{b}</b>/{s.totalSlots} đã đặt</div>
                            <div className={cx('progress slot-bar', pct >= 100 ? 'is-full' : pct >= 80 && 'is-high')}><div className="progress-bar" style={{ width: `${Math.min(pct, 100)}%` }} /></div>
                            <div className="date-sub">Còn trống {s.availableSlots} chỗ</div>
                          </td>
                          <td className="text-end"><span className="price-text">{fmtMoney(s.adultPrice)}</span></td>
                          <td className="text-center"><span className={`st-badge ${st.cls}`}>{st.text}</span></td>
                          <td className="text-center">
                            <div className="d-flex justify-content-center gap-1">
                              <button className="btn btn-sm btn-outline-info" title="Xem chi tiết" onClick={() => openView(s.scheduleId)}><i className="bi bi-eye" /></button>
                              <button className="btn btn-sm btn-outline-warning" disabled={departed} title={departed ? 'Lịch đã khởi hành, không sửa được' : 'Sửa'} onClick={() => openEdit(s.scheduleId)}>
                                <i className="bi bi-pencil-square" /></button>
                              {!departed && !cancelled && <button className="btn btn-sm btn-outline-secondary" title="Huỷ lịch" disabled={busy === s.scheduleId} onClick={() => cancelSchedule(s)}><i className="bi bi-x-circle" /></button>}
                              {!departed && cancelled && <button className="btn btn-sm btn-outline-success" title="Mở lại lịch" disabled={busy === s.scheduleId}
                                onClick={() => patchStatus(s, 'reopen', 'Đã mở lại lịch khởi hành', 'Không mở lại được lịch')}><i className="bi bi-arrow-counterclockwise" /></button>}
                              <button className="btn btn-sm btn-outline-danger" title="Xoá" disabled={busy === s.scheduleId} onClick={() => remove(s)}><i className="bi bi-trash" /></button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            <Pagination info={info} unit="lịch khởi hành" onPage={setPage} error={!!error} />
          </div>
        </div>
      </section>

      {/* ===== Bộ lọc ===== */}
      <Modal show={filterOpen} onHide={() => setFilterOpen(false)} dialogClassName="modal-lg modal-dialog-centered" labelledBy="filterModalTitle">
        <div className="modal-header">
          <h5 className="modal-title fw-bold" id="filterModalTitle">Bộ lọc</h5>
          <button type="button" className="btn-close" aria-label="Đóng" onClick={() => setFilterOpen(false)} />
        </div>
        <div className="modal-body">
          <div className="row g-3">
            {!lockedTourId && (
              <div className="col-md-12">
                <label className="form-label" htmlFor="filterTour">Tour</label>
                <SearchSelect id="filterTour" value={f.tourId || ''} options={tourOpts} onChange={v => setF(x => ({ ...x, tourId: v as string }))} />
              </div>
            )}
            <div className="col-md-6">
              <label className="form-label" htmlFor="filterStatus">Trạng thái</label>
              <select className="form-select" id="filterStatus" value={f.status || ''} onChange={e => { const v = e.target.value; setF(x => ({ ...x, status: v })); }}>
                <option value="">Tất cả</option>{STATUS_OPTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
            <div className="col-md-6">
              <label className="form-label" htmlFor="filterUpcoming">Thời gian</label>
              <select className="form-select" id="filterUpcoming" value={f.upcomingOnly || ''} onChange={e => { const v = e.target.value; setF(x => ({ ...x, upcomingOnly: v })); }}>
                <option value="">Tất cả</option><option value="true">Sắp khởi hành</option>
              </select>
            </div>
            <div className="col-md-12">
              <label className="form-label" htmlFor="filterFromDate">Ngày khởi hành</label>
              <div className="input-group">
                <input type="date" className={cx('form-control', badDate && 'is-invalid')} id="filterFromDate" aria-label="Từ ngày" value={f.fromDate || ''} onChange={e => { const v = e.target.value; setF(x => ({ ...x, fromDate: v })); }} />
                <span className="input-group-text">–</span>
                <input type="date" className={cx('form-control', badDate && 'is-invalid')} id="filterToDate" aria-label="Đến ngày" value={f.toDate || ''} onChange={e => { const v = e.target.value; setF(x => ({ ...x, toDate: v })); }} />
              </div>
              {badDate && <div className="small text-danger mt-1"><i className="bi bi-exclamation-circle me-1" />Từ ngày không được sau đến ngày.</div>}
            </div>
          </div>
        </div>
        <div className="modal-footer justify-content-start">
          <button type="button" className="btn btn-danger" onClick={() => setF({})}>Đặt lại bộ lọc</button>
          <button type="button" className="btn btn-outline-secondary" onClick={() => setFilterOpen(false)}>Đóng</button>
        </div>
      </Modal>

      {/* ===== Thêm / sửa ===== */}
      <Modal show={formOpen} onHide={() => setFormOpen(false)} id="formModal" staticBackdrop dialogClassName="modal-lg modal-dialog-centered modal-dialog-scrollable" labelledBy="formModalTitle">
        <form noValidate onSubmit={onSubmit} style={{ display: 'contents' }}>
          <div className="modal-header">
            <h5 className="modal-title fw-bold" id="formModalTitle">{editing ? `Sửa lịch ${editing.scheduleCode}` : 'Thêm lịch khởi hành'}</h5>
            <button type="button" className="btn-close" aria-label="Đóng" onClick={() => setFormOpen(false)} />
          </div>
          <div className="modal-body">
            {locked && (
              <div className="alert alert-warning py-2 small"><i className="bi bi-lock me-1" /> Lịch đã có <b>{booked}</b> chỗ được đặt: không đổi được ngày khởi hành và giá. Tổng số chỗ không được nhỏ hơn số chỗ đã đặt.</div>
            )}
            <div className="row g-3">
              <div className="section-label col-12">Tour &amp; thời gian</div>
              <div className="col-12">
                <label className="form-label" htmlFor="formTour">Tour <span className="req">*</span></label>
                <SearchSelect id="formTour" value={form.tourId} options={tourOpts} placeholder="Chọn tour" invalid={inv.tour}
                  disabled={!!editing || !!lockedTourId}
                  onChange={v => { setFv('tourId', v as string); setInv(x => ({ ...x, tour: false })); applyFormTour(v ? parseInt(v as string, 10) : null); }} />
                {inv.tour && <div className="invalid-feedback d-block">Vui lòng chọn tour.</div>}
                {form.tourId && !editing && tourActive.current[form.tourId] === false && (
                  <div className="small mt-1" style={{ color: '#b26a00' }}><i className="bi bi-eye-slash me-1" />Tour đang ẩn: khách chưa thấy lịch này cho tới khi bật tour.</div>
                )}
              </div>
              <div className="col-md-4">
                <label className="form-label" htmlFor="formDeparture">Ngày khởi hành <span className="req">*</span></label>
                <input type="date" className={cx('form-control', inv.departure && 'is-invalid')} id="formDeparture" required min={minDep} disabled={locked}
                  value={form.departure} onChange={e => setFv('departure', e.target.value)} />
                <div className="invalid-feedback">Ngày khởi hành phải sau hôm nay.</div>
              </div>
              <div className="col-md-4">
                <label className="form-label">Ngày về</label>
                <div className="readonly-box">{ret ? `${weekday(ret)}, ${fmtDate(ret)}` : '—'}</div>
                <div className="field-hint">Tự tính theo thời lượng tour{formTour?.duration ? ` (${formTour.duration})` : ''}</div>
              </div>
              <div className="col-md-4">
                <label className="form-label" htmlFor="formSlots">Tổng số chỗ <span className="req">*</span></label>
                <input type="number" className={cx('form-control', inv.slots && 'is-invalid')} id="formSlots" min={minSlots} max="1000" step="1" required
                  value={form.slots} onChange={e => setFv('slots', e.target.value)} />
                <div className="invalid-feedback">{minSlots > 1 ? `Tổng số chỗ từ ${minSlots} (số chỗ đã đặt) đến 1000.` : 'Tổng số chỗ từ 1 đến 1000.'}</div>
              </div>
              <div className="col-md-12">
                <label className="form-label" htmlFor="formTransport">Phương tiện</label>
                <input type="text" className="form-control" id="formTransport" maxLength={100} list="transportList" placeholder="VD: Máy bay Vietnam Airlines"
                  value={form.transport} onChange={e => setFv('transport', e.target.value)} />
                <datalist id="transportList"><option value="Máy bay" /><option value="Xe du lịch" /><option value="Tàu hoả" /><option value="Du thuyền" /></datalist>
              </div>
              <div className="section-label col-12 mt-3">Giá</div>
              <div className="col-md-6">
                <label className="form-label">Giá người lớn</label>
                <div className="readonly-box">{adultText}</div>
                <div className="field-hint">Lấy theo giá cơ bản của tour, đổi ở trang sửa tour.</div>
              </div>
              {([
                ['child', 'formChildPrice', 'Giá trẻ em (5–11 tuổi)', 'Vui lòng nhập giá trẻ em.'],
                ['toddler', 'formToddlerPrice', 'Giá trẻ nhỏ (2–4 tuổi)', 'Vui lòng nhập giá trẻ nhỏ (nhập 0 nếu miễn phí).'],
                ['supplement', 'formSupplement', 'Phụ thu phòng đơn', 'Vui lòng nhập phụ thu (nhập 0 nếu không có).'],
              ] as const).map(([k, id, label, err]) => (
                <div key={k} className="col-md-6">
                  <label className="form-label" htmlFor={id}>{label} <span className="req">*</span></label>
                  <div className="input-group has-validation">
                    <MoneyInput className={cx('form-control price-input', inv[k] && 'is-invalid')} id={id} maxLength={19} required disabled={locked}
                      value={form[k]} onChange={v => setFv(k, v)} />
                    <span className="input-group-text">₫</span>
                    <div className="invalid-feedback">{err}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-outline-secondary" onClick={() => setFormOpen(false)}>Huỷ</button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting && <span className="spinner-border spinner-border-sm me-1" />} <span>{editing ? 'Lưu thay đổi' : 'Tạo lịch'}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* ===== Xem ===== */}
      <Modal show={view.open} onHide={() => setView(v => ({ ...v, open: false }))} dialogClassName="modal-dialog-centered modal-dialog-scrollable" labelledBy="viewModalTitle">
        <div className="modal-header">
          <h5 className="modal-title fw-bold" id="viewModalTitle">Chi tiết lịch khởi hành</h5>
          <button type="button" className="btn-close" aria-label="Đóng" onClick={() => setView(v => ({ ...v, open: false }))} />
        </div>
        <div className="modal-body">
          {view.err ? <div className="text-danger text-center py-3">{view.err}</div>
            : !vs ? <div className="text-center py-4"><div className="spinner-border text-primary" /></div>
            : (
              <>
                <div className="mb-3"><div className="fw-bold">{vs.tourName}</div><div className="small text-muted">{vs.tourCode} · {vs.duration || ''}</div></div>
                <table className="table table-sm detail-table mb-0">
                  <tbody>
                    {([
                      ['Mã lịch', <span key="c" className="code-text">{vs.scheduleCode}</span>],
                      ['Trạng thái', <span key="s" className={`st-badge ${displayStatus(vs).cls}`}>{displayStatus(vs).text}</span>],
                      ['Ngày khởi hành', `${weekday(vs.departureDate)}, ${fmtDate(vs.departureDate)}`],
                      ['Ngày về', `${weekday(vs.returnDate)}, ${fmtDate(vs.returnDate)}`],
                      ['Phương tiện', vs.transport || '—'],
                      ['Tổng số chỗ', vs.totalSlots],
                      ['Đã đặt / còn trống', `${bookedOf(vs)} / ${vs.availableSlots}`],
                      ['Giá người lớn', fmtMoney(vs.adultPrice)],
                      ['Giá trẻ em', fmtMoney(vs.childPrice)],
                      ['Giá trẻ nhỏ', fmtMoney(vs.toddlerPrice)],
                      ['Phụ thu phòng đơn', fmtMoney(vs.singleRoomSupplement)],
                    ] as const).map(([l, v]) => <tr key={l}><th>{l}</th><td>{v}</td></tr>)}
                  </tbody>
                </table>
              </>
            )}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-outline-secondary" onClick={() => setView(v => ({ ...v, open: false }))}>Đóng</button>
          {vs && !isDeparted(vs) && <button type="button" className="btn btn-warning" onClick={() => openEdit(vs.scheduleId)}><i className="bi bi-pencil-square me-1" />Sửa</button>}
        </div>
      </Modal>
    </main>
  );
}

function esc(s: string) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}
