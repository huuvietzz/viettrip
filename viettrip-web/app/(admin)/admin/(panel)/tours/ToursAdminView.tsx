'use client';
/**
 * Quản lý tour — /api/admin/tours
 *   GET ?page&size&sortBy&sortDir&keyword&categoryId&locationId&isActive&tourClass&isFeatured&minPrice&maxPrice
 *   PATCH /{id}/status?active= · DELETE /{id} (chỉ khi chưa có booking)
 * Thêm / sửa / xem: trang /admin/tour-form
 */

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import '@/styles/pages/admin-tours.css';
import BodyClass from '@/components/common/BodyClass';
import Modal from '@/components/common/Modal';
import Swal, { confirmBox, toastOk } from '@/components/common/swal';
import { ActiveFilterBar, FilterButton, MoneyInput, PageTitle, Pagination, SearchSelect, SortTh, TableLoading, apiErrorText, nextSort, readPageInfo, useDebounced, type Opt, type PageInfo, type SortState } from '@/components/admin/ui';
import { adminGet, adminRequest } from '@/lib/adminAuth';
import { cx } from '@/lib/format';

const API = '/api/admin/tours';
const moneyFmt = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 });
const fmtMoney = (v?: number | null) => (v == null ? '—' : moneyFmt.format(v));

interface Tour {
  tourId: number; tourCode: string; tourName: string; thumbnailUrl?: string; categoryName?: string; categoryActive?: boolean;
  locationName?: string; locationActive?: boolean; basePrice?: number; isActive: boolean;
}

const SELECTS: Record<string, { label: string; options: [string, string][] }> = {
  isActive: { label: 'Trạng thái', options: [['true', 'Đã kích hoạt'], ['false', 'Chưa kích hoạt']] },
  tourClass: { label: 'Dòng tour', options: [['BUDGET', 'Tiết kiệm'], ['STANDARD', 'Tiêu chuẩn'], ['PREMIUM', 'Cao cấp'], ['GOOD_PRICE', 'Giá tốt']] },
  isFeatured: { label: 'Tour nổi bật', options: [['true', 'Nổi bật'], ['false', 'Không nổi bật']] },
};
const FILTER_ORDER = [
  ['categoryId', 'Danh mục'], ['locationId', 'Điểm đến'], ['isActive', 'Trạng thái'], ['tourClass', 'Dòng tour'],
  ['isFeatured', 'Tour nổi bật'], ['minPrice', 'Giá từ'], ['maxPrice', 'Giá đến'],
] as const;
const DEFAULT_SORT: SortState = { col: 'createdAt', asc: false, user: false };

function Thumb({ url }: { url?: string }) {
  const [broken, setBroken] = useState(false);
  // eslint-disable-next-line @next/next/no-img-element
  return url && !broken ? <img src={url} alt="" className="tour-thumb" onError={() => setBroken(true)} /> : <div className="tour-thumb-empty"><i className="bi bi-image" /></div>;
}

export default function ToursAdminView() {
  const [page, setPage] = useState(0);
  const [perPage, setPerPage] = useState(10);
  const [keyword, setKeyword] = useState('');
  const kw = useDebounced(keyword.trim());
  const [f, setF] = useState<Record<string, string>>({});
  const [price, setPrice] = useState({ min: '', max: '' });
  const priceDeb = useDebounced(price, 500);
  const [sort, setSort] = useState<SortState>(DEFAULT_SORT);
  const [rows, setRows] = useState<Tour[] | null>(null);
  const [info, setInfo] = useState<PageInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [filterOpen, setFilterOpen] = useState(false);
  const [cats, setCats] = useState<Opt[]>([]);
  const [locs, setLocs] = useState<Opt[]>([]);
  const [busy, setBusy] = useState<number | null>(null);

  const badPrice = !!(price.min && price.max && Number(price.min) > Number(price.max));
  useEffect(() => { if (!badPrice) setF(x => ({ ...x, minPrice: priceDeb.min, maxPrice: priceDeb.max })); }, [priceDeb, badPrice]);
  const active = FILTER_ORDER.filter(([k]) => (f[k] || '') !== '');

  // Thông báo từ trang thêm / sửa tour
  useEffect(() => {
    const flash = sessionStorage.getItem('tour_flash');
    if (flash) { sessionStorage.removeItem('tour_flash'); toastOk(flash); }
  }, []);

  // Danh mục / điểm đến (lấy cả mục đang ẩn để admin lọc được)
  useEffect(() => {
    adminGet<{ content: { categoryId: number; categoryName: string; isActive: boolean }[] }>('/api/admin/categories?page=0&size=100&sortBy=displayOrder&sortDir=asc')
      .then(d => setCats(d.content.map(c => ({ value: String(c.categoryId), label: c.categoryName + (c.isActive ? '' : ' (đang ẩn)') })))).catch(console.error);
    adminGet<{ content: { locationId: number; locationName: string; isActive: boolean }[] }>('/api/admin/locations?page=0&size=100&sortBy=locationName&sortDir=asc')
      .then(d => setLocs(d.content.map(l => ({ value: String(l.locationId), label: l.locationName + (l.isActive ? '' : ' (đang ẩn)') })))).catch(console.error);
  }, []);

  useEffect(() => { setPage(0); }, [kw, f, perPage]);

  const fetchList = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ page: String(page), size: String(perPage), sortBy: sort.col, sortDir: sort.asc ? 'asc' : 'desc' });
    if (kw) params.set('keyword', kw);
    FILTER_ORDER.forEach(([k]) => { const v = f[k] || ''; if (v !== '') params.set(k, v); });
    try {
      const data = await adminGet<{ content: Tour[]; page?: PageInfo }>(`${API}?${params}`);
      if (data.content.length === 0 && page > 0) { setPage(p => p - 1); return; }
      setRows(data.content);
      setInfo(readPageInfo(data));
      setError(null);
    } catch (e) {
      setError(apiErrorText(e, 'Không tải được danh sách tour.'));
    } finally {
      setLoading(false);
    }
  }, [page, perPage, sort, kw, f]);
  useEffect(() => { fetchList(); }, [fetchList, reload]);

  async function toggleStatus(t: Tour, act: boolean) {
    setBusy(t.tourId);
    setRows(rs => rs && rs.map(r => (r.tourId === t.tourId ? { ...r, isActive: act } : r)));
    try {
      await adminRequest(`${API}/${t.tourId}/status?active=${act}`, { method: 'PATCH' });
      toastOk(act ? 'Đã hiển thị tour' : 'Đã ẩn tour');
      if (f.isActive) setReload(x => x + 1);
    } catch (e) {
      setRows(rs => rs && rs.map(r => (r.tourId === t.tourId ? { ...r, isActive: !act } : r)));
      Swal.fire({ icon: 'error', title: 'Không đổi được trạng thái', text: apiErrorText(e, 'Vui lòng thử lại.') });
    } finally {
      setBusy(null);
    }
  }

  async function remove(t: Tour) {
    if (!await confirmBox({ title: 'Xoá tour ?', confirmText: 'Xoá', danger: true })) return;
    setBusy(t.tourId);
    try {
      await adminRequest(`${API}/${t.tourId}`, { method: 'DELETE' });
      toastOk('Đã xoá tour');
      setReload(x => x + 1);
    } catch (e) {
      Swal.fire({ icon: 'error', title: 'Không xoá được tour', text: apiErrorText(e, 'Vui lòng thử lại.') });
    } finally {
      setBusy(null);
    }
  }

  function removeFilter(k: string) {
    setF(x => ({ ...x, [k]: '' }));
    if (k === 'minPrice') setPrice(p => ({ ...p, min: '' }));
    if (k === 'maxPrice') setPrice(p => ({ ...p, max: '' }));
  }
  function clearFilters() { setF({}); setPrice({ min: '', max: '' }); }
  const chipText = (k: string, v: string) => {
    if (k === 'categoryId') return cats.find(o => o.value === v)?.label || v;
    if (k === 'locationId') return locs.find(o => o.value === v)?.label || v;
    if (k === 'minPrice' || k === 'maxPrice') return v.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' ₫';
    return SELECTS[k]?.options.find(o => o[0] === v)?.[1] || v;
  };
  const onSort = (c: string) => { setSort(s => nextSort(s, c)); setPage(0); };

  return (
    <main id="main" className="main">
      <BodyClass name="pg-admin-tours" />
      <PageTitle title="Quản lý tour" crumbs={['Sản phẩm', 'Tour']} />
      <section className="section">
        <div className="card">
          <div className="card-body">
            <div className="d-flex justify-content-between align-items-center mt-3 mb-3 flex-wrap gap-2">
              <h5 className="card-title p-0 m-0">Danh sách tour</h5>
              <Link href="/admin/tour-form" className="btn btn-primary"><i className="bi bi-plus-lg me-1" />Thêm tour</Link>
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
                    <input type="text" className="form-control border-start-0" id="searchInput" placeholder="Mã, tên tour..." style={{ minWidth: 240 }}
                      value={keyword} onChange={e => setKeyword(e.target.value)} />
                  </div>
                </div>
                <FilterButton count={active.length} onClick={() => setFilterOpen(true)} />
              </div>
            </div>
            <ActiveFilterBar chips={active.map(([k, l]) => ({ key: k, label: l, text: chipText(k, f[k]) }))} onRemove={removeFilter} onClear={clearFilters} />
            <div className="border-bottom mb-3" />

            <div className="table-wrapper">
              <TableLoading show={loading} />
              <div className="table-responsive">
                <table className="table table-hover align-middle" id="tourTable" style={{ minWidth: 1120 }}>
                  <thead>
                    <tr>
                      <th style={{ width: 90 }}>Ảnh</th>
                      <SortTh col="tourCode" sort={sort} onSort={onSort} style={{ width: 120 }}>Mã tour</SortTh>
                      <SortTh col="tourName" sort={sort} onSort={onSort} style={{ minWidth: 220 }}>Tên tour</SortTh>
                      <th style={{ width: 150 }}>Danh mục</th>
                      <th style={{ width: 140 }}>Điểm đến</th>
                      <SortTh col="basePrice" sort={sort} onSort={onSort} className="text-end" style={{ width: 140 }}>Giá cơ bản</SortTh>
                      <th className="text-center" style={{ width: 110 }}>Trạng thái</th>
                      <th className="text-center" style={{ width: 170 }}>Hành động</th>
                    </tr>
                  </thead>
                  <tbody>
                    {error ? (
                      <tr><td colSpan={8} className="text-center text-danger py-4"><i className="bi bi-exclamation-triangle me-2" />{error}</td></tr>
                    ) : !rows ? (
                      <tr><td colSpan={8} className="text-center py-4">Đang tải dữ liệu...</td></tr>
                    ) : !rows.length ? (
                      <tr><td colSpan={8} className="text-center text-muted py-5"><i className="bi bi-inbox fs-3 d-block mb-2 opacity-50" />
                        {kw || active.length ? 'Không có tour nào khớp bộ lọc.' : 'Chưa có tour nào. Bấm "Thêm tour" để tạo.'}</td></tr>
                    ) : rows.map(t => {
                      const hiddenBy = [t.categoryActive === false && 'danh mục', t.locationActive === false && 'điểm đến'].filter(Boolean);
                      return (
                        <tr key={t.tourId}>
                          <td><Thumb url={t.thumbnailUrl} /></td>
                          <td><span className="tour-code">{t.tourCode}</span></td>
                          <td>
                            <div className="tour-name" title={t.tourName}>{t.tourName}</div>
                            {t.isActive && hiddenBy.length > 0 && <div className="hidden-warning mt-1"><i className="bi bi-exclamation-triangle me-1" />Khách không thấy: {hiddenBy.join(', ')} đang ẩn</div>}
                          </td>
                          <td>{t.categoryName ? <span className={cx('tag', t.categoryActive === false ? 'tag-muted' : 'tag-category')} title={t.categoryName}>{t.categoryName}</span> : '—'}</td>
                          <td>{t.locationName ? <span className={cx('tag', t.locationActive === false ? 'tag-muted' : 'tag-location')} title={t.locationName}>{t.locationName}</span> : '—'}</td>
                          <td className="text-end"><span className="price-text">{fmtMoney(t.basePrice)}</span></td>
                          <td className="text-center">
                            <label className="status-switch" title={t.isActive ? 'Đang hiển thị, bấm để ẩn' : 'Đang ẩn, bấm để hiển thị'}>
                              <input type="checkbox" checked={t.isActive} disabled={busy === t.tourId} aria-label={`Trạng thái ${t.tourName}`} onChange={e => toggleStatus(t, e.target.checked)} />
                              <span className="slider" />
                            </label>
                          </td>
                          <td className="text-center">
                            <div className="d-flex justify-content-center gap-1">
                              <Link href={`/admin/tour-form?id=${t.tourId}&view=true`} className="btn btn-sm btn-outline-info" title="Xem chi tiết"><i className="bi bi-eye" /></Link>
                              <Link href={`/admin/tour-form?id=${t.tourId}`} className="btn btn-sm btn-outline-warning" title="Sửa"><i className="bi bi-pencil-square" /></Link>
                              <Link href={`/admin/tour-schedules?tourId=${t.tourId}`} className="btn btn-sm btn-outline-primary" title="Lịch khởi hành"><i className="bi bi-calendar3" /></Link>
                              <button className="btn btn-sm btn-outline-danger" title="Xoá" disabled={busy === t.tourId} onClick={() => remove(t)}><i className="bi bi-trash" /></button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            <Pagination info={info} unit="tour" onPage={setPage} error={!!error} />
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
            <div className="col-md-6">
              <label className="form-label" htmlFor="filterCategory">Danh mục</label>
              <SearchSelect id="filterCategory" value={f.categoryId || ''} options={cats} onChange={v => setF(x => ({ ...x, categoryId: v as string }))} />
            </div>
            <div className="col-md-6">
              <label className="form-label" htmlFor="filterLocation">Điểm đến</label>
              <SearchSelect id="filterLocation" value={f.locationId || ''} options={locs} onChange={v => setF(x => ({ ...x, locationId: v as string }))} />
            </div>
            {Object.entries(SELECTS).map(([k, s]) => (
              <div key={k} className="col-md-6">
                <label className="form-label" htmlFor={'f-' + k}>{s.label}</label>
                <select className="form-select" id={'f-' + k} value={f[k] || ''} onChange={e => { const v = e.target.value; setF(x => ({ ...x, [k]: v })); }}>
                  <option value="">Tất cả</option>
                  {s.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </div>
            ))}
            <div className="col-md-6">
              <label className="form-label" htmlFor="filterMinPrice">Khoảng giá (₫)</label>
              <div className="input-group">
                <MoneyInput className={cx('form-control', badPrice && 'is-invalid')} id="filterMinPrice" placeholder="Từ" aria-label="Giá từ" value={price.min} onChange={v => setPrice(p => ({ ...p, min: v }))} />
                <span className="input-group-text">–</span>
                <MoneyInput className={cx('form-control', badPrice && 'is-invalid')} id="filterMaxPrice" placeholder="Đến" aria-label="Giá đến" value={price.max} onChange={v => setPrice(p => ({ ...p, max: v }))} />
              </div>
            </div>
            {badPrice && <div className="col-12"><div className="small text-danger"><i className="bi bi-exclamation-circle me-1" />Giá từ không được lớn hơn giá đến.</div></div>}
          </div>
        </div>
        <div className="modal-footer justify-content-start">
          <button type="button" className="btn btn-danger" onClick={clearFilters}>Đặt lại bộ lọc</button>
          <button type="button" className="btn btn-outline-secondary" onClick={() => setFilterOpen(false)}>Đóng</button>
        </div>
      </Modal>
    </main>
  );
}
