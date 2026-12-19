'use client';
/**
 * Quản lý đặt tour — BookingController
 *   GET   /api/admin/bookings?page&size&sort=field,dir + BookingFilterRequest
 *   GET   /api/admin/bookings/{id} · PUT /api/admin/bookings/{id}
 *   PATCH /api/admin/bookings/{id}/cancel | /complete
 *   GET   /api/admin/bookings/{id}/pdf · GET /api/admin/bookings/export
 * (Thanh toán: chỉ webhook SePay / IPN VNPAY đổi sang Đã thanh toán — admin không xác nhận tay)
 */

import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import '@/styles/pages/admin-bookings.css';
import BodyClass from '@/components/common/BodyClass';
import Modal from '@/components/common/Modal';
import Swal, { confirmBox, toastOk } from '@/components/common/swal';
import { ActionMenu, ActiveFilterBar, FilterButton, MoneyInput, Pagination, SearchSelect, SortTh, TableLoading, apiErrorText, nextSort, readPageInfo, useDebounced, type MenuEntry, type Opt, type PageInfo, type SortState } from '@/components/admin/ui';
import { adminGet, adminRequest, getToken } from '@/lib/adminAuth';
import { downloadFile } from '@/lib/api';
import { cx, fmtDate, parseIso, toIso } from '@/lib/format';

const API = '/api/admin/bookings';
const TOUR_API = '/api/admin/tours';

type Meta = { text: string; cls: string };
const BOOKING_STATUS: Record<string, Meta> = {
  PENDING: { text: 'Chờ xác nhận', cls: 'st-pending' },
  CONFIRMED: { text: 'Đã xác nhận', cls: 'st-confirmed' },
  CANCELLED: { text: 'Đã hủy', cls: 'st-cancelled' },
  COMPLETED: { text: 'Hoàn thành', cls: 'st-completed' },
};
const PAYMENT_STATUS: Record<string, Meta> = {
  PENDING: { text: 'Chưa thanh toán', cls: 'st-unpaid' },
  PAID: { text: 'Đã thanh toán', cls: 'st-paid' },
  REFUNDED: { text: 'Hoàn tiền', cls: 'st-refunded' },
};
const PARTICIPANT_TYPE: Record<string, { text: string; minAge: number; maxAge: number }> = {
  ADULT: { text: 'Người lớn', minAge: 12, maxAge: 120 },
  CHILD: { text: 'Trẻ em', minAge: 5, maxAge: 11 },
  TODDLER: { text: 'Trẻ nhỏ', minAge: 2, maxAge: 4 },
};
const GENDER: Record<string, string> = { MALE: 'Nam', FEMALE: 'Nữ', OTHER: 'Khác' };
const isEditable = (s: string) => s === 'PENDING' || s === 'CONFIRMED';   // khớp kiểm tra ở BE

const moneyFmt = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 });
const fmtMoney = (v?: number | null) => (v == null ? '—' : moneyFmt.format(v));
const todayIso = () => toIso(new Date());
const WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const weekday = (s?: string) => (s ? WEEKDAYS[parseIso(s).getDay()] : '');
function splitDateTime(s?: string) {
  if (!s) return { date: '—', time: '' };
  const [d, t = ''] = String(s).split('T');
  return { date: fmtDate(d), time: t.slice(0, 5) };
}
const Badge = ({ map, k }: { map: Record<string, Meta>; k?: string }) => {
  const m = (k && map[k]) || { text: k || '—', cls: 'st-refunded' };
  return <span className={`st-badge ${m.cls}`}>{m.text}</span>;
};

interface Participant { participantId: number; fullName: string; participantType: string; gender?: string; dateOfBirth?: string; phoneNumber?: string; singleRoom?: boolean }
interface Booking {
  bookingId: number; bookingCode: string; createdAt?: string; contactName: string; contactPhone?: string; contactEmail?: string; contactAddress?: string; note?: string;
  tourName: string; scheduleCode?: string; departureDate?: string; returnDate?: string; transport?: string; totalPeople?: number;
  totalAdults?: number; totalChildren?: number; totalToddlers?: number; singleRoomCount?: number;
  adultPrice?: number; childPrice?: number; toddlerPrice?: number; singleRoomSupplement?: number;
  tempAmount?: number; discountAmount?: number; promotionCode?: string; totalAmount?: number;
  bookingStatus: string; paymentStatus?: string; participants?: Participant[];
}

const PHONE_RE = /^(0|\+84)\d{9}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const normPhone = (v: string) => { const s = (v || '').replace(/\s/g, ''); return s.startsWith('+84') ? '0' + s.slice(3) : s; };
/** Khoảng ngày sinh hợp lệ theo loại khách, tính tại ngày khởi hành (khớp checkAge ở BE) */
function dobRange(type: string, departure?: string) {
  const t = PARTICIPANT_TYPE[type];
  if (!t || !departure) return { min: '', max: todayIso() };
  const dep = parseIso(departure);
  const latest = new Date(dep.getFullYear() - t.minAge, dep.getMonth(), dep.getDate());
  const earliest = new Date(dep.getFullYear() - t.maxAge - 1, dep.getMonth(), dep.getDate() + 1);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return { min: toIso(earliest), max: toIso(latest < today ? latest : today) };
}
function ageAt(dob: string, at: string) {
  const d = parseIso(dob), a = parseIso(at);
  let age = a.getFullYear() - d.getFullYear();
  if (a.getMonth() < d.getMonth() || (a.getMonth() === d.getMonth() && a.getDate() < d.getDate())) age--;
  return age;
}

const FILTERS = [
  ['tourId', 'Tour'], ['bookingStatus', 'Trạng thái'], ['paymentStatus', 'Thanh toán'],
  ['departureFrom', 'Đi từ ngày'], ['departureTo', 'Đi đến ngày'], ['minAmount', 'Tổng tiền từ'], ['maxAmount', 'Tổng tiền đến'],
] as const;
const DEFAULT_SORT: SortState = { col: 'createdAt', asc: false, user: false };

interface EditPax { participantId: number; type: string; singleRoom?: boolean; fullName: string; dateOfBirth: string; gender: string; phone: string }
interface EditForm { name: string; phone: string; email: string; address: string; note: string; pax: EditPax[] }

export default function BookingsView() {
  const [page, setPage] = useState(0);
  const [perPage, setPerPage] = useState(10);
  const [keyword, setKeyword] = useState('');
  const kw = useDebounced(keyword.trim());
  const [f, setF] = useState<Record<string, string>>({});
  const fDeb = useDebounced(f, 500);   // ô tiền gõ liên tục → chờ dừng tay mới lọc
  const [sort, setSort] = useState<SortState>(DEFAULT_SORT);
  const [rows, setRows] = useState<Booking[] | null>(null);
  const [info, setInfo] = useState<PageInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [filterOpen, setFilterOpen] = useState(false);
  const [tourOpts, setTourOpts] = useState<Opt[]>([]);

  const [view, setView] = useState<{ open: boolean; d: Booking | null; err?: string }>({ open: false, d: null });
  const [edit, setEdit] = useState<{ open: boolean; d: Booking | null; err?: string }>({ open: false, d: null });
  const [form, setForm] = useState<EditForm | null>(null);
  const [inv, setInv] = useState<Record<string, string | boolean>>({});
  const [saving, setSaving] = useState(false);

  const badDate = !!(fDeb.departureFrom && fDeb.departureTo && fDeb.departureFrom > fDeb.departureTo);
  const badAmount = !!(fDeb.minAmount && fDeb.maxAmount && Number(fDeb.minAmount) > Number(fDeb.maxAmount));
  const active = FILTERS.filter(([k]) => (f[k] || '') !== '');

  useEffect(() => {
    adminGet<{ content: { tourId: number; tourCode: string; tourName: string; isActive: boolean }[] }>(`${TOUR_API}?page=0&size=100&sortBy=tourName&sortDir=asc`)
      .then(d => {
        const opt = (t: { tourId: number; tourCode: string; tourName: string }, hidden: boolean) =>
          ({ value: String(t.tourId), label: `${t.tourCode} · ${t.tourName}${hidden ? ' (đang ẩn)' : ''}` });
        setTourOpts([...d.content.filter(t => t.isActive).map(t => opt(t, false)), ...d.content.filter(t => !t.isActive).map(t => opt(t, true))]);
      })
      .catch(e => console.error('Không tải được danh sách tour', e));
  }, []);

  useEffect(() => { setPage(0); }, [kw, fDeb, perPage]);

  /** Tham số lọc dùng chung cho danh sách + xuất Excel */
  const filterParams = useCallback(() => {
    const p = new URLSearchParams();
    if (kw) p.set('keyword', kw);
    FILTERS.forEach(([k]) => {
      const v = fDeb[k] || '';
      if (v === '') return;
      if (badDate && (k === 'departureFrom' || k === 'departureTo')) return;
      if (badAmount && (k === 'minAmount' || k === 'maxAmount')) return;
      p.set(k, v);
    });
    p.set('sort', `${sort.col},${sort.asc ? 'asc' : 'desc'}`);
    return p;
  }, [kw, fDeb, badDate, badAmount, sort]);

  const fetchList = useCallback(async () => {
    setLoading(true);
    const p = filterParams();
    p.set('page', String(page));
    p.set('size', String(perPage));
    try {
      const data = await adminGet<{ content: Booking[]; page?: PageInfo }>(`${API}?${p}`);
      if (data.content.length === 0 && page > 0) { setPage(x => x - 1); return; }
      setRows(data.content);
      setInfo(readPageInfo(data));
      setError(null);
    } catch (e) {
      setError(apiErrorText(e, 'Không tải được danh sách đơn đặt.'));
    } finally {
      setLoading(false);
    }
  }, [filterParams, page, perPage]);
  useEffect(() => { fetchList(); }, [fetchList, reload]);

  /* ----- Xem ----- */
  async function openView(id: number) {
    setView({ open: true, d: null });
    try { setView({ open: true, d: await adminGet<Booking>(`${API}/${id}`) }); }
    catch (e) { setView({ open: true, d: null, err: apiErrorText(e, 'Không tải được đơn đặt.') }); }
  }

  /* ----- Sửa: liên hệ, ghi chú, thông tin hành khách (không đổi số / loại khách) ----- */
  async function openEdit(id: number) {
    setView(v => ({ ...v, open: false }));
    setForm(null);
    setInv({});
    setEdit({ open: true, d: null });
    try {
      const d = await adminGet<Booking>(`${API}/${id}`);
      if (!isEditable(d.bookingStatus)) {
        setEdit({ open: false, d: null });
        Swal.fire({ icon: 'info', title: 'Không sửa được đơn', confirmButtonText: 'Đã hiểu',
          html: `Đơn <b>${esc(d.bookingCode)}</b> đã ${d.bookingStatus === 'CANCELLED' ? 'huỷ' : 'hoàn thành'}, chỉ có thể xem.` });
        return;
      }
      setEdit({ open: true, d });
      setForm({
        name: d.contactName || '', phone: d.contactPhone || '', email: d.contactEmail || '', address: d.contactAddress || '', note: d.note || '',
        pax: (d.participants || []).map(p => ({
          participantId: p.participantId, type: p.participantType, singleRoom: p.singleRoom,
          fullName: p.fullName || '', dateOfBirth: p.dateOfBirth || '', gender: p.gender === 'FEMALE' ? 'FEMALE' : 'MALE', phone: p.phoneNumber || '',
        })),
      });
    } catch (e) {
      setEdit({ open: true, d: null, err: apiErrorText(e, 'Không kết nối được tới máy chủ.') });
    }
  }

  const setField = (k: keyof Omit<EditForm, 'pax'>, v: string) => { setForm(x => x && ({ ...x, [k]: v })); setInv(x => ({ ...x, [k]: false })); };
  const setPax = (i: number, k: keyof EditPax, v: string) => {
    setForm(x => x && ({ ...x, pax: x.pax.map((p, j) => (j === i ? { ...p, [k]: v } : p)) }));
    setInv(x => ({ ...x, [`${k}${i}`]: false }));
  };

  async function onSave(e: FormEvent) {
    e.preventDefault();
    const d = edit.d;
    if (!d || !form) return;
    const errs: Record<string, string | boolean> = {
      name: !form.name.trim(),
      phone: !PHONE_RE.test(form.phone.replace(/\s/g, '')),
      email: !EMAIL_RE.test(form.email.trim()),
    };
    form.pax.forEach((p, i) => {
      const t = PARTICIPANT_TYPE[p.type];
      let dobMsg = '';
      if (!p.dateOfBirth) dobMsg = 'Vui lòng nhập ngày sinh';
      else if (t && d.departureDate) {
        const age = ageAt(p.dateOfBirth, d.departureDate);
        if (age < t.minAge || age > t.maxAge) dobMsg = `${t.text} phải ${t.minAge}–${t.maxAge === 120 ? '...' : t.maxAge} tuổi lúc khởi hành (hiện ${age})`;
      }
      const phone = p.phone.replace(/\s/g, '');
      errs[`fullName${i}`] = !p.fullName.trim();
      errs[`dateOfBirth${i}`] = dobMsg || false;
      errs[`phone${i}`] = p.type === 'ADULT' && !!phone && !PHONE_RE.test(phone);
    });
    setInv(errs);
    if (Object.values(errs).some(Boolean)) {
      setTimeout(() => {
        const first = document.querySelector<HTMLElement>('#editModal .is-invalid');
        first?.scrollIntoView({ block: 'center', behavior: 'smooth' });
        first?.focus({ preventScroll: true });
      });
      return;
    }
    setSaving(true);
    try {
      await adminRequest(`${API}/${d.bookingId}`, {
        method: 'PUT',
        body: {
          contactName: form.name.trim(), contactPhone: normPhone(form.phone), contactEmail: form.email.trim(),
          contactAddress: form.address.trim() || null, note: form.note.trim() || null,
          participants: form.pax.map(p => {
            const phone = p.type === 'ADULT' ? p.phone.replace(/\s/g, '') : '';   // trẻ em / trẻ nhỏ không có SĐT
            return { participantId: p.participantId, fullName: p.fullName.trim(), dateOfBirth: p.dateOfBirth, gender: p.gender, phoneNumber: phone ? normPhone(phone) : null };
          }),
        },
      });
      setEdit({ open: false, d: null });
      toastOk('Đã cập nhật đơn ' + d.bookingCode);
      setReload(x => x + 1);
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Không cập nhật được đơn', text: apiErrorText(err, 'Vui lòng thử lại.') });
    } finally {
      setSaving(false);
    }
  }

  /* ----- Đổi trạng thái ----- */
  async function patchStatus(b: Booking, action: 'complete' | 'cancel', okMsg: string, errTitle: string) {
    try {
      await adminRequest(`${API}/${b.bookingId}/${action}`, { method: 'PATCH' });
      toastOk(okMsg);
      setReload(x => x + 1);
    } catch (e) {
      Swal.fire({ icon: 'error', title: errTitle, text: apiErrorText(e, 'Vui lòng thử lại.') });
    }
  }
  async function complete(b: Booking) {
    const end = b.returnDate || b.departureDate;   // chưa có ngày về → lấy ngày đi
    if (end && end > todayIso()) {
      const running = b.departureDate && b.departureDate <= todayIso();
      Swal.fire({ icon: 'info', title: 'Chưa thể hoàn thành', confirmButtonText: 'Đã hiểu',
        html: `Đơn <b>${esc(b.bookingCode)}</b> ${running ? 'đang diễn ra, tour chưa kết thúc' : 'chưa khởi hành'}.` });
      return;
    }
    const r = await Swal.fire({
      icon: 'question', title: 'Đánh dấu hoàn thành?', showCancelButton: true, confirmButtonText: 'Hoàn thành', cancelButtonText: 'Đóng', confirmButtonColor: '#4154f1',
      html: `Đơn <b>${esc(b.bookingCode)}</b> sẽ chuyển sang <b>Đã hoàn thành</b>.<br><small class="text-muted">Đơn hoàn thành không sửa / huỷ được nữa.</small>`,
    });
    if (r.isConfirmed) patchStatus(b, 'complete', 'Đã hoàn thành đơn ' + b.bookingCode, 'Không hoàn thành được đơn');
  }
  async function cancel(b: Booking) {
    if (await confirmBox({ title: 'Huỷ đơn đặt?', html: `Đơn <b>${esc(b.bookingCode)}</b> sẽ bị huỷ.`, confirmText: 'Huỷ đơn', danger: true }))
      patchStatus(b, 'cancel', 'Đã huỷ đơn ' + b.bookingCode, 'Không huỷ được đơn');
  }

  /* ----- Xuất PDF / Excel ----- */
  async function exportPdf(b: { bookingId: number; bookingCode: string }) {
    Swal.fire({ title: 'Đang tạo phiếu PDF...', html: `Đơn <b>${esc(b.bookingCode)}</b>`, allowOutsideClick: false, didOpen: () => Swal.showLoading() });
    try {
      await downloadFile(`${API}/${b.bookingId}/pdf`, getToken(), `Phieu_dat_tour_${b.bookingCode}.pdf`);
      Swal.close();
      toastOk('Đã xuất phiếu ' + b.bookingCode);
    } catch (e) {
      Swal.fire({ icon: 'error', title: 'Không xuất được PDF', text: apiErrorText(e, 'Vui lòng thử lại.') });
    }
  }
  async function exportExcel() {
    Swal.fire({ title: 'Đang tạo file Excel...', html: 'Vui lòng chờ trong giây lát.', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
    try {
      await downloadFile(`${API}/export?${filterParams()}`, getToken(), 'Don_dat_tour.xlsx');
      Swal.close();
      toastOk('Xuất Excel thành công');
    } catch (e) {
      Swal.fire({ icon: 'error', title: 'Không xuất được file', text: apiErrorText(e, 'Không thể tải file Excel lúc này!') });
    }
  }

  /** Chỉ hiện hành động dùng được với trạng thái hiện tại */
  const menu = (b: Booking): MenuEntry[] => {
    const editable = isEditable(b.bookingStatus);
    return [
      { icon: 'bi-eye text-info', label: 'Xem chi tiết', onClick: () => openView(b.bookingId) },
      { icon: 'bi-pencil-square text-warning', label: 'Sửa', onClick: () => openEdit(b.bookingId), hidden: !editable },
      { icon: 'bi-filetype-pdf text-secondary', label: 'Xuất PDF', onClick: () => exportPdf(b) },
      { icon: 'bi-flag text-primary', label: 'Hoàn thành', onClick: () => complete(b), hidden: !(b.bookingStatus === 'CONFIRMED' && b.paymentStatus === 'PAID') },
      { divider: true, hidden: !editable },
      { icon: 'bi-x-circle', label: 'Hủy đơn', onClick: () => cancel(b), className: 'text-danger', hidden: !editable },
    ];
  };

  const chipText = (k: string, v: string) => {
    if (k === 'tourId') return tourOpts.find(o => o.value === v)?.label || v;
    if (k === 'bookingStatus') return BOOKING_STATUS[v]?.text || v;
    if (k === 'paymentStatus') return PAYMENT_STATUS[v]?.text || v;
    if (k === 'minAmount' || k === 'maxAmount') return fmtMoney(Number(v));
    return fmtDate(v);
  };
  const onSort = (c: string) => { setSort(s => nextSort(s, c)); setPage(0); };
  const setFv = (k: string, v: string) => setF(x => ({ ...x, [k]: v }));
  const vd = view.d;

  return (
    <main id="main" className="main">
      <BodyClass name="pg-admin-bookings" />
      <div className="pagetitle">
        <h1>Quản lý đơn đặt tour</h1>
        <nav>
          <ol className="breadcrumb">
            <li className="breadcrumb-item"><Link href="/admin">Trang chủ</Link></li>
            <li className="breadcrumb-item">Kinh doanh</li>
            <li className="breadcrumb-item active">Đơn đặt tour</li>
          </ol>
        </nav>
      </div>

      <section className="section">
        <div className="card">
          <div className="card-body">
            <div className="d-flex justify-content-between align-items-center mt-3 mb-3 flex-wrap gap-2">
              <h5 className="card-title p-0 m-0">Danh sách đơn đặt tour</h5>
              <button type="button" className="btn-export" onClick={exportExcel} title="Xuất danh sách (theo bộ lọc đang áp dụng) ra file Excel">
                <i className="bi bi-file-earmark-excel" /> Xuất Excel
              </button>
            </div>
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
                    <input type="text" className="form-control border-start-0" id="searchInput" placeholder="Mã đơn, tên, SĐT, email khách..." style={{ minWidth: 260 }}
                      value={keyword} onChange={e => setKeyword(e.target.value)} />
                  </div>
                </div>
                <FilterButton count={active.length} onClick={() => setFilterOpen(true)} />
              </div>
            </div>
            <ActiveFilterBar chips={active.map(([k, l]) => ({ key: k, label: l, text: chipText(k, f[k]) }))} onRemove={k => setFv(k, '')} onClear={() => setF({})} />
            <div className="border-bottom mb-3" />

            <div className="table-wrapper">
              <TableLoading show={loading} />
              <div className="table-responsive">
                <table className="table table-hover align-middle" id="bookingTable">
                  <thead>
                    <tr>
                      <SortTh col="bookingCode" sort={sort} onSort={onSort} style={{ width: 150 }}>Mã đơn</SortTh>
                      <SortTh col="createdAt" sort={sort} onSort={onSort} style={{ width: 120 }}>Ngày đặt</SortTh>
                      <SortTh col="contactName" sort={sort} onSort={onSort} style={{ minWidth: 170 }}>Khách hàng</SortTh>
                      <th style={{ width: 200, minWidth: 200 }}>Tour</th>
                      <SortTh col="departureDate" sort={sort} onSort={onSort} style={{ width: 140 }}>Ngày khởi hành</SortTh>
                      <SortTh col="totalPeople" sort={sort} onSort={onSort} className="text-center" style={{ width: 100 }}>Số khách</SortTh>
                      <SortTh col="totalAmount" sort={sort} onSort={onSort} className="text-end" style={{ width: 130 }}>Tổng tiền</SortTh>
                      <th className="text-center" style={{ width: 130 }}>Trạng thái</th>
                      <th className="text-center" style={{ width: 140 }}>TT Thanh toán</th>
                      <th className="text-center" style={{ width: 90 }}>Hành động</th>
                    </tr>
                  </thead>
                  <tbody>
                    {error ? (
                      <tr><td colSpan={10} className="text-center text-danger py-4"><i className="bi bi-exclamation-triangle me-2" />{error}</td></tr>
                    ) : !rows ? (
                      <tr><td colSpan={10} className="text-center py-4">Đang tải dữ liệu...</td></tr>
                    ) : !rows.length ? (
                      <tr><td colSpan={10} className="text-center text-muted py-5"><i className="bi bi-inbox fs-3 d-block mb-2 opacity-50" />
                        {kw || active.length ? 'Không có đơn nào khớp bộ lọc.' : 'Chưa có đơn đặt tour nào.'}</td></tr>
                    ) : rows.map(b => {
                      const cancelled = b.bookingStatus === 'CANCELLED';
                      const created = splitDateTime(b.createdAt);
                      return (
                        <tr key={b.bookingId} className={cx(cancelled && 'row-cancelled')}>
                          <td><span className="code-text">{b.bookingCode}</span></td>
                          <td><div className="date-main">{created.date}</div><div className="date-sub">{created.time}</div></td>
                          <td>
                            <div className="contact-name" title={b.contactName}>{b.contactName}</div>
                            <div className="date-sub"><i className="bi bi-telephone me-1" />{b.contactPhone || '—'}</div>
                          </td>
                          <td><div className="tour-ellipsis" title={b.tourName}>{b.tourName}</div></td>
                          <td><div className="date-main">{fmtDate(b.departureDate)}</div></td>
                          <td className="text-center"><span className="guest-pill"><i className="bi bi-people" />{b.totalPeople ?? 0}</span></td>
                          <td className="text-end"><span className={cx('price-text', cancelled && 'money-cancelled')}>{fmtMoney(b.totalAmount)}</span></td>
                          <td className="text-center"><Badge map={BOOKING_STATUS} k={b.bookingStatus} /></td>
                          <td className="text-center"><Badge map={PAYMENT_STATUS} k={b.paymentStatus} /></td>
                          <td className="text-center"><ActionMenu items={menu(b)} label={`Hành động đơn ${b.bookingCode}`} /></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            <Pagination info={info} unit="đơn" onPage={setPage} error={!!error} />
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
            <div className="col-md-12">
              <label className="form-label" htmlFor="filterTour">Tour</label>
              <SearchSelect id="filterTour" value={f.tourId || ''} options={tourOpts} onChange={v => setFv('tourId', v as string)} />
            </div>
            <div className="col-md-6">
              <label className="form-label" htmlFor="filterBookingStatus">Trạng thái</label>
              <select className="form-select" id="filterBookingStatus" value={f.bookingStatus || ''} onChange={e => setFv('bookingStatus', e.target.value)}>
                <option value="">Tất cả</option>
                {['CONFIRMED', 'CANCELLED', 'COMPLETED'].map(k => <option key={k} value={k}>{BOOKING_STATUS[k].text}</option>)}
              </select>
            </div>
            <div className="col-md-6">
              <label className="form-label" htmlFor="filterPaymentStatus">Thanh toán</label>
              <select className="form-select" id="filterPaymentStatus" value={f.paymentStatus || ''} onChange={e => setFv('paymentStatus', e.target.value)}>
                <option value="">Tất cả</option>
                {Object.entries(PAYMENT_STATUS).map(([k, m]) => <option key={k} value={k}>{m.text}</option>)}
              </select>
            </div>
            <div className="col-md-12">
              <label className="form-label" htmlFor="filterFromDate">Ngày khởi hành</label>
              <div className="input-group">
                <input type="date" className={cx('form-control', badDate && 'is-invalid')} id="filterFromDate" aria-label="Từ ngày" value={f.departureFrom || ''} onChange={e => setFv('departureFrom', e.target.value)} />
                <span className="input-group-text">–</span>
                <input type="date" className={cx('form-control', badDate && 'is-invalid')} id="filterToDate" aria-label="Đến ngày" value={f.departureTo || ''} onChange={e => setFv('departureTo', e.target.value)} />
              </div>
              {badDate && <div className="small text-danger mt-1"><i className="bi bi-exclamation-circle me-1" />Từ ngày không được sau đến ngày.</div>}
            </div>
            <div className="col-md-12">
              <label className="form-label" htmlFor="filterMinAmount">Tổng tiền (₫)</label>
              <div className="input-group">
                <MoneyInput className={cx('form-control', badAmount && 'is-invalid')} id="filterMinAmount" placeholder="Từ" aria-label="Tổng tiền từ" maxLength={15}
                  value={f.minAmount || ''} onChange={v => setFv('minAmount', v)} />
                <span className="input-group-text">–</span>
                <MoneyInput className={cx('form-control', badAmount && 'is-invalid')} id="filterMaxAmount" placeholder="Đến" aria-label="Tổng tiền đến" maxLength={15}
                  value={f.maxAmount || ''} onChange={v => setFv('maxAmount', v)} />
              </div>
              {badAmount && <div className="small text-danger mt-1"><i className="bi bi-exclamation-circle me-1" />Tổng tiền &quot;từ&quot; không được lớn hơn &quot;đến&quot;.</div>}
            </div>
          </div>
        </div>
        <div className="modal-footer justify-content-start">
          <button type="button" className="btn btn-danger" onClick={() => setF({})}>Đặt lại bộ lọc</button>
          <button type="button" className="btn btn-outline-secondary" onClick={() => setFilterOpen(false)}>Đóng</button>
        </div>
      </Modal>

      {/* ===== Xem chi tiết ===== */}
      <Modal show={view.open} onHide={() => setView(v => ({ ...v, open: false }))} id="viewModal" dialogClassName="modal-lg modal-dialog-centered modal-dialog-scrollable" labelledBy="viewModalTitle">
        <div className="modal-header">
          <h5 className="modal-title fw-bold" id="viewModalTitle">
            {vd ? <>Chi tiết đơn <span className="code-text ms-1">{vd.bookingCode}</span></> : 'Chi tiết đơn đặt tour'}
          </h5>
          <button type="button" className="btn-close" aria-label="Đóng" onClick={() => setView(v => ({ ...v, open: false }))} />
        </div>
        <div className="modal-body">
          {view.err ? <div className="text-danger text-center py-3">{view.err}</div>
            : !vd ? <div className="text-center py-4"><div className="spinner-border text-primary" /></div>
            : <BookingDetail d={vd} />}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-outline-secondary" onClick={() => setView(v => ({ ...v, open: false }))}>Đóng</button>
          {vd && <button type="button" className="btn btn-outline-secondary" onClick={() => exportPdf(vd)}><i className="bi bi-filetype-pdf me-1" />Xuất PDF</button>}
          {vd && isEditable(vd.bookingStatus) && <button type="button" className="btn btn-warning" onClick={() => openEdit(vd.bookingId)}><i className="bi bi-pencil-square me-1" />Sửa</button>}
        </div>
      </Modal>

      {/* ===== Sửa ===== */}
      <Modal show={edit.open} onHide={() => setEdit(v => ({ ...v, open: false }))} id="editModal" staticBackdrop dialogClassName="modal-lg modal-dialog-centered modal-dialog-scrollable" labelledBy="editModalTitle">
        <form noValidate onSubmit={onSave} style={{ display: 'contents' }}>
          <div className="modal-header">
            <h5 className="modal-title fw-bold" id="editModalTitle">
              {edit.d ? <>Sửa đơn <span className="code-text ms-1">{edit.d.bookingCode}</span></> : 'Sửa đơn đặt tour'}
            </h5>
            <button type="button" className="btn-close" aria-label="Đóng" onClick={() => setEdit(v => ({ ...v, open: false }))} />
          </div>
          <div className="modal-body">
            {edit.err ? <div className="text-danger text-center py-3">{edit.err}</div>
              : !edit.d || !form ? <div className="text-center py-4"><div className="spinner-border text-primary" /></div>
              : (
                <>
                  <div className="alert alert-light border small py-2 mb-3">
                    <i className="bi bi-info-circle me-1 text-primary" />
                    {edit.d.tourName} · <span className="code-text">{edit.d.scheduleCode || ''}</span> · khởi hành {fmtDate(edit.d.departureDate)}.
                    {' '}Số khách, loại khách và giá không đổi được ở đây.
                  </div>
                  <div className="section-label mb-2">Người liên hệ</div>
                  <div className="row g-3 mb-3">
                    <Field id="eName" label="Họ tên" req invalid={!!inv.name} err="Vui lòng nhập họ tên">
                      <input className={cx('form-control', inv.name && 'is-invalid')} id="eName" maxLength={255} value={form.name} onChange={e => setField('name', e.target.value)} />
                    </Field>
                    <Field id="ePhone" label="Số điện thoại" req invalid={!!inv.phone} err="SĐT gồm 10 số, bắt đầu bằng 0 hoặc +84">
                      <input className={cx('form-control', inv.phone && 'is-invalid')} id="ePhone" maxLength={12} value={form.phone} onChange={e => setField('phone', e.target.value)} />
                    </Field>
                    <Field id="eEmail" label="Email" req invalid={!!inv.email} err="Email không hợp lệ">
                      <input type="email" className={cx('form-control', inv.email && 'is-invalid')} id="eEmail" maxLength={255} value={form.email} onChange={e => setField('email', e.target.value)} />
                    </Field>
                    <Field id="eAddress" label="Địa chỉ">
                      <input className="form-control" id="eAddress" maxLength={255} value={form.address} onChange={e => setField('address', e.target.value)} />
                    </Field>
                    <div className="col-12">
                      <label className="form-label" htmlFor="eNote">Ghi chú</label>
                      <textarea className="form-control" id="eNote" rows={2} maxLength={2000} value={form.note} onChange={e => setField('note', e.target.value)} />
                    </div>
                  </div>
                  <div className="section-label mb-2">Hành khách ({form.pax.length})</div>
                  {!form.pax.length && <div className="text-muted small fst-italic">Đơn chưa có hành khách.</div>}
                  {form.pax.map((p, i) => {
                    const r = dobRange(p.type, edit.d!.departureDate);
                    const adult = p.type === 'ADULT';   // chỉ người lớn có SĐT
                    return (
                      <div key={p.participantId} className="edit-pax">
                        <div className="edit-pax-head">
                          <span className="pax-index">{i + 1}</span>
                          <span className="pax-tag type">{PARTICIPANT_TYPE[p.type]?.text || p.type}</span>
                          {p.singleRoom && <span className="pax-tag single">Phòng đơn</span>}
                        </div>
                        <div className="row g-2">
                          <div className={adult ? 'col-md-5' : 'col-md-6'}>
                            <label className="form-label">Họ tên <span className="req">*</span></label>
                            <input className={cx('form-control form-control-sm', inv[`fullName${i}`] && 'is-invalid')} maxLength={100} value={p.fullName} onChange={e => setPax(i, 'fullName', e.target.value)} />
                            <div className="invalid-feedback">Vui lòng nhập họ tên</div>
                          </div>
                          <div className={adult ? 'col-md-3' : 'col-md-4'}>
                            <label className="form-label">Ngày sinh <span className="req">*</span></label>
                            <input type="date" className={cx('form-control form-control-sm', inv[`dateOfBirth${i}`] && 'is-invalid')} min={r.min} max={r.max}
                              value={p.dateOfBirth} onChange={e => setPax(i, 'dateOfBirth', e.target.value)} />
                            <div className="invalid-feedback">{typeof inv[`dateOfBirth${i}`] === 'string' ? inv[`dateOfBirth${i}`] : 'Vui lòng nhập ngày sinh'}</div>
                          </div>
                          <div className="col-md-2">
                            <label className="form-label">Giới tính</label>
                            <select className="form-select form-select-sm" value={p.gender} onChange={e => setPax(i, 'gender', e.target.value)}>
                              <option value="MALE">Nam</option><option value="FEMALE">Nữ</option>
                            </select>
                          </div>
                          {adult && (
                            <div className="col-md-2">
                              <label className="form-label">SĐT</label>
                              <input className={cx('form-control form-control-sm', inv[`phone${i}`] && 'is-invalid')} maxLength={12} value={p.phone} onChange={e => setPax(i, 'phone', e.target.value)} />
                              <div className="invalid-feedback">SĐT không hợp lệ</div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </>
              )}
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-outline-secondary" onClick={() => setEdit(v => ({ ...v, open: false }))}>Huỷ</button>
            <button type="submit" className="btn btn-primary" disabled={saving || !form}>
              {saving && <span className="spinner-border spinner-border-sm me-1" />} Lưu thay đổi
            </button>
          </div>
        </form>
      </Modal>
    </main>
  );
}

function Field({ id, label, req, invalid, err, children }: { id: string; label: string; req?: boolean; invalid?: boolean; err?: string; children: ReactNode }) {
  return (
    <div className="col-md-6">
      <label className="form-label" htmlFor={id}>{label}{req && <> <span className="req">*</span></>}</label>
      {children}
      {invalid !== undefined && <div className="invalid-feedback">{err}</div>}
    </div>
  );
}

function BookingDetail({ d }: { d: Booking }) {
  const created = splitDateTime(d.createdAt);
  const money = (label: string, qty?: number, unit?: number) => (qty && qty > 0 ? (
    <div className="money-row"><span className="text-muted">{label} × {qty}</span><span>{fmtMoney(unit)} / {label === 'Phụ thu phòng đơn' ? 'phòng' : 'khách'}</span></div>
  ) : null);
  const pax = d.participants || [];
  return (
    <>
      <div className="detail-head">
        <div><div className="detail-label">Trạng thái đơn</div><Badge map={BOOKING_STATUS} k={d.bookingStatus} /></div>
        <div><div className="detail-label">Thanh toán</div><Badge map={PAYMENT_STATUS} k={d.paymentStatus} /></div>
        <div className="ms-auto text-end"><div className="detail-label">Đặt lúc</div><div className="detail-value">{created.time} {created.date}</div></div>
      </div>
      <div className="row g-4">
        <div className="col-md-6">
          <div className="detail-section-title"><i className="bi bi-person me-1" />Người liên hệ</div>
          <div className="mb-2"><div className="detail-label">Họ tên</div><div className="detail-value">{d.contactName}</div></div>
          <div className="mb-2"><div className="detail-label">Điện thoại / Email</div>
            <div className="detail-value">{d.contactPhone || '—'}</div><div className="detail-value">{d.contactEmail || '—'}</div></div>
          <div className="mb-2"><div className="detail-label">Địa chỉ</div><div className="detail-value">{d.contactAddress || '—'}</div></div>
          {d.note && <div><div className="detail-label">Ghi chú</div><div className="text-secondary small" style={{ whiteSpace: 'pre-line' }}>{d.note}</div></div>}
        </div>
        <div className="col-md-6">
          <div className="detail-section-title"><i className="bi bi-map me-1" />Chuyến đi</div>
          <div className="mb-2"><div className="detail-label">Tour</div><div className="detail-value">{d.tourName}</div></div>
          <div className="mb-2"><div className="detail-label">Mã khởi hành</div><div><span className="code-text">{d.scheduleCode || '—'}</span></div></div>
          <div className="mb-2"><div className="detail-label">Thời gian</div>
            <div className="detail-value">{weekday(d.departureDate)}, {fmtDate(d.departureDate)} → {weekday(d.returnDate)}, {fmtDate(d.returnDate)}</div></div>
          <div><div className="detail-label">Phương tiện</div><div className="detail-value">{d.transport || '—'}</div></div>
        </div>
      </div>
      <hr className="my-3" />
      <div className="detail-section-title"><i className="bi bi-cash-stack me-1" />Chi phí</div>
      <div className="row g-4">
        <div className="col-md-6">
          {money('Người lớn', d.totalAdults, d.adultPrice)}
          {money('Trẻ em', d.totalChildren, d.childPrice)}
          {money('Trẻ nhỏ', d.totalToddlers, d.toddlerPrice)}
          {money('Phụ thu phòng đơn', d.singleRoomCount, d.singleRoomSupplement)}
        </div>
        <div className="col-md-6">
          <div className="money-row"><span className="text-muted">Tạm tính</span><span>{fmtMoney(d.tempAmount)}</span></div>
          <div className="money-row">
            <span className="text-muted">Giảm giá{d.promotionCode && <> <span className="code-text">{d.promotionCode}</span></>}</span>
            <span>{Number(d.discountAmount) > 0 ? '- ' + fmtMoney(d.discountAmount) : '—'}</span>
          </div>
          <div className="money-row total"><span>Tổng tiền</span><span>{fmtMoney(d.totalAmount)}</span></div>
        </div>
      </div>
      <hr className="my-3" />
      <div className="detail-section-title"><i className="bi bi-people me-1" />Hành khách ({pax.length})</div>
      {!pax.length && <div className="text-muted small fst-italic">Chưa có thông tin hành khách.</div>}
      {pax.map((p, i) => (
        <div key={p.participantId ?? i} className="pax-row">
          <div className="pax-index">{i + 1}</div>
          <div className="flex-grow-1 min-w-0">
            <div className="fw-semibold small">
              {p.fullName}
              <span className="pax-tag type ms-1">{PARTICIPANT_TYPE[p.participantType]?.text || p.participantType}</span>
              {p.singleRoom && <span className="pax-tag single ms-1">Phòng đơn</span>}
            </div>
            <div className="text-muted" style={{ fontSize: '.78rem' }}>
              {GENDER[p.gender || ''] || p.gender || ''}
              {p.dateOfBirth && ' · ' + fmtDate(p.dateOfBirth)}
              {p.participantType === 'ADULT' && p.phoneNumber && <> · <i className="bi bi-telephone" /> {p.phoneNumber}</>}
            </div>
          </div>
        </div>
      ))}
    </>
  );
}

function esc(s: string) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}
