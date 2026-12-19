'use client';
/**
 * QUẢN LÝ THANH TOÁN — /api/admin/payments (chỉ XEM: giao dịch do webhook SePay / VNPAY tự tạo)
 *   GET ?page&size&sort=field,dir + PaymentFilterRequest · GET /{id} → PaymentDetailResponse
 */

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import '@/styles/pages/admin-payments.css';
import BodyClass from '@/components/common/BodyClass';
import Modal from '@/components/common/Modal';
import { ActiveFilterBar, FilterButton, PageTitle, Pagination, SortTh, TableLoading, apiErrorText, readPageInfo, useDebounced, type PageInfo, type SortState } from '@/components/admin/ui';
import { adminGet } from '@/lib/adminAuth';
import { cx, fmtDate } from '@/lib/format';

const API = '/api/admin/payments';

const TXN_STATUS: Record<string, { text: string; cls: string }> = {
  SUCCESS: { text: 'Thành công', cls: 'st-paid' }, PENDING: { text: 'Đang chờ', cls: 'st-pending' }, FAILED: { text: 'Thất bại', cls: 'st-cancelled' },
};
const METHOD: Record<string, { text: string; icon: string }> = {
  BANK_TRANSFER: { text: 'Chuyển khoản', icon: 'bi-bank' }, VNPAY: { text: 'VNPAY', icon: 'bi-wallet2' },
};
const BOOKING_STATUS: Record<string, { text: string; cls: string }> = {
  PENDING: { text: 'Chờ xác nhận', cls: 'st-pending' }, CONFIRMED: { text: 'Đã xác nhận', cls: 'st-confirmed' },
  CANCELLED: { text: 'Đã hủy', cls: 'st-cancelled' }, COMPLETED: { text: 'Hoàn thành', cls: 'st-completed' },
};
const PAYMENT_STATUS: Record<string, { text: string; cls: string }> = {
  PENDING: { text: 'Chưa thanh toán', cls: 'st-unpaid' }, PAID: { text: 'Đã thanh toán', cls: 'st-paid' }, REFUNDED: { text: 'Hoàn tiền', cls: 'st-refunded' },
};

const moneyFmt = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 });
const fmtMoney = (v?: number | null) => (v == null ? '—' : moneyFmt.format(v));
function splitDT(s?: string) {
  if (!s) return { date: '—', time: '' };
  const [d, t = ''] = String(s).split('T');
  return { date: fmtDate(d), time: t.slice(0, 5) };
}
const WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
function weekday(s?: string) { if (!s) return ''; const [y, m, d] = s.slice(0, 10).split('-').map(Number); return WEEKDAYS[new Date(y, m - 1, d).getDay()]; }
const Badge = ({ map, k }: { map: Record<string, { text: string; cls: string }>; k?: string }) => {
  const m = (k && map[k]) || { text: k || '—', cls: 'st-refunded' };
  return <span className={`st-badge ${m.cls}`}>{m.text}</span>;
};
/** "1500000" → "1.500.000" */
const thousands = (digits: string) => (digits ? digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : '');

interface Payment {
  paymentId: number; paymentDate: string; referenceCode?: string; transactionId?: string; bookingCode: string; customerName?: string;
  method: string; gateway?: string; amount: number; transactionStatus: string;
  bookingStatus?: string; paymentStatus?: string; tourName?: string; scheduleCode?: string; departureDate?: string;
  contactName?: string; contactPhone?: string; contactEmail?: string;
}

const FILTERS = [
  { key: 'transactionStatus', label: 'Trạng thái', options: [['SUCCESS', 'Thành công'], ['PENDING', 'Đang chờ'], ['FAILED', 'Thất bại']] },
  { key: 'method', label: 'Phương thức', options: [['BANK_TRANSFER', 'Chuyển khoản'], ['VNPAY', 'VNPAY']] },
  { key: 'fromDate', label: 'Từ ngày' }, { key: 'toDate', label: 'Đến ngày' },
  { key: 'minAmount', label: 'Số tiền từ' }, { key: 'maxAmount', label: 'Số tiền đến' },
] as { key: string; label: string; options?: string[][] }[];
const DEFAULT_SORT: SortState = { col: 'paymentDate', asc: false, user: false };

export default function PaymentsView() {
  const [page, setPage] = useState(0);
  const [perPage, setPerPage] = useState(10);
  const [keyword, setKeyword] = useState('');
  const kw = useDebounced(keyword.trim());
  const [f, setF] = useState<Record<string, string>>({});
  const [amount, setAmount] = useState({ min: '', max: '' });   // đang gõ (chỉ chữ số)
  const amountDeb = useDebounced(amount, 500);
  const [sort, setSort] = useState<SortState>(DEFAULT_SORT);
  const [rows, setRows] = useState<Payment[] | null>(null);
  const [info, setInfo] = useState<PageInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [view, setView] = useState<{ open: boolean; d: Payment | null; err?: string }>({ open: false, d: null });

  // Số tiền gõ xong 0,5s mới lọc
  useEffect(() => { setF(x => ({ ...x, minAmount: amountDeb.min, maxAmount: amountDeb.max })); }, [amountDeb]);

  const badDate = !!(f.fromDate && f.toDate && f.fromDate > f.toDate);
  const badAmount = !!(amount.min && amount.max && Number(amount.min) > Number(amount.max));
  const active = FILTERS.filter(x => (f[x.key] || '') !== '');

  useEffect(() => { setPage(0); }, [kw, f, perPage]);

  const fetchList = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (kw) params.set('keyword', kw);
    FILTERS.forEach(x => {
      const v = f[x.key] || '';
      if (v === '') return;
      if (badDate && (x.key === 'fromDate' || x.key === 'toDate')) return;   // khoảng sai → chưa lọc
      if (badAmount && (x.key === 'minAmount' || x.key === 'maxAmount')) return;
      params.set(x.key, v);
    });
    params.set('page', String(page));
    params.set('size', String(perPage));
    params.set('sort', `${sort.col},${sort.asc ? 'asc' : 'desc'}`);
    try {
      const data = await adminGet<{ content: Payment[]; page?: PageInfo }>(`${API}?${params}`);
      if (data.content.length === 0 && page > 0) { setPage(p => p - 1); return; }
      setRows(data.content);
      setInfo(readPageInfo(data));
      setError(null);
    } catch (e) {
      setError(apiErrorText(e, 'Không tải được danh sách giao dịch.'));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kw, f, page, perPage, sort]);
  useEffect(() => { fetchList(); }, [fetchList]);

  /** Bấm cùng cột → đổi chiều; cột khác: thời gian → mới nhất trước, số tiền → lớn nhất trước */
  function onSort(col: string) {
    setSort(s => (s.user && s.col === col ? { ...s, asc: !s.asc } : { col, asc: false, user: true }));
    setPage(0);
  }

  async function openView(id: number) {
    setView({ open: true, d: null });
    try { setView({ open: true, d: await adminGet<Payment>(`${API}/${id}`) }); }
    catch (e) { setView({ open: true, d: null, err: apiErrorText(e, 'Không kết nối được tới máy chủ.') }); }
  }

  function removeFilter(k: string) {
    setF(x => ({ ...x, [k]: '' }));
    if (k === 'minAmount') setAmount(a => ({ ...a, min: '' }));
    if (k === 'maxAmount') setAmount(a => ({ ...a, max: '' }));
  }
  function clearFilters() { setF({}); setAmount({ min: '', max: '' }); }

  const chipText = (x: (typeof FILTERS)[number], v: string) =>
    x.options ? x.options.find(o => o[0] === v)?.[1] || v
      : x.key.endsWith('Date') ? fmtDate(v) : fmtMoney(Number(v));

  const d = view.d;
  const field = (label: string, value: ReactNode) => <div className="mb-2"><div className="detail-label">{label}</div><div className="detail-value">{value}</div></div>;
  const code = (v?: string) => (v ? <span className="code-text">{v}</span> : '—');
  const at = d ? splitDT(d.paymentDate) : null;

  return (
    <main id="main" className="main">
      <BodyClass name="pg-admin-payments" />
      <PageTitle title="Quản lý thanh toán" crumbs={['Kinh doanh', 'Thanh toán']} />
      <section className="section">
        <div className="card">
          <div className="card-body">
            <div className="d-flex justify-content-between align-items-center mt-3 mb-3 flex-wrap gap-2">
              <h5 className="card-title p-0 m-0">Danh sách giao dịch</h5>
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
                    <input type="text" className="form-control border-start-0" id="searchInput" placeholder="Mã đơn, tên, SĐT khách, mã GD..." style={{ minWidth: 260 }}
                      value={keyword} onChange={e => setKeyword(e.target.value)} />
                  </div>
                </div>
                <FilterButton count={active.length} onClick={() => setFilterOpen(true)} />
              </div>
            </div>
            <ActiveFilterBar chips={active.map(x => ({ key: x.key, label: x.label, text: chipText(x, f[x.key]) }))} onRemove={removeFilter} onClear={clearFilters} />
            <div className="border-bottom mb-3" />

            <div className="table-wrapper">
              <TableLoading show={loading} />
              <div className="table-responsive">
                <table className="table table-hover align-middle" id="paymentTable" style={{ minWidth: 960 }}>
                  <thead>
                    <tr>
                      <SortTh col="paymentDate" sort={sort} onSort={onSort} style={{ width: 130 }}>Thời gian</SortTh>
                      <th style={{ width: 190 }}>Mã giao dịch</th>
                      <th style={{ minWidth: 190 }}>Đơn đặt tour</th>
                      <th style={{ width: 160 }}>Phương thức</th>
                      <SortTh col="amount" sort={sort} onSort={onSort} className="text-end" style={{ width: 140 }}>Số tiền</SortTh>
                      <th className="text-center" style={{ width: 130 }}>Trạng thái</th>
                      <th className="text-center" style={{ width: 80 }}>Xem</th>
                    </tr>
                  </thead>
                  <tbody>
                    {error ? (
                      <tr><td colSpan={7} className="text-center text-danger py-4"><i className="bi bi-exclamation-triangle me-2" />{error}</td></tr>
                    ) : !rows ? (
                      <tr><td colSpan={7} className="text-center py-4">Đang tải dữ liệu...</td></tr>
                    ) : !rows.length ? (
                      <tr><td colSpan={7} className="text-center text-muted py-5"><i className="bi bi-inbox fs-3 d-block mb-2 opacity-50" />
                        {kw || active.length ? 'Không có giao dịch nào khớp bộ lọc.' : 'Chưa có giao dịch nào.'}</td></tr>
                    ) : rows.map(p => {
                      const t = splitDT(p.paymentDate);
                      const ok = p.transactionStatus === 'SUCCESS';
                      return (
                        <tr key={p.paymentId}>
                          <td><div className="date-main">{t.date}</div><div className="date-sub">{t.time}</div></td>
                          <td>{p.referenceCode ? <span className="code-text">{p.referenceCode}</span> : <span className="text-muted">—</span>}</td>
                          <td>
                            <span className="code-text">{p.bookingCode}</span>
                            <div className="customer-sub mt-1" title={p.customerName}><i className="bi bi-person me-1" />{p.customerName || '—'}</div>
                          </td>
                          <td>
                            <div className="method-main"><i className={`bi ${METHOD[p.method]?.icon || 'bi-credit-card'} me-1 text-muted`} />{METHOD[p.method]?.text || p.method || '—'}</div>
                            {p.gateway && <div className="date-sub">{p.gateway}</div>}
                          </td>
                          <td className="text-end"><span className={cx('amount-in', !ok && 'muted')}>{ok ? '+ ' : ''}{fmtMoney(p.amount)}</span></td>
                          <td className="text-center"><Badge map={TXN_STATUS} k={p.transactionStatus} /></td>
                          <td className="text-center">
                            <button type="button" className="btn-view" title="Xem chi tiết" aria-label={`Xem giao dịch ${p.referenceCode || p.paymentId}`} onClick={() => openView(p.paymentId)}>
                              <i className="bi bi-eye" /></button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            <Pagination info={info} unit="giao dịch" onPage={setPage} error={!!error} />
          </div>
        </div>
      </section>

      <Modal show={filterOpen} onHide={() => setFilterOpen(false)} dialogClassName="modal-lg modal-dialog-centered" labelledBy="filterModalTitle">
        <div className="modal-header">
          <h5 className="modal-title fw-bold" id="filterModalTitle">Bộ lọc</h5>
          <button type="button" className="btn-close" aria-label="Đóng" onClick={() => setFilterOpen(false)} />
        </div>
        <div className="modal-body">
          <div className="row g-3">
            {FILTERS.filter(x => x.options).map(x => (
              <div key={x.key} className="col-md-6">
                <label className="form-label" htmlFor={'f-' + x.key}>{x.label}</label>
                <select className="form-select" id={'f-' + x.key} value={f[x.key] || ''} onChange={e => { const v = e.target.value; setF(s => ({ ...s, [x.key]: v })); }}>
                  <option value="">Tất cả</option>
                  {x.options!.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </div>
            ))}
            <div className="col-md-12">
              <label className="form-label" htmlFor="filterFromDate">Thời gian giao dịch</label>
              <div className="input-group">
                <input type="date" className={cx('form-control', badDate && 'is-invalid')} id="filterFromDate" aria-label="Từ ngày" value={f.fromDate || ''}
                  onChange={e => { const v = e.target.value; setF(s => ({ ...s, fromDate: v })); }} />
                <span className="input-group-text">–</span>
                <input type="date" className={cx('form-control', badDate && 'is-invalid')} id="filterToDate" aria-label="Đến ngày" value={f.toDate || ''}
                  onChange={e => { const v = e.target.value; setF(s => ({ ...s, toDate: v })); }} />
              </div>
              {badDate && <div className="small text-danger mt-1"><i className="bi bi-exclamation-circle me-1" />Từ ngày không được sau đến ngày.</div>}
            </div>
            <div className="col-md-12">
              <label className="form-label" htmlFor="filterMinAmount">Số tiền (₫)</label>
              <div className="input-group">
                {(['min', 'max'] as const).map((k, i) => (
                  <span key={k} style={{ display: 'contents' }}>
                    {i === 1 && <span className="input-group-text">–</span>}
                    <input type="text" inputMode="numeric" className={cx('form-control', badAmount && 'is-invalid')} id={k === 'min' ? 'filterMinAmount' : 'filterMaxAmount'}
                      placeholder={k === 'min' ? 'Từ' : 'Đến'} aria-label={k === 'min' ? 'Số tiền từ' : 'Số tiền đến'} maxLength={15} autoComplete="off"
                      value={thousands(amount[k])}
                      onChange={e => { const v = e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, ''); setAmount(a => ({ ...a, [k]: v })); }} />
                  </span>
                ))}
              </div>
              {badAmount && <div className="small text-danger mt-1"><i className="bi bi-exclamation-circle me-1" />Số tiền &quot;từ&quot; không được lớn hơn &quot;đến&quot;.</div>}
            </div>
          </div>
        </div>
        <div className="modal-footer justify-content-start">
          <button type="button" className="btn btn-danger" onClick={clearFilters}>Đặt lại bộ lọc</button>
          <button type="button" className="btn btn-outline-secondary" onClick={() => setFilterOpen(false)}>Đóng</button>
        </div>
      </Modal>

      <Modal show={view.open} onHide={() => setView(v => ({ ...v, open: false }))} dialogClassName="modal-lg modal-dialog-centered modal-dialog-scrollable" labelledBy="viewModalTitle">
        <div className="modal-header">
          <h5 className="modal-title fw-bold" id="viewModalTitle">Chi tiết giao dịch {d?.referenceCode && <span className="code-text ms-1">{d.referenceCode}</span>}</h5>
          <button type="button" className="btn-close" aria-label="Đóng" onClick={() => setView(v => ({ ...v, open: false }))} />
        </div>
        <div className="modal-body">
          {view.err ? <div className="text-danger text-center py-3">{view.err}</div>
            : !d || !at ? <div className="text-center py-4"><div className="spinner-border text-primary" /></div>
            : (
              <>
                <div className="detail-head">
                  <div><div className="detail-label">Số tiền</div><div className="detail-amount">{fmtMoney(d.amount)}</div></div>
                  <div><div className="detail-label">Trạng thái</div><Badge map={TXN_STATUS} k={d.transactionStatus} /></div>
                  <div className="ms-auto text-end"><div className="detail-label">Thời gian giao dịch</div><div className="detail-value">{at.time} {at.date}</div></div>
                </div>
                <div className="row g-4">
                  <div className="col-md-6">
                    <div className="detail-section-title"><i className="bi bi-credit-card me-1" />Giao dịch</div>
                    {field('Phương thức', METHOD[d.method]?.text || d.method || '—')}
                    {field('Ngân hàng / Cổng', d.gateway || '—')}
                    {field('Mã tham chiếu ngân hàng', code(d.referenceCode))}
                    {field(d.method === 'VNPAY' ? 'Mã giao dịch VNPAY' : 'Mã giao dịch SePay', code(d.transactionId))}
                  </div>
                  <div className="col-md-6">
                    <div className="detail-section-title"><i className="bi bi-cart-check me-1" />Đơn đặt tour</div>
                    {field('Mã đơn', code(d.bookingCode))}
                    <div className="mb-2 d-flex gap-4">
                      <div><div className="detail-label">Trạng thái đơn</div><Badge map={BOOKING_STATUS} k={d.bookingStatus} /></div>
                      <div><div className="detail-label">Thanh toán</div><Badge map={PAYMENT_STATUS} k={d.paymentStatus} /></div>
                    </div>
                    {field('Tour', d.tourName || '—')}
                    {field('Mã khởi hành', code(d.scheduleCode))}
                    {field('Ngày khởi hành', d.departureDate ? `${weekday(d.departureDate)}, ${fmtDate(d.departureDate)}` : '—')}
                  </div>
                </div>
                <hr className="my-3" />
                <div className="detail-section-title"><i className="bi bi-person me-1" />Người liên hệ</div>
                <div className="row g-3">
                  <div className="col-md-4">{field('Họ tên', d.contactName || '—')}</div>
                  <div className="col-md-4">{field('Điện thoại', d.contactPhone || '—')}</div>
                  <div className="col-md-4">{field('Email', d.contactEmail || '—')}</div>
                </div>
              </>
            )}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-outline-secondary" onClick={() => setView(v => ({ ...v, open: false }))}>Đóng</button>
        </div>
      </Modal>
    </main>
  );
}
