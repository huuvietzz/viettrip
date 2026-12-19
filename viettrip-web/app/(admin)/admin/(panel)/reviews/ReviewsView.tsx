'use client';
/**
 * QUẢN LÝ ĐÁNH GIÁ — /api/admin/reviews
 *   GET ?page&size&sort=field,dir + ReviewFilterRequest · GET /{id} · GET /tour-ratings
 *   PATCH /{id}/hide {hiddenReason} · PATCH /{id}/unhide · PUT /{id}/response {adminResponse} (trống = xoá)
 * Không có "xoá đánh giá": đánh giá là dữ liệu của khách, vi phạm thì ẨN kèm lý do.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import '@/styles/pages/admin-reviews.css';
import BodyClass from '@/components/common/BodyClass';
import Modal from '@/components/common/Modal';
import Swal, { confirmBox, toastOk } from '@/components/common/swal';
import { ActionMenu, ActiveFilterBar, FilterButton, PageTitle, Pagination, SortTh, TableLoading, apiErrorText, readPageInfo, useDebounced, type PageInfo, type SortState } from '@/components/admin/ui';
import { adminGet, adminRequest } from '@/lib/adminAuth';
import { cx, fmtDate } from '@/lib/format';

const API = '/api/admin/reviews';
const RATING_TEXT = ['', 'Rất tệ', 'Tệ', 'Bình thường', 'Tốt', 'Tuyệt vời'];

interface Row {
  reviewId: number; createdAt: string; customerName?: string; bookingCode: string; tourName: string; rating: number;
  comment?: string; replied: boolean; hidden: boolean;
}
interface Detail extends Row {
  updatedAt?: string; hiddenReason?: string; adminResponse?: string; contactName?: string; contactPhone?: string; contactEmail?: string;
  scheduleCode?: string; departureDate?: string; returnDate?: string;
}

function splitDT(s?: string) {
  if (!s) return { date: '—', time: '' };
  const [d, t = ''] = String(s).split('T');
  return { date: fmtDate(d), time: t.slice(0, 5) };
}
const fmtDT = (s?: string) => { const x = splitDT(s); return `${x.time} ${x.date}`.trim(); };
const Stars = ({ n, size = '' }: { n: number; size?: string }) => (
  <span className={`rv-stars ${size}`} aria-label={`${n} trên 5 sao`}>
    {[1, 2, 3, 4, 5].map(i => <i key={i} className={cx('bi bi-star-fill', i > n && 'off')} />)}
  </span>
);
const HiddenBadge = ({ hidden }: { hidden: boolean }) => hidden
  ? <span className="st-badge st-refunded">Đã ẩn</span> : <span className="st-badge st-paid">Hiển thị</span>;

const FILTERS = [
  { key: 'tourId', label: 'Tour' },
  { key: 'rating', label: 'Số sao' },
  { key: 'hidden', label: 'Trạng thái' },
  { key: 'replied', label: 'Phản hồi' },
  { key: 'fromDate', label: 'Từ ngày', date: true },
  { key: 'toDate', label: 'Đến ngày', date: true },
];
const OPTIONS: Record<string, [string, string][]> = {
  rating: [['5', '5 sao'], ['4', '4 sao'], ['3', '3 sao'], ['2', '2 sao'], ['1', '1 sao']],
  hidden: [['false', 'Đang hiển thị'], ['true', 'Đã ẩn']],
  replied: [['true', 'Đã phản hồi'], ['false', 'Chưa phản hồi']],
};
const DEFAULT_SORT: SortState = { col: 'createdAt', asc: false, user: false };

export default function ReviewsView() {
  const [page, setPage] = useState(0);
  const [perPage, setPerPage] = useState(10);
  const [keyword, setKeyword] = useState('');
  const kw = useDebounced(keyword.trim());
  const [f, setF] = useState<Record<string, string>>({});
  // Mở từ báo cáo (?tourId=) → lọc sẵn theo tour
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('tourId');
    if (t && /^\d+$/.test(t)) setF(x => ({ ...x, tourId: t }));
  }, []);
  const [sort, setSort] = useState<SortState>(DEFAULT_SORT);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [info, setInfo] = useState<PageInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [tours, setTours] = useState<{ tourId: number; tourName: string; averageRating: number; totalReviews: number }[]>([]);
  const [filterOpen, setFilterOpen] = useState(false);

  const [view, setView] = useState<{ open: boolean; d: Detail | null; err?: string }>({ open: false, d: null });
  const lastDetail = useRef<Detail | null>(null);
  const [reply, setReply] = useState<{ open: boolean; row: Row | null; id: number | null }>({ open: false, row: null, id: null });
  const [replyText, setReplyText] = useState('');
  const [hadReply, setHadReply] = useState(false);
  const [replyErr, setReplyErr] = useState<string | null>(null);
  const [replyBusy, setReplyBusy] = useState<'save' | 'delete' | null>(null);
  const replyRef = useRef<HTMLTextAreaElement>(null);

  const badDate = !!(f.fromDate && f.toDate && f.fromDate > f.toDate);
  const active = FILTERS.filter(x => (f[x.key] || '') !== '');

  useEffect(() => { setPage(0); }, [kw, f, perPage]);

  // Ô lọc Tour: chỉ các tour đã có đánh giá, kèm điểm TB
  useEffect(() => { adminGet<typeof tours>(`${API}/tour-ratings`).then(setTours).catch(() => { /* vẫn lọc được bằng ô tìm kiếm */ }); }, []);

  const fetchList = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (kw) params.set('keyword', kw);
    FILTERS.forEach(x => { const v = f[x.key] || ''; if (v === '' || (badDate && x.date)) return; params.set(x.key, v); });
    params.set('page', String(page));
    params.set('size', String(perPage));
    params.set('sort', `${sort.col},${sort.asc ? 'asc' : 'desc'}`);
    try {
      const data = await adminGet<{ content: Row[]; page?: PageInfo }>(`${API}?${params}`);
      if (data.content.length === 0 && page > 0) { setPage(p => p - 1); return; }
      setRows(data.content);
      setInfo(readPageInfo(data));
      setError(null);
    } catch (e) {
      setError(apiErrorText(e, 'Không tải được danh sách đánh giá.'));
    } finally {
      setLoading(false);
    }
  }, [kw, f, badDate, page, perPage, sort]);
  useEffect(() => { fetchList(); }, [fetchList, reload]);

  /** Bấm cùng cột → đổi chiều; cột mới: ngày → mới nhất trước, số sao → THẤP nhất trước (đánh giá xấu cần xem trước) */
  function onSort(col: string) {
    setSort(s => (s.user && s.col === col ? { ...s, asc: !s.asc } : { col, asc: col === 'rating', user: true }));
    setPage(0);
  }

  /* ----- Xem chi tiết ----- */
  async function openView(id: number) {
    setView({ open: true, d: null });
    try {
      const d = await adminGet<Detail>(`${API}/${id}`);
      lastDetail.current = d;
      setView({ open: true, d });
    } catch (e) {
      setView({ open: true, d: null, err: apiErrorText(e, 'Không tải được đánh giá.') });
    }
  }

  /* ----- Phản hồi ----- */
  async function openReply(id: number) {
    const row = rows?.find(r => r.reviewId === id) || null;
    let current = lastDetail.current && lastDetail.current.reviewId === id ? lastDetail.current.adminResponse || '' : undefined;
    if (current === undefined && row?.replied) {   // mở từ bảng: tải phản hồi hiện có
      try { current = (await adminGet<Detail>(`${API}/${id}`)).adminResponse || ''; } catch { /* admin tự nhập lại */ }
    }
    setReplyText(current ?? '');
    setHadReply(!!current);
    setReplyErr(null);
    setView(v => ({ ...v, open: false }));
    setReply({ open: true, row, id });
    setTimeout(() => replyRef.current?.focus(), 50);
  }
  async function saveReply(text: string) {
    setReplyBusy(text === '' ? 'delete' : 'save');
    try {
      await adminRequest(`${API}/${reply.id}/response`, { method: 'PUT', body: { adminResponse: text } });
      setReply(r => ({ ...r, open: false }));
      lastDetail.current = null;
      toastOk(text ? 'Đã lưu phản hồi' : 'Đã xoá phản hồi');
      setReload(x => x + 1);
    } catch (e) {
      setReplyErr(apiErrorText(e, 'Không lưu được phản hồi.'));
    } finally {
      setReplyBusy(null);
    }
  }

  /* ----- Ẩn / hiện lại ----- */
  async function patch(id: number, action: 'hide' | 'unhide', body: unknown, okMsg: string, errTitle: string) {
    try {
      await adminRequest(`${API}/${id}/${action}`, { method: 'PATCH', body: body ?? undefined });
      toastOk(okMsg);
      lastDetail.current = null;
      setReload(x => x + 1);
    } catch (e) {
      Swal.fire({ icon: 'error', title: errTitle, text: apiErrorText(e, 'Vui lòng thử lại.') });
    }
  }
  async function hideReview(id: number) {
    setView(v => ({ ...v, open: false }));
    const { value: reason, isConfirmed } = await Swal.fire({
      icon: 'warning', title: 'Ẩn đánh giá?',
      html: 'Đánh giá sẽ không hiển thị trên trang tour. Khách vẫn thấy đánh giá của mình kèm lý do ẩn.',
      input: 'select',
      inputOptions: {
        'Ngôn từ không phù hợp': 'Ngôn từ không phù hợp', 'Spam / quảng cáo': 'Spam / quảng cáo',
        'Chứa thông tin cá nhân': 'Chứa thông tin cá nhân', 'Nội dung không liên quan đến tour': 'Nội dung không liên quan đến tour',
        __other: 'Lý do khác...',
      },
      inputPlaceholder: 'Chọn lý do ẩn', showCancelButton: true, confirmButtonText: 'Tiếp tục', cancelButtonText: 'Huỷ', confirmButtonColor: '#dc3545',
      inputValidator: v => (!v ? 'Vui lòng chọn lý do' : null),
    });
    if (!isConfirmed) return;
    let finalReason = reason as string;
    if (reason === '__other') {
      const other = await Swal.fire({
        title: 'Lý do ẩn', input: 'text', inputAttributes: { maxlength: '255' }, inputPlaceholder: 'Nhập lý do...',
        showCancelButton: true, confirmButtonText: 'Ẩn đánh giá', cancelButtonText: 'Huỷ', confirmButtonColor: '#dc3545',
        inputValidator: v => (!v.trim() ? 'Vui lòng nhập lý do' : null),
      });
      if (!other.isConfirmed) return;
      finalReason = String(other.value).trim();
    }
    await patch(id, 'hide', { hiddenReason: finalReason }, 'Đã ẩn đánh giá', 'Không ẩn được đánh giá');
  }
  async function unhideReview(id: number) {
    setView(v => ({ ...v, open: false }));
    const r = await Swal.fire({
      icon: 'question', title: 'Hiện lại đánh giá?', text: 'Đánh giá sẽ hiển thị lại trên trang tour.',
      showCancelButton: true, confirmButtonText: 'Hiện lại', cancelButtonText: 'Huỷ', confirmButtonColor: '#198754',
    });
    if (r.isConfirmed) await patch(id, 'unhide', null, 'Đã hiện lại đánh giá', 'Không hiện lại được đánh giá');
  }

  const chipText = (key: string, v: string) => {
    if (key === 'tourId') return tours.find(t => String(t.tourId) === v)?.tourName || v;
    if (key === 'fromDate' || key === 'toDate') return fmtDate(v);
    return OPTIONS[key]?.find(o => o[0] === v)?.[1] || v;
  };
  const d = view.d;
  const edited = d && d.updatedAt && d.createdAt && d.updatedAt.slice(0, 16) !== d.createdAt.slice(0, 16);
  const field = (label: string, value: React.ReactNode) => <div className="mb-2"><div className="detail-label">{label}</div><div className="detail-value">{value}</div></div>;
  const setFilter = (k: string) => (e: React.ChangeEvent<HTMLSelectElement | HTMLInputElement>) => { const v = e.target.value; setF(x => ({ ...x, [k]: v })); };

  return (
    <main id="main" className="main">
      <BodyClass name="pg-admin-reviews" />
      <PageTitle title="Quản lý đánh giá" crumbs={['Quản lý chung', 'Đánh giá']} />
      <section className="section">
        <div className="card">
          <div className="card-body">
            <div className="d-flex justify-content-between align-items-center mt-3 mb-3 flex-wrap gap-2">
              <h5 className="card-title p-0 m-0">Danh sách đánh giá</h5>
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
                    <input type="text" className="form-control border-start-0" id="searchInput" placeholder="Nội dung, tên khách, mã đơn, tên tour..." style={{ minWidth: 280 }}
                      value={keyword} onChange={e => setKeyword(e.target.value)} />
                  </div>
                </div>
                <FilterButton count={active.length} onClick={() => setFilterOpen(true)} />
              </div>
            </div>
            <ActiveFilterBar chips={active.map(x => ({ key: x.key, label: x.label, text: chipText(x.key, f[x.key]) }))}
              onRemove={k => setF(x => ({ ...x, [k]: '' }))} onClear={() => setF({})} />
            <div className="border-bottom mb-3" />

            <div className="table-wrapper">
              <TableLoading show={loading} />
              <div className="table-responsive">
                <table className="table table-hover align-middle" id="reviewTable" style={{ minWidth: 1080 }}>
                  <thead>
                    <tr>
                      <SortTh col="createdAt" sort={sort} onSort={onSort} style={{ width: 110 }}>Ngày gửi</SortTh>
                      <th style={{ width: 180 }}>Khách hàng</th>
                      <th style={{ width: 230 }}>Tour</th>
                      <SortTh col="rating" sort={sort} onSort={onSort} style={{ width: 110 }}>Đánh giá</SortTh>
                      <th>Nội dung</th>
                      <th style={{ width: 120 }}>Phản hồi</th>
                      <th className="text-center" style={{ width: 120 }}>Trạng thái</th>
                      <th className="text-center" style={{ width: 80 }}>Hành động</th>
                    </tr>
                  </thead>
                  <tbody>
                    {error ? (
                      <tr><td colSpan={8} className="text-center text-danger py-4"><i className="bi bi-exclamation-triangle me-2" />{error}</td></tr>
                    ) : !rows ? (
                      <tr><td colSpan={8} className="text-center py-4">Đang tải dữ liệu...</td></tr>
                    ) : !rows.length ? (
                      <tr><td colSpan={8} className="text-center text-muted py-5"><i className="bi bi-chat-square-text fs-3 d-block mb-2 opacity-50" />
                        {kw || active.length ? 'Không có đánh giá nào khớp bộ lọc.' : 'Chưa có đánh giá nào.'}</td></tr>
                    ) : rows.map(r => {
                      const at = splitDT(r.createdAt);
                      return (
                        <tr key={r.reviewId} className={cx(r.hidden && 'row-hidden')}>
                          <td><div className="date-main">{at.date}</div><div className="date-sub">{at.time}</div></td>
                          <td><div className="customer-name" title={r.customerName}>{r.customerName || '—'}</div><span className="code-text">{r.bookingCode}</span></td>
                          <td><div className="tour-name rv-tour" title={r.tourName}>{r.tourName}</div></td>
                          <td><Stars n={r.rating} /></td>
                          <td>{r.comment ? <div className="rv-comment" title={r.comment}>{r.comment}</div> : <div className="rv-comment empty">Không có bình luận</div>}</td>
                          <td>{r.replied
                            ? <span className="reply-yes"><i className="bi bi-check2-circle me-1" />Đã phản hồi</span>
                            : <span className="reply-no"><i className="bi bi-hourglass-split me-1" />Chưa phản hồi</span>}</td>
                          <td className="text-center"><HiddenBadge hidden={r.hidden} /></td>
                          <td className="text-center">
                            <ActionMenu label={`Hành động đánh giá ${r.reviewId}`} items={[
                              { icon: 'bi-eye text-info', label: 'Xem chi tiết', onClick: () => openView(r.reviewId) },
                              { icon: 'bi-reply text-primary', label: r.replied ? 'Sửa phản hồi' : 'Phản hồi', onClick: () => openReply(r.reviewId) },
                              { divider: true },
                              r.hidden
                                ? { icon: 'bi-eye text-success', label: 'Hiện lại', onClick: () => unhideReview(r.reviewId) }
                                : { icon: 'bi-eye-slash', label: 'Ẩn đánh giá', onClick: () => hideReview(r.reviewId), className: 'text-danger' },
                            ]} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            <Pagination info={info} unit="đánh giá" onPage={setPage} error={!!error} />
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
              <label className="form-label" htmlFor="filterTour">Tour <span className="text-muted small">(điểm thấp xếp trước)</span></label>
              <select className="form-select" id="filterTour" value={f.tourId || ''} onChange={setFilter('tourId')}>
                <option value="">Tất cả tour</option>
                {tours.map(t => <option key={t.tourId} value={t.tourId}>{t.tourName} (★ {t.totalReviews ? t.averageRating.toFixed(1) : '—'} · {t.totalReviews} đánh giá)</option>)}
              </select>
            </div>
            {(['rating', 'hidden', 'replied'] as const).map(k => (
              <div key={k} className="col-md-4">
                <label className="form-label" htmlFor={'f-' + k}>{FILTERS.find(x => x.key === k)!.label}</label>
                <select className="form-select" id={'f-' + k} value={f[k] || ''} onChange={setFilter(k)}>
                  <option value="">Tất cả</option>
                  {OPTIONS[k].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </div>
            ))}
            <div className="col-md-12">
              <label className="form-label" htmlFor="filterFromDate">Ngày gửi</label>
              <div className="input-group">
                <input type="date" className={cx('form-control', badDate && 'is-invalid')} id="filterFromDate" aria-label="Từ ngày" value={f.fromDate || ''} onChange={setFilter('fromDate')} />
                <span className="input-group-text">–</span>
                <input type="date" className={cx('form-control', badDate && 'is-invalid')} id="filterToDate" aria-label="Đến ngày" value={f.toDate || ''} onChange={setFilter('toDate')} />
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

      {/* ===== Chi tiết ===== */}
      <Modal show={view.open} onHide={() => setView(v => ({ ...v, open: false }))} dialogClassName="modal-lg modal-dialog-centered modal-dialog-scrollable" labelledBy="viewModalTitle">
        <div className="modal-header">
          <h5 className="modal-title fw-bold" id="viewModalTitle">Chi tiết đánh giá</h5>
          <button type="button" className="btn-close" aria-label="Đóng" onClick={() => setView(v => ({ ...v, open: false }))} />
        </div>
        <div className="modal-body">
          {view.err ? <div className="text-danger text-center py-3">{view.err}</div>
            : !d ? <div className="text-center py-4"><div className="spinner-border text-primary" /></div>
            : (
              <>
                <div className="detail-head">
                  <div>
                    <div className="detail-label">Đánh giá</div>
                    <div className="d-flex align-items-center gap-2"><Stars n={d.rating} size="lg" /><b>{RATING_TEXT[d.rating] || ''}</b></div>
                  </div>
                  <div><div className="detail-label">Trạng thái</div><HiddenBadge hidden={d.hidden} /></div>
                  <div className="ms-auto text-end">
                    <div className="detail-label">Gửi lúc</div>
                    <div className="detail-value">{fmtDT(d.createdAt)}{edited && <div className="date-sub">sửa lúc {fmtDT(d.updatedAt)}</div>}</div>
                  </div>
                </div>
                {d.hidden && <div className="detail-hidden mb-3"><i className="bi bi-eye-slash me-1" /><b>Lý do ẩn:</b> {d.hiddenReason || '—'}</div>}
                <div className="detail-section-title"><i className="bi bi-chat-quote me-1" />Nội dung</div>
                <div className="detail-quote mb-3">{d.comment || <span className="text-muted fst-italic">Không có bình luận</span>}</div>
                <div className="detail-section-title"><i className="bi bi-reply me-1" />Phản hồi của VietTrip</div>
                <div className="mb-3">{d.adminResponse ? <div className="detail-reply">{d.adminResponse}</div> : <span className="text-muted small">Chưa phản hồi.</span>}</div>
                <hr />
                <div className="row g-3">
                  <div className="col-md-6">
                    <div className="detail-section-title"><i className="bi bi-person me-1" />Khách hàng</div>
                    {field('Họ tên', d.contactName || '—')}
                    {field('Điện thoại', d.contactPhone || '—')}
                    {field('Email', d.contactEmail || '—')}
                  </div>
                  <div className="col-md-6">
                    <div className="detail-section-title"><i className="bi bi-map me-1" />Chuyến đi</div>
                    {field('Mã đơn', <span className="code-text">{d.bookingCode}</span>)}
                    {field('Tour', d.tourName)}
                    {field('Mã khởi hành', <span className="code-text">{d.scheduleCode || '—'}</span>)}
                    {field('Ngày đi - về', `${fmtDate(d.departureDate)} → ${fmtDate(d.returnDate)}`)}
                  </div>
                </div>
              </>
            )}
        </div>
        <div className="modal-footer">
          {d && (d.hidden
            ? <button type="button" className="btn btn-outline-success me-auto" onClick={() => unhideReview(d.reviewId)}><i className="bi bi-eye me-1" />Hiện lại</button>
            : <button type="button" className="btn btn-outline-danger me-auto" onClick={() => hideReview(d.reviewId)}><i className="bi bi-eye-slash me-1" />Ẩn đánh giá</button>)}
          <button type="button" className="btn btn-outline-secondary" onClick={() => setView(v => ({ ...v, open: false }))}>Đóng</button>
          {d && <button type="button" className="btn btn-primary" onClick={() => openReply(d.reviewId)}><i className="bi bi-reply me-1" />{d.adminResponse ? 'Sửa phản hồi' : 'Phản hồi'}</button>}
        </div>
      </Modal>

      {/* ===== Phản hồi ===== */}
      <Modal show={reply.open} onHide={() => setReply(r => ({ ...r, open: false }))} dialogClassName="modal-dialog-centered" labelledBy="replyModalTitle">
        <div className="modal-header">
          <h5 className="modal-title fw-bold" id="replyModalTitle">{hadReply ? 'Sửa phản hồi' : 'Phản hồi đánh giá'}</h5>
          <button type="button" className="btn-close" aria-label="Đóng" onClick={() => setReply(r => ({ ...r, open: false }))} />
        </div>
        <div className="modal-body">
          {reply.row && (
            <div className="mb-3">
              <div className="d-flex align-items-center gap-2 mb-1"><Stars n={reply.row.rating} /><b>{reply.row.customerName || ''}</b></div>
              <div className="rv-comment" style={{ maxWidth: 'none' }}>{reply.row.comment || <span className="text-muted fst-italic">Không có bình luận</span>}</div>
            </div>
          )}
          <label className="form-label" htmlFor="replyText">Nội dung phản hồi <span className="text-muted small">(hiển thị công khai dưới đánh giá)</span></label>
          <textarea ref={replyRef} className="form-control" id="replyText" maxLength={1000} value={replyText} onChange={e => setReplyText(e.target.value)} />
          <div className="d-flex justify-content-between mt-1">
            {replyErr && <span className="small text-danger">{replyErr}</span>}{' '}
            <span className="char-count ms-auto">{replyText.length}/1000</span>
          </div>
        </div>
        <div className="modal-footer">
          {hadReply && (
            <button type="button" className="btn btn-outline-danger me-auto" disabled={!!replyBusy} onClick={async () => {
              if (await confirmBox({ title: 'Xoá phản hồi?', text: 'Phản hồi sẽ không còn hiển thị dưới đánh giá.', confirmText: 'Xoá', danger: true })) saveReply('');
            }}>{replyBusy === 'delete' ? <><span className="spinner-border spinner-border-sm me-1" />Đang lưu...</> : 'Xoá phản hồi'}</button>
          )}
          <button type="button" className="btn btn-outline-secondary" onClick={() => setReply(r => ({ ...r, open: false }))}>Huỷ</button>
          <button type="button" className="btn btn-primary" disabled={!!replyBusy} onClick={() => {
            const t = replyText.trim();
            if (!t) { setReplyErr('Vui lòng nhập nội dung phản hồi.'); return; }
            saveReply(t);
          }}>{replyBusy === 'save' ? <><span className="spinner-border spinner-border-sm me-1" />Đang lưu...</> : 'Lưu phản hồi'}</button>
        </div>
      </Modal>
    </main>
  );
}
