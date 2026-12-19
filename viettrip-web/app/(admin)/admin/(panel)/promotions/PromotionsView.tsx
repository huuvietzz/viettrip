'use client';
/**
 * Khuyến mãi — /api/admin/promotions
 *   GET ?page&size&sortBy&sortDir&keyword&isActive&discountType&tourId · GET /{id}
 *   POST · PUT /{id} · PATCH /{id}/active?value= · DELETE /{id} (chỉ khi chưa ai dùng)
 */

import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import '@/styles/pages/admin-promotions.css';
import BodyClass from '@/components/common/BodyClass';
import Modal from '@/components/common/Modal';
import Swal, { confirmBox, toastOk } from '@/components/common/swal';
import DateTimePicker from '@/components/admin/DateTimePicker';
import { ActiveFilterBar, FilterButton, MoneyInput, Pagination, SearchSelect, SortTh, TableLoading, apiErrorText, nextSort, readPageInfo, useDebounced, type Opt, type PageInfo, type SortState } from '@/components/admin/ui';
import { adminGet, adminRequest } from '@/lib/adminAuth';
import { cx } from '@/lib/format';

const API = '/api/admin/promotions';
const TOUR_API = '/api/admin/tours';

const moneyFmt = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 });
const fmtMoney = (v?: number | null) => (v == null ? '—' : moneyFmt.format(v));
/** "2026-11-01T08:30:00" → "01/11/2026 08:30" */
function fmtDateTime(s?: string) {
  if (!s) return '—';
  const [d, t = ''] = s.split('T');
  const [y, m, day] = d.split('-');
  return `${day}/${m}/${y} ${t.slice(0, 5)}`.trim();
}
/** Date → "2026-11-10T08:30" theo giờ máy */
function toLocalInput(d: Date) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

interface Promotion {
  promotionId: number; promotionCode: string; promotionName: string; description?: string;
  discountType: 'PERCENT' | 'FIXED'; discountValue: number; maxDiscountAmount?: number | null; minOrderAmount?: number;
  startDate: string; endDate: string; quantity?: number | null; maxUsesPerUser?: number; usedCount: number;
  isActive: boolean; appliesToAllTours?: boolean; tours?: { tourId: number }[];
}

const FILTERS = [['isActive', 'Trạng thái'], ['discountType', 'Loại giảm'], ['tourId', 'Tour']] as const;
const DEFAULT_SORT: SortState = { col: 'createdAt', asc: false, user: false };

interface Form {
  code: string; name: string; description: string; active: boolean; type: 'PERCENT' | 'FIXED'; value: string;
  maxDiscount: string; minOrder: string; quantity: string; perUser: string; applyAll: boolean; tours: string[]; start: string; end: string;
}
const EMPTY: Form = { code: '', name: '', description: '', active: true, type: 'PERCENT', value: '', maxDiscount: '', minOrder: '0', quantity: '', perUser: '1', applyAll: true, tours: [], start: '', end: '' };

export default function PromotionsView() {
  const [page, setPage] = useState(0);
  const [perPage, setPerPage] = useState(10);
  const [keyword, setKeyword] = useState('');
  const kw = useDebounced(keyword.trim());
  const [f, setF] = useState<Record<string, string>>({});
  const [sort, setSort] = useState<SortState>(DEFAULT_SORT);
  const [rows, setRows] = useState<Promotion[] | null>(null);
  const [info, setInfo] = useState<PageInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [filterOpen, setFilterOpen] = useState(false);
  const [tourOpts, setTourOpts] = useState<Opt[]>([]);
  const [toggling, setToggling] = useState<number | null>(null);

  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'create' | 'edit' | 'view'>('create');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [used, setUsed] = useState(0);
  const [form, setForm] = useState<Form>(EMPTY);
  const [inv, setInv] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState(false);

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

  useEffect(() => { setPage(0); }, [kw, f, perPage]);

  const fetchList = useCallback(async () => {
    setLoading(true);
    const p = new URLSearchParams({ page: String(page), size: String(perPage), sortBy: sort.col, sortDir: sort.asc ? 'asc' : 'desc' });
    if (kw) p.set('keyword', kw);
    FILTERS.forEach(([k]) => { if (f[k]) p.set(k, f[k]); });
    try {
      const data = await adminGet<{ content: Promotion[]; page?: PageInfo }>(`${API}?${p}`);
      if (data.content.length === 0 && page > 0) { setPage(x => x - 1); return; }
      setRows(data.content);
      setInfo(readPageInfo(data));
      setError(null);
    } catch (e) {
      setError(apiErrorText(e, 'Không tải được danh sách khuyến mãi.'));
    } finally {
      setLoading(false);
    }
  }, [page, perPage, sort, kw, f]);
  useEffect(() => { fetchList(); }, [fetchList, reload]);

  /* ----- Thêm / sửa / xem: dùng chung 1 form ----- */
  function openCreate() {
    setEditingId(null);
    setUsed(0);
    setInv({});
    setForm({ ...EMPTY, start: toLocalInput(new Date()) });   // mặc định bắt đầu từ bây giờ
    setMode('create');
    setOpen(true);
  }
  async function openExisting(id: number, m: 'edit' | 'view') {
    try {
      const p = await adminGet<Promotion>(`${API}/${id}`);   // bản mới nhất
      setEditingId(id);
      setUsed(p.usedCount || 0);
      setInv({});
      const n = (v?: number | null) => String(Math.round(v ?? 0));
      setForm({
        code: p.promotionCode, name: p.promotionName, description: p.description || '', active: !!p.isActive,
        type: p.discountType === 'FIXED' ? 'FIXED' : 'PERCENT', value: n(p.discountValue),
        maxDiscount: p.maxDiscountAmount != null ? n(p.maxDiscountAmount) : '', minOrder: n(p.minOrderAmount),
        quantity: p.quantity != null ? String(p.quantity) : '', perUser: String(p.maxUsesPerUser ?? 1),
        applyAll: p.appliesToAllTours !== false, tours: (p.tours || []).map(t => String(t.tourId)),
        start: (p.startDate || '').slice(0, 16), end: (p.endDate || '').slice(0, 16),
      });
      setMode(m);
      setOpen(true);
    } catch (e) {
      Swal.fire({ icon: 'error', title: 'Không mở được mã', text: apiErrorText(e, 'Không tải được mã khuyến mãi.') });
    }
  }

  const view = mode === 'view';
  const codeLocked = view || (mode === 'edit' && used > 0);
  const percent = form.type === 'PERCENT';
  const set = <K extends keyof Form>(k: K, v: Form[K]) => { setForm(x => ({ ...x, [k]: v })); setInv(x => ({ ...x, [k]: false })); };

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (view) return;
    const value = Number(form.value);
    const qty = form.quantity.trim();
    const perUser = Number(form.perUser);
    const errs: Record<string, boolean> = {
      code: !codeLocked && !/^[A-Za-z0-9_-]{1,50}$/.test(form.code.trim()),
      name: form.name.trim() === '',
      value: percent ? !(value >= 1 && value <= 100) : !(value > 0),
      quantity: qty !== '' && !(Number.isInteger(Number(qty)) && Number(qty) >= Math.max(1, used)),
      perUser: !(Number.isInteger(perUser) && perUser >= 1),
      tours: !form.applyAll && !form.tours.length,
      start: !form.start,
      end: !form.end || (!!form.start && form.end <= form.start),   // "2026-11-10T08:30" so sánh chuỗi được
    };
    setInv(errs);
    if (Object.values(errs).some(Boolean)) {
      setTimeout(() => document.querySelector('#formModal .is-invalid, #formModal .invalid-feedback.d-block')?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
      return;
    }
    setSubmitting(true);
    try {
      await adminRequest(editingId ? `${API}/${editingId}` : API, {
        method: editingId ? 'PUT' : 'POST',
        body: {
          promotionCode: form.code.trim().toUpperCase(),
          promotionName: form.name.trim(),
          description: form.description.trim() || null,
          discountType: form.type,
          discountValue: value,
          maxDiscountAmount: percent && form.maxDiscount !== '' ? Number(form.maxDiscount) : null,
          minOrderAmount: Number(form.minOrder || 0),
          startDate: form.start + ':00',
          endDate: form.end + ':59',   // hết hạn ở cuối phút đã chọn
          quantity: qty === '' ? null : Number(qty),
          maxUsesPerUser: perUser,
          isActive: form.active,
          tourIds: form.applyAll ? [] : form.tours.map(Number),
        },
      });
      setOpen(false);
      toastOk(editingId ? 'Đã cập nhật mã khuyến mãi' : 'Đã tạo mã khuyến mãi');
      if (!editingId) setPage(0);
      setReload(x => x + 1);
    } catch (err) {
      Swal.fire({ icon: 'error', title: editingId ? 'Không cập nhật được mã' : 'Không tạo được mã', text: apiErrorText(err, 'Vui lòng thử lại.') });
    } finally {
      setSubmitting(false);
    }
  }

  /* ----- Bật / tắt ngay ở cột Trạng thái ----- */
  async function toggleActive(p: Promotion, value: boolean) {
    setToggling(p.promotionId);
    setRows(r => r && r.map(x => (x.promotionId === p.promotionId ? { ...x, isActive: value } : x)));
    try {
      await adminRequest(`${API}/${p.promotionId}/active?value=${value}`, { method: 'PATCH' });
      toastOk(value ? 'Đã kích hoạt mã khuyến mãi' : 'Đã tắt mã khuyến mãi');
      if (f.isActive) setReload(x => x + 1);   // dòng vừa đổi không còn khớp bộ lọc
    } catch (e) {
      setRows(r => r && r.map(x => (x.promotionId === p.promotionId ? { ...x, isActive: !value } : x)));
      Swal.fire({ icon: 'error', title: value ? 'Không bật được mã' : 'Không tắt được mã', text: apiErrorText(e, 'Vui lòng thử lại.') });
    } finally {
      setToggling(null);
    }
  }

  async function remove(p: Promotion) {
    if (p.usedCount > 0) {
      Swal.fire({ icon: 'info', title: 'Không thể xoá mã', confirmButtonText: 'Đã hiểu',
        html: `Mã <b>${esc(p.promotionCode)}</b> đã được dùng <b>${p.usedCount}</b> lần.<br>Mã đã dùng được giữ lại để đối chiếu đơn hàng. Nếu không muốn khách dùng tiếp, hãy <b>Tắt mã</b>.` });
      return;
    }
    if (!await confirmBox({ title: 'Xoá mã khuyến mãi?', confirmText: 'Xoá', danger: true })) return;
    try {
      await adminRequest(`${API}/${p.promotionId}`, { method: 'DELETE' });
      toastOk('Đã xoá mã khuyến mãi');
      setReload(x => x + 1);
    } catch (e) {
      Swal.fire({ icon: 'error', title: 'Không xoá được mã', text: apiErrorText(e, 'Vui lòng thử lại.') });
    }
  }

  const chipText = (k: string, v: string) => {
    if (k === 'tourId') return tourOpts.find(o => o.value === v)?.label || v;
    if (k === 'isActive') return v === 'true' ? 'Đã kích hoạt' : 'Chưa kích hoạt';
    return v === 'PERCENT' ? 'Phần trăm' : 'Cố định';
  };
  const onSort = (c: string) => { setSort(s => nextSort(s, c)); setPage(0); };
  const setFv = (k: string, v: string) => setF(x => ({ ...x, [k]: v }));

  return (
    <main id="main" className="main">
      <BodyClass name="pg-admin-promotions" />
      <div className="pagetitle">
        <h1>Quản lý khuyến mãi</h1>
        <nav>
          <ol className="breadcrumb">
            <li className="breadcrumb-item"><Link href="/admin">Trang chủ</Link></li>
            <li className="breadcrumb-item">Kinh doanh</li>
            <li className="breadcrumb-item active">Khuyến mãi</li>
          </ol>
        </nav>
      </div>

      <section className="section">
        <div className="card">
          <div className="card-body">
            <div className="d-flex justify-content-between align-items-center mt-3 mb-3 flex-wrap gap-2">
              <h5 className="card-title p-0 m-0">Danh sách mã khuyến mãi</h5>
              <button type="button" className="btn btn-primary" onClick={openCreate}><i className="bi bi-plus-lg me-1" />Thêm mã khuyến mãi</button>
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
                    <input type="text" className="form-control border-start-0" id="searchInput" placeholder="Mã hoặc tên khuyến mãi..." style={{ minWidth: 260 }}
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
                <table className="table table-hover align-middle" id="promotionTable">
                  <thead>
                    <tr>
                      <SortTh col="promotionCode" sort={sort} onSort={onSort} style={{ width: 140 }}>Mã KM</SortTh>
                      <th style={{ minWidth: 200 }}>Tên khuyến mãi</th>
                      <th style={{ width: 110 }}>Loại giảm</th>
                      <SortTh col="discountValue" sort={sort} onSort={onSort} className="text-end" style={{ width: 140 }}>Giá trị</SortTh>
                      <SortTh col="usedCount" sort={sort} onSort={onSort} className="text-center" style={{ width: 140 }}>Đã dùng / Giới hạn</SortTh>
                      <SortTh col="startDate" sort={sort} onSort={onSort} style={{ width: 140 }}>Bắt đầu</SortTh>
                      <SortTh col="endDate" sort={sort} onSort={onSort} style={{ width: 140 }}>Kết thúc</SortTh>
                      <th className="text-center" style={{ width: 110 }}>Trạng thái</th>
                      <th className="text-center" style={{ width: 130 }}>Hành động</th>
                    </tr>
                  </thead>
                  <tbody>
                    {error ? (
                      <tr><td colSpan={9} className="text-center text-danger py-4"><i className="bi bi-exclamation-triangle me-2" />{error}</td></tr>
                    ) : !rows ? (
                      <tr><td colSpan={9} className="text-center py-4">Đang tải dữ liệu...</td></tr>
                    ) : !rows.length ? (
                      <tr><td colSpan={9} className="text-center text-muted py-5"><i className="bi bi-ticket-perforated fs-3 d-block mb-2 opacity-50" />
                        {kw || active.length ? 'Không có mã nào khớp bộ lọc.' : 'Chưa có mã khuyến mãi. Bấm "Thêm mã khuyến mãi" để tạo.'}</td></tr>
                    ) : rows.map(p => (
                      <tr key={p.promotionId}>
                        <td><span className={cx('promo-code', !p.isActive && 'is-off')}>{p.promotionCode}</span></td>
                        <td><div className="promo-name" title={p.promotionName}>{p.promotionName}</div></td>
                        <td>{p.discountType === 'PERCENT' ? <span className="type-badge type-percent">Phần trăm</span> : <span className="type-badge type-fixed">Cố định</span>}</td>
                        <td className="text-end"><span className="value-main">{p.discountType === 'PERCENT' ? `${Number(p.discountValue)}%` : fmtMoney(p.discountValue)}</span></td>
                        <td className="text-center"><span className="usage-text"><b>{p.usedCount}</b> / {p.quantity ?? '∞'}</span></td>
                        <td><span className="date-main">{fmtDateTime(p.startDate)}</span></td>
                        <td><span className="date-main">{fmtDateTime(p.endDate)}</span></td>
                        <td className="text-center">
                          <label className="status-switch" title={p.isActive ? 'Đã kích hoạt, bấm để tắt' : 'Chưa kích hoạt, bấm để bật'}>
                            <input type="checkbox" checked={p.isActive} disabled={toggling === p.promotionId} aria-label={`Trạng thái mã ${p.promotionCode}`}
                              onChange={e => toggleActive(p, e.target.checked)} />
                            <span className="slider" />
                          </label>
                        </td>
                        <td className="text-center">
                          <div className="d-flex justify-content-center gap-1">
                            <button className="btn btn-sm btn-outline-info" title="Xem chi tiết" onClick={() => openExisting(p.promotionId, 'view')}><i className="bi bi-eye" /></button>
                            <button className="btn btn-sm btn-outline-warning" title="Sửa" onClick={() => openExisting(p.promotionId, 'edit')}><i className="bi bi-pencil-square" /></button>
                            <button className="btn btn-sm btn-outline-danger" title="Xoá" onClick={() => remove(p)}><i className="bi bi-trash" /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <Pagination info={info} unit="mã" onPage={setPage} error={!!error} />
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
            <div className="col-md-6">
              <label className="form-label" htmlFor="filterStatus">Trạng thái</label>
              <select className="form-select" id="filterStatus" value={f.isActive || ''} onChange={e => setFv('isActive', e.target.value)}>
                <option value="">Tất cả</option><option value="true">Đã kích hoạt</option><option value="false">Chưa kích hoạt</option>
              </select>
            </div>
            <div className="col-md-6">
              <label className="form-label" htmlFor="filterType">Loại giảm</label>
              <select className="form-select" id="filterType" value={f.discountType || ''} onChange={e => setFv('discountType', e.target.value)}>
                <option value="">Tất cả</option><option value="PERCENT">Phần trăm</option><option value="FIXED">Cố định</option>
              </select>
            </div>
            <div className="col-md-12">
              <label className="form-label" htmlFor="filterTour">Tour</label>
              <SearchSelect id="filterTour" value={f.tourId || ''} options={tourOpts} onChange={v => setFv('tourId', v as string)} />
            </div>
          </div>
        </div>
        <div className="modal-footer justify-content-start">
          <button type="button" className="btn btn-danger" onClick={() => setF({})}>Đặt lại bộ lọc</button>
          <button type="button" className="btn btn-outline-secondary" onClick={() => setFilterOpen(false)}>Đóng</button>
        </div>
      </Modal>

      {/* ===== Thêm / sửa / xem ===== */}
      <Modal show={open} onHide={() => setOpen(false)} id="formModal" className={cx(view && 'is-view')} staticBackdrop
        dialogClassName="modal-lg modal-dialog-centered modal-dialog-scrollable" labelledBy="formModalTitle">
        <form noValidate onSubmit={onSubmit} style={{ display: 'contents' }}>
          <div className="modal-header">
            <h5 className="modal-title fw-bold" id="formModalTitle">
              {mode === 'create' ? 'Thêm mã khuyến mãi' : view ? 'Chi tiết khuyến mãi' : `Sửa mã ${form.code}`}
            </h5>
            <button type="button" className="btn-close" aria-label="Đóng" onClick={() => setOpen(false)} />
          </div>
          <div className="modal-body">
            {mode === 'edit' && used > 0 && (
              <div className="alert alert-warning py-2 small"><i className="bi bi-lock me-1" /> Mã đã được dùng <b>{used}</b> lần: không đổi được mã, tổng số lần sử dụng không được nhỏ hơn số lần đã dùng.</div>
            )}
            <div className="form-section">
              <div className="form-section-title">Thông tin cơ bản</div>
              <div className="row g-3">
                <div className="col-md-12">
                  <label className="form-label" htmlFor="formName">Tên khuyến mãi <span className="req">*</span></label>
                  <input type="text" className={cx('form-control', inv.name && 'is-invalid')} id="formName" maxLength={255} placeholder="VD: Vui xuân đón Tết 2027" disabled={view}
                    value={form.name} onChange={e => set('name', e.target.value)} />
                  <div className="invalid-feedback">Vui lòng nhập tên khuyến mãi.</div>
                </div>
                <div className="col-md-7">
                  <label className="form-label" htmlFor="formCode">Mã khuyến mãi <span className="req">*</span></label>
                  <input type="text" className={cx('form-control', inv.code && 'is-invalid')} id="formCode" maxLength={50} autoComplete="off" placeholder="VD: TET2027" disabled={codeLocked}
                    value={form.code} onChange={e => set('code', e.target.value)} />
                  <div className="invalid-feedback">Chỉ gồm chữ không dấu, số, &quot;-&quot; và &quot;_&quot; (tối đa 50 ký tự).</div>
                </div>
                <div className="col-md-5">
                  <label className="form-label d-block" htmlFor="formActive">Kích hoạt</label>
                  <div className="form-check form-switch active-field">
                    <input className="form-check-input" type="checkbox" role="switch" id="formActive" disabled={view} checked={form.active} onChange={e => set('active', e.target.checked)} />
                  </div>
                </div>
                <div className="col-12">
                  <label className="form-label" htmlFor="formDescription">Mô tả</label>
                  <textarea className="form-control" id="formDescription" rows={2} maxLength={255} disabled={view} placeholder="VD: Giảm 10% tối đa 1.000.000đ cho đơn từ 5.000.000đ"
                    value={form.description} onChange={e => set('description', e.target.value)} />
                </div>
              </div>
            </div>

            <div className="form-section">
              <div className="form-section-title">Cài đặt giảm giá</div>
              <div className="row g-3">
                <div className="col-12">
                  <label className="form-label d-block">Loại giảm</label>
                  <div className="btn-group type-switch" role="group" aria-label="Loại giảm">
                    <input type="radio" className="btn-check" name="formType" id="typePercent" disabled={view} checked={percent}
                      onChange={() => { set('type', 'PERCENT'); set('value', ''); }} />
                    <label className="btn btn-outline-primary" htmlFor="typePercent"><i className="bi bi-percent me-1" />Phần trăm</label>
                    <input type="radio" className="btn-check" name="formType" id="typeFixed" disabled={view} checked={!percent}
                      onChange={() => { set('type', 'FIXED'); set('value', ''); }} />
                    <label className="btn btn-outline-primary" htmlFor="typeFixed"><i className="bi bi-cash me-1" />Cố định</label>
                  </div>
                </div>
                <div className="col-md-4">
                  <label className="form-label" htmlFor="formValue">Giá trị giảm <span className="req">*</span></label>
                  <div className="input-group has-validation">
                    {percent ? (
                      <input type="text" className={cx('form-control', inv.value && 'is-invalid')} id="formValue" inputMode="numeric" autoComplete="off" maxLength={3} placeholder="VD: 10" disabled={view}
                        value={form.value} onChange={e => set('value', e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 3))} />
                    ) : (
                      <MoneyInput className={cx('form-control', inv.value && 'is-invalid')} id="formValue" maxLength={19} placeholder="VD: 500.000" disabled={view}
                        value={form.value} onChange={v => set('value', v.slice(0, 15))} />
                    )}
                    <span className="input-group-text">{percent ? '%' : '₫'}</span>
                    <div className="invalid-feedback">{percent ? 'Giảm từ 1 đến 100%.' : 'Vui lòng nhập số tiền giảm lớn hơn 0.'}</div>
                  </div>
                </div>
                {percent && (
                  <div className="col-md-4">
                    <label className="form-label" htmlFor="formMaxDiscount">Giảm tối đa</label>
                    <div className="input-group">
                      <MoneyInput className="form-control price-input" id="formMaxDiscount" maxLength={19} placeholder="Không giới hạn" disabled={view}
                        value={form.maxDiscount} onChange={v => set('maxDiscount', v.slice(0, 15))} />
                      <span className="input-group-text">₫</span>
                    </div>
                    <div className="field-hint">Để trống nếu không giới hạn.</div>
                  </div>
                )}
                <div className="col-md-4">
                  <label className="form-label" htmlFor="formMinOrder">Đơn tối thiểu</label>
                  <div className="input-group">
                    <MoneyInput className="form-control price-input" id="formMinOrder" maxLength={19} disabled={view}
                      value={form.minOrder} onChange={v => set('minOrder', v.slice(0, 15))} />
                    <span className="input-group-text">₫</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="form-section">
              <div className="form-section-title">Giới hạn sử dụng</div>
              <div className="row g-3">
                <div className="col-md-4">
                  <label className="form-label" htmlFor="formQuantity">Tổng số lần sử dụng</label>
                  <input type="number" className={cx('form-control', inv.quantity && 'is-invalid')} id="formQuantity" min={Math.max(1, used)} step="1" placeholder="Không giới hạn" disabled={view}
                    value={form.quantity} onChange={e => set('quantity', e.target.value)} />
                  <div className="invalid-feedback">{used > 0 ? `Tổng số lần sử dụng không được nhỏ hơn ${used} (số lần đã dùng).` : 'Tổng số lần sử dụng phải từ 1 trở lên.'}</div>
                  <div className="field-hint">Để trống nếu không giới hạn.</div>
                </div>
                <div className="col-md-4">
                  <label className="form-label" htmlFor="formPerUser">Số lần / khách hàng <span className="req">*</span></label>
                  <input type="number" className={cx('form-control', inv.perUser && 'is-invalid')} id="formPerUser" min="1" step="1" disabled={view}
                    value={form.perUser} onChange={e => set('perUser', e.target.value)} />
                  <div className="invalid-feedback">Phải từ 1 trở lên.</div>
                </div>
                <div className="col-md-4">
                  <label className="form-label">Đã sử dụng</label>
                  <div className="readonly-box">{used}</div>
                </div>
              </div>
            </div>

            <div className="form-section">
              <div className="form-section-title">Áp dụng cho tour</div>
              <div className="row g-3">
                <div className="col-12">
                  <div className="form-check form-check-inline">
                    <input className="form-check-input" type="radio" name="applyMode" id="applyAll" disabled={view} checked={form.applyAll} onChange={() => set('applyAll', true)} />
                    <label className="form-check-label" htmlFor="applyAll">Tất cả tour</label>
                  </div>
                  <div className="form-check form-check-inline">
                    <input className="form-check-input" type="radio" name="applyMode" id="applySome" disabled={view} checked={!form.applyAll}
                      onChange={() => { set('applyAll', false); setInv(x => ({ ...x, tours: false })); }} />
                    <label className="form-check-label" htmlFor="applySome">Chỉ một số tour</label>
                  </div>
                </div>
                {!form.applyAll && (
                  <div className="col-12">
                    <label className="form-label" htmlFor="formTours">Chọn tour <span className="req">*</span></label>
                    <SearchSelect id="formTours" multiple value={form.tours} options={tourOpts} placeholder="Chọn tour áp dụng..." disabled={view} invalid={inv.tours}
                      onChange={v => set('tours', v as string[])} />
                    {inv.tours && <div className="invalid-feedback d-block">Vui lòng chọn ít nhất 1 tour.</div>}
                  </div>
                )}
              </div>
            </div>

            <div className="form-section">
              <div className="form-section-title">Thời gian áp dụng</div>
              <div className="row g-3">
                <div className="col-md-6">
                  <label className="form-label" htmlFor="formStart">Ngày bắt đầu <span className="req">*</span></label>
                  <DateTimePicker id="formStart" value={form.start} disabled={view} invalid={inv.start} onChange={v => set('start', v)} />
                  {inv.start && <div className="invalid-feedback d-block">Vui lòng chọn ngày bắt đầu.</div>}
                </div>
                <div className="col-md-6">
                  <label className="form-label" htmlFor="formEnd">Ngày kết thúc <span className="req">*</span></label>
                  <DateTimePicker id="formEnd" value={form.end} disabled={view} invalid={inv.end} onChange={v => set('end', v)} />
                  {inv.end && <div className="invalid-feedback d-block">{!form.end ? 'Vui lòng chọn ngày kết thúc.' : 'Ngày kết thúc phải sau ngày bắt đầu.'}</div>}
                </div>
              </div>
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-outline-secondary" onClick={() => setOpen(false)}>{view ? 'Đóng' : 'Huỷ'}</button>
            {view && <button type="button" className="btn btn-warning" onClick={() => setMode('edit')}><i className="bi bi-pencil-square me-1" />Sửa</button>}
            {!view && (
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting && <span className="spinner-border spinner-border-sm me-1" />} <span>{mode === 'create' ? 'Tạo mã' : 'Lưu thay đổi'}</span>
              </button>
            )}
          </div>
        </form>
      </Modal>
    </main>
  );
}

function esc(s: string) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}
