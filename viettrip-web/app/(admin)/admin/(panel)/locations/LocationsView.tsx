'use client';
/**
 * Quản lý điểm đến — /api/admin/locations
 *   GET ?page&size&sortBy&sortDir&keyword&isActive · GET /{id}
 *   POST / PUT /{id} multipart (data JSON + image [+ removeImage]) · PATCH /{id}/status?active= · DELETE /{id}
 */

import { useCallback, useEffect, useState } from 'react';
import '@/styles/pages/admin-locations.css';
import BodyClass from '@/components/common/BodyClass';
import Modal from '@/components/common/Modal';
import Swal, { confirmBox, toastOk } from '@/components/common/swal';
import { ImagePicker, PageTitle, Pagination, SortTh, TableLoading, apiErrorText, nextSort, readPageInfo, useDebounced, type ImageState, type PageInfo, type SortState } from '@/components/admin/ui';
import { adminGet, adminRequest } from '@/lib/adminAuth';
import { cx } from '@/lib/format';

const API = '/api/admin/locations';

interface Location { locationId: number; locationName: string; description?: string; isActive: boolean; imageUrl?: string }

function Thumb({ url }: { url?: string }) {
  const [broken, setBroken] = useState(false);
  // eslint-disable-next-line @next/next/no-img-element
  return url && !broken ? <img src={url} alt="" className="loc-thumb" onError={() => setBroken(true)} /> : <div className="loc-thumb-empty"><i className="bi bi-image" /></div>;
}

const StatusBadge = ({ on }: { on: boolean }) => on
  ? <span className="badge badge-active">Đã kích hoạt</span>
  : <span className="badge badge-inactive">Chưa kích hoạt</span>;

const DEFAULT_SORT: SortState = { col: 'locationName', asc: true, user: false };
const EMPTY_FORM = { locationName: '', description: '', isActive: true };

export default function LocationsView() {
  const [page, setPage] = useState(0);
  const [perPage, setPerPage] = useState(10);
  const [keyword, setKeyword] = useState('');
  const kw = useDebounced(keyword.trim());
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState<SortState>(DEFAULT_SORT);
  const [rows, setRows] = useState<Location[] | null>(null);
  const [info, setInfo] = useState<PageInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toggling, setToggling] = useState<number | null>(null);
  const [reload, setReload] = useState(0);

  // Form thêm / sửa
  const [formOpen, setFormOpen] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [fieldErr, setFieldErr] = useState<{ locationName?: string }>({});
  const [image, setImage] = useState<ImageState>({ file: null, removed: false, original: null });
  const [imageErr, setImageErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Xem chi tiết
  const [view, setView] = useState<{ open: boolean; c: Location | null }>({ open: false, c: null });

  useEffect(() => { setPage(0); }, [kw, status, perPage]);

  const fetchList = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ page: String(page), size: String(perPage), sortBy: sort.col, sortDir: sort.asc ? 'asc' : 'desc' });
    if (kw) params.set('keyword', kw);
    if (status !== '') params.set('isActive', status);   // "Tất cả" thì không gửi
    try {
      const data = await adminGet<{ content: Location[]; page?: PageInfo }>(`${API}?${params}`);
      if (data.content.length === 0 && page > 0) { setPage(p => p - 1); return; }   // xoá dòng cuối trang → lùi 1 trang
      setRows(data.content);
      setInfo(readPageInfo(data));
      setError(null);
    } catch (e) {
      console.error(e);
      setError(apiErrorText(e, 'Không tải được danh sách điểm đến.'));
    } finally {
      setLoading(false);
    }
  }, [page, perPage, sort, kw, status]);

  useEffect(() => { fetchList(); }, [fetchList, reload]);

  const filtering = status !== '' || keyword.trim() !== '' || sort.user;
  function clearFilters() { setStatus(''); setKeyword(''); setSort(DEFAULT_SORT); setPage(0); }

  /* ----- Bật / tắt trạng thái ----- */
  async function toggleStatus(c: Location, active: boolean) {
    setToggling(c.locationId);
    setRows(rs => rs && rs.map(r => (r.locationId === c.locationId ? { ...r, isActive: active } : r)));
    try {
      await adminRequest(`${API}/${c.locationId}/status?active=${active}`, { method: 'PATCH' });
      toastOk(active ? 'Đã hiển thị điểm đến' : 'Đã ẩn điểm đến');
      if (status !== '') setReload(x => x + 1);
    } catch (e) {
      setRows(rs => rs && rs.map(r => (r.locationId === c.locationId ? { ...r, isActive: !active } : r)));   // trả công tắc về như cũ
      Swal.fire({ icon: 'error', title: 'Không đổi được trạng thái', text: apiErrorText(e, 'Vui lòng thử lại.') });
    } finally {
      setToggling(null);
    }
  }

  /* ----- Xoá cứng (BE tự chặn khi đang được dùng) ----- */
  async function remove(c: Location) {
    if (!await confirmBox({ title: 'Xoá điểm đến?', confirmText: 'Xoá', danger: true })) return;
    try {
      await adminRequest(`${API}/${c.locationId}`, { method: 'DELETE' });
      toastOk('Đã xoá điểm đến');
      setReload(x => x + 1);
    } catch (e) {
      Swal.fire({ icon: 'error', title: 'Không xoá được điểm đến', text: apiErrorText(e, 'Vui lòng thử lại.') });
    }
  }

  /* ----- Xem ----- */
  async function openView(id: number) {
    setView({ open: true, c: null });
    try {
      setView({ open: true, c: await adminGet<Location>(`${API}/${id}`) });
    } catch (e) {
      setView({ open: false, c: null });
      Swal.fire({ icon: 'error', title: 'Không xem được điểm đến', text: apiErrorText(e, '') });
    }
  }

  /* ----- Thêm / sửa ----- */
  function resetForm() {
    setForm(EMPTY_FORM);
    setFieldErr({});
    setImage({ file: null, removed: false, original: null });
    setImageErr(null);
  }
  function openCreate() {
    resetForm();
    setEditId(null);
    setFormOpen(true);
  }
  async function openEdit(id: number) {
    try {
      const c = await adminGet<Location>(`${API}/${id}`);
      resetForm();
      setEditId(c.locationId);
      setForm({ locationName: c.locationName || '', description: c.description || '', isActive: !!c.isActive });
      setImage({ file: null, removed: false, original: c.imageUrl || null });
      setFormOpen(true);
    } catch (e) {
      Swal.fire({ icon: 'error', title: 'Không mở được điểm đến', text: apiErrorText(e, '') });
    }
  }

  async function save() {
    setFieldErr({});
    setImageErr(null);
    const isUpdate = editId != null;
    const locationName = form.locationName.trim();
    if (!locationName) { setFieldErr({ locationName: 'Vui lòng nhập tên điểm đến' }); return; }

    const fd = new FormData();
    fd.append('data', new Blob([JSON.stringify({ locationName, description: form.description.trim() || null, isActive: form.isActive })], { type: 'application/json' }));
    if (image.file) fd.append('image', image.file);
    if (isUpdate && image.removed && !image.file) fd.append('removeImage', 'true');

    setSaving(true);
    try {
      await adminRequest(isUpdate ? `${API}/${editId}` : API, { method: isUpdate ? 'PUT' : 'POST', body: fd });
      setFormOpen(false);
      if (!isUpdate) setPage(0);   // thêm mới → về trang đầu; sửa → giữ trang
      setReload(x => x + 1);
      toastOk(isUpdate ? 'Đã lưu thay đổi' : 'Thêm điểm đến thành công!');
    } catch (e) {
      const st = (e as { status?: number }).status;
      const msg = apiErrorText(e, st === 413 ? 'Ảnh vượt quá dung lượng cho phép.' : 'Lưu điểm đến thất bại.');
      if (/tên/i.test(msg)) setFieldErr({ locationName: msg });
      else if (/ảnh|file/i.test(msg)) setImageErr(msg);
      else Swal.fire({ icon: 'error', title: 'Không lưu được', text: msg });
    } finally {
      setSaving(false);
    }
  }

  const vc = view.c;

  return (
    <main id="main" className="main">
      <BodyClass name="pg-admin-categories" />
      <PageTitle title="Quản lý điểm đến" crumbs={['Sản phẩm', 'Điểm đến']} />
      <section className="section">
        <div className="card">
          <div className="card-body">
            <div className="d-flex justify-content-between align-items-center mt-3 mb-3 flex-wrap gap-2">
              <h5 className="card-title p-0 m-0">Danh sách điểm đến</h5>
              <button type="button" className="btn btn-primary" onClick={openCreate}><i className="bi bi-plus-lg me-1" />Thêm điểm đến</button>
            </div>

            <div className="d-flex flex-wrap align-items-end gap-3 mb-3 pb-3 border-bottom">
              <div>
                <label className="form-label text-muted small mb-1" htmlFor="selectPerPage">Hiển thị</label>
                <select className="form-select form-select-sm" id="selectPerPage" style={{ minWidth: 95 }} value={perPage} onChange={e => setPerPage(Number(e.target.value))}>
                  <option value={5}>5 mục</option><option value={10}>10 mục</option><option value={20}>20 mục</option>
                </select>
              </div>
              <div>
                <label className="form-label text-muted small mb-1" htmlFor="filterStatus">Trạng thái</label>
                <select className="form-select form-select-sm" id="filterStatus" style={{ minWidth: 170 }} value={status} onChange={e => setStatus(e.target.value)}>
                  <option value="">Tất cả</option><option value="true">Đã kích hoạt</option><option value="false">Chưa kích hoạt</option>
                </select>
              </div>
              {filtering && (
                <div><button type="button" className="btn btn-sm btn-outline-secondary" onClick={clearFilters}><i className="bi bi-x-circle me-1" />Xoá bộ lọc</button></div>
              )}
              <div className="ms-auto">
                <label className="form-label text-muted small mb-1" htmlFor="searchInput">Tìm kiếm</label>
                <div className="input-group input-group-sm">
                  <span className="input-group-text bg-white border-end-0"><i className="bi bi-search text-muted" /></span>
                  <input type="text" className="form-control border-start-0" id="searchInput" placeholder="Tên điểm đến..." style={{ minWidth: 240 }}
                    value={keyword} onChange={e => setKeyword(e.target.value)} />
                </div>
              </div>
            </div>

            <div className="table-wrapper">
              <TableLoading show={loading} />
              <div className="table-responsive">
                <table className="table table-hover align-middle" style={{ minWidth: 720 }}>
                  <thead>
                    <tr>
                      <th style={{ width: 90 }}>Hình ảnh</th>
                      <SortTh col="locationName" sort={sort} onSort={c => { setSort(s => nextSort(s, c)); setPage(0); }}>Tên điểm đến</SortTh>
                      <th className="text-center" style={{ width: 160 }}>Trạng thái</th>
                      <th className="text-center" style={{ width: 150 }}>Hành động</th>
                    </tr>
                  </thead>
                  <tbody>
                    {error ? (
                      <tr><td colSpan={4} className="text-center text-danger py-4"><i className="bi bi-exclamation-triangle me-2" />{error}</td></tr>
                    ) : !rows ? (
                      <tr><td colSpan={4} className="text-center py-4">Đang tải dữ liệu...</td></tr>
                    ) : !rows.length ? (
                      <tr><td colSpan={4} className="text-center text-muted py-5">
                        <i className="bi bi-inbox fs-3 d-block mb-2 opacity-50" />
                        {kw || status !== '' ? 'Không có điểm đến nào khớp bộ lọc.' : 'Chưa có điểm đến nào. Bấm "Thêm điểm đến" để tạo.'}
                      </td></tr>
                    ) : rows.map(c => (
                      <tr key={c.locationId}>
                        <td><Thumb url={c.imageUrl} /></td>
                        <td><span className="fw-semibold text-dark">{c.locationName}</span></td>
                        <td className="text-center">
                          <label className="status-switch" title={c.isActive ? 'Đang hiển thị, bấm để ẩn' : 'Đang ẩn, bấm để hiển thị'}>
                            <input type="checkbox" checked={c.isActive} disabled={toggling === c.locationId} aria-label={`Trạng thái ${c.locationName}`}
                              onChange={e => toggleStatus(c, e.target.checked)} />
                            <span className="slider" />
                          </label>
                        </td>
                        <td className="text-center">
                          <div className="d-flex justify-content-center gap-1">
                            <button className="btn btn-sm btn-outline-info" title="Xem chi tiết" onClick={() => openView(c.locationId)}><i className="bi bi-eye" /></button>
                            <button className="btn btn-sm btn-outline-warning" title="Sửa" onClick={() => openEdit(c.locationId)}><i className="bi bi-pencil-square" /></button>
                            <button className="btn btn-sm btn-outline-danger" title="Xoá" onClick={() => remove(c)}><i className="bi bi-trash" /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <Pagination info={info} unit="điểm đến" onPage={setPage} error={!!error} />
          </div>
        </div>
      </section>

      {/* ===== Thêm / sửa ===== */}
      <Modal show={formOpen} onHide={() => setFormOpen(false)} dialogClassName="modal-lg modal-dialog-centered modal-dialog-scrollable">
        <div className="modal-header">
          <h5 className="modal-title fw-bold">{editId != null ? 'Sửa điểm đến' : 'Thêm điểm đến'}</h5>
          <button type="button" className="btn-close" aria-label="Đóng" onClick={() => setFormOpen(false)} />
        </div>
        <div className="modal-body">
          <form className="row g-3" noValidate onSubmit={e => { e.preventDefault(); save(); }}>
            <div className="col-md-7">
              <div className="mb-3">
                <label className="form-label" htmlFor="locationName">Tên điểm đến <span className="text-danger">*</span></label>
                <input type="text" className={cx('form-control', fieldErr.locationName && 'is-invalid')} id="locationName" maxLength={255} placeholder="VD: Hạ Long, Sa Pa, Phú Quốc..."
                  value={form.locationName} onChange={e => { const v = e.target.value; setForm(f => ({ ...f, locationName: v })); setFieldErr({}); }} />
                <div className="invalid-feedback">{fieldErr.locationName}</div>
              </div>
              <div className="mb-3">
                <label className="form-label" htmlFor="description">Mô tả</label>
                <textarea className="form-control" id="description" rows={6} value={form.description} onChange={e => { const v = e.target.value; setForm(f => ({ ...f, description: v })); }} />
              </div>
              <div className="d-flex align-items-center gap-3">
                <label className="form-label mb-0" htmlFor="isActive">Kích hoạt</label>
                <div className="form-check form-switch m-0 ps-0">
                  <input className="form-check-input ms-0" type="checkbox" id="isActive" style={{ width: '2.5em', height: '1.25em' }}
                    checked={form.isActive} onChange={e => { const v = e.target.checked; setForm(f => ({ ...f, isActive: v })); }} />
                </div>
              </div>
            </div>
            <div className="col-md-5">
              <label className="form-label">Hình ảnh</label>
              <ImagePicker state={image} onChange={setImage} error={imageErr} setError={setImageErr} alt="Ảnh điểm đến" />
            </div>
          </form>
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={() => setFormOpen(false)}>Huỷ</button>
          <button type="button" className="btn btn-primary" disabled={saving} onClick={save}>
            {saving && <span className="spinner-border spinner-border-sm" />} <span>{editId != null ? 'Lưu thay đổi' : 'Thêm'}</span>
          </button>
        </div>
      </Modal>

      {/* ===== Xem chi tiết ===== */}
      <Modal show={view.open} onHide={() => setView({ open: false, c: null })} dialogClassName="modal-dialog-centered">
        <div className="modal-header" style={{ background: '#4154f1' }}>
          <h5 className="modal-title text-white fw-bold"><i className="bi bi-geo-alt me-2" />Chi tiết điểm đến</h5>
          <button type="button" className="btn-close btn-close-white" aria-label="Đóng" onClick={() => setView({ open: false, c: null })} />
        </div>
        <div className="modal-body">
          {!vc ? <div className="text-center py-4"><div className="spinner-border text-primary" /></div> : (
            <div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {vc.imageUrl && <div className="mb-3"><img id="viewImage" src={vc.imageUrl} alt="Ảnh điểm đến" /></div>}
              <div className="row g-3">
                <div className="col-8"><div className="detail-label">Tên điểm đến</div><div className="detail-value">{vc.locationName}</div></div>
                <div className="col-4"><div className="detail-label">Trạng thái</div><div><StatusBadge on={vc.isActive} /></div></div>
                <div className="col-12"><div className="detail-label">Mô tả</div><div className="text-secondary small" style={{ whiteSpace: 'pre-line' }}>{vc.description || 'Chưa có mô tả.'}</div></div>
              </div>
            </div>
          )}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-warning" disabled={!vc} onClick={() => { const id = vc!.locationId; setView({ open: false, c: null }); openEdit(id); }}>
            <i className="bi bi-pencil-square me-1" />Sửa</button>
          <button type="button" className="btn btn-secondary" onClick={() => setView({ open: false, c: null })}>Đóng</button>
        </div>
      </Modal>
    </main>
  );
}
