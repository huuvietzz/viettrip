'use client';
/**
 * Quản lý khách hàng (/api/admin/customers) và nhân viên (/api/admin/staff) — 2 trang giống nhau ~90%
 *   GET ?page&size&sortBy&sortDir&keyword&<bộ lọc> · GET /{id}
 *   POST / PUT /{id} JSON · PATCH /{id}/active?value= · DELETE /{id}
 */

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import BodyClass from '@/components/common/BodyClass';
import Modal from '@/components/common/Modal';
import Swal, { confirmBox, toastOk } from '@/components/common/swal';
import { PageTitle, Pagination, SortTh, TableLoading, apiErrorText, nextSort, readPageInfo, useDebounced, type PageInfo, type SortState } from './ui';
import { adminGet, adminRequest } from '@/lib/adminAuth';
import { ApiError } from '@/lib/api';
import { cx, fmtDate, fmtDateTime, toIso } from '@/lib/format';

type Kind = 'customer' | 'staff';
interface User {
  userId: number; fullName: string; email: string; phoneNumber?: string; gender?: string; dateOfBirth?: string; address?: string;
  isActive: boolean; avatarUrl?: string; createdAt?: string; lastLogin?: string;
  bookingCount?: number; emailVerified?: boolean;   // khách
  role?: 'ADMIN' | 'STAFF'; self?: boolean;         // nhân viên
}

const GENDER_TEXT: Record<string, string> = { MALE: 'Nam', FEMALE: 'Nữ', OTHER: 'Khác' };
const PHONE_RE = /^0[0-9]{9}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

interface FilterDef { key: string; label: string; param: string; options: [string, string][] }
const CONF: Record<Kind, {
  api: string; title: string; crumb: string; noun: string; idLabel: string; filters: FilterDef[]; css: string; emailPh: string; emptyIcon: string;
}> = {
  customer: {
    api: '/api/admin/customers', title: 'Quản lý khách hàng', crumb: 'Khách hàng', noun: 'khách hàng', idLabel: 'Mã KH', css: 'pg-admin-customers',
    emailPh: 'VD: email@example.com', emptyIcon: 'bi-people',
    filters: [
      { key: 'status', label: 'Trạng thái', param: 'isActive', options: [['true', 'Đang hoạt động'], ['false', 'Đã khoá']] },
      { key: 'verified', label: 'Xác thực email', param: 'emailVerified', options: [['true', 'Đã xác thực'], ['false', 'Chưa xác thực']] },
      { key: 'gender', label: 'Giới tính', param: 'gender', options: [['MALE', 'Nam'], ['FEMALE', 'Nữ'], ['OTHER', 'Khác']] },
    ],
  },
  staff: {
    api: '/api/admin/staff', title: 'Quản lý nhân viên', crumb: 'Nhân viên', noun: 'nhân viên', idLabel: 'Mã NV', css: 'pg-admin-staff',
    emailPh: 'VD: nhanvien@viettrip.vn', emptyIcon: 'bi-person-badge',
    filters: [
      { key: 'role', label: 'Vai trò', param: 'role', options: [['ADMIN', 'Quản trị viên'], ['STAFF', 'Nhân viên']] },
      { key: 'status', label: 'Trạng thái', param: 'isActive', options: [['true', 'Đang hoạt động'], ['false', 'Đã khoá']] },
      { key: 'gender', label: 'Giới tính', param: 'gender', options: [['MALE', 'Nam'], ['FEMALE', 'Nữ'], ['OTHER', 'Khác']] },
    ],
  },
};

function Avatar({ url }: { url?: string }) {
  const [broken, setBroken] = useState(false);
  // eslint-disable-next-line @next/next/no-img-element
  return url && !broken ? <img src={url} alt="" className="cus-avatar" onError={() => setBroken(true)} /> : <div className="cus-avatar"><i className="bi bi-person-fill" /></div>;
}

const RoleBadge = ({ role }: { role?: string }) => role === 'ADMIN'
  ? <span className="role-badge role-admin">Quản trị viên</span>
  : role === 'STAFF' ? <span className="role-badge role-staff">Nhân viên</span> : <>{role}</>;

const DEFAULT_SORT: SortState = { col: 'createdAt', asc: false, user: false };
const EMPTY = { fullName: '', email: '', phoneNumber: '', password: '', dateOfBirth: '', gender: '', address: '', isActive: true, role: 'STAFF' };
type FormState = typeof EMPTY;
type Mode = 'create' | 'edit' | 'view';

export default function UserManager({ kind }: { kind: Kind }) {
  const C = CONF[kind];
  const isStaff = kind === 'staff';

  const [page, setPage] = useState(0);
  const [perPage, setPerPage] = useState(10);
  const [keyword, setKeyword] = useState('');
  const kw = useDebounced(keyword.trim());
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [sort, setSort] = useState<SortState>(DEFAULT_SORT);
  const [rows, setRows] = useState<User[] | null>(null);
  const [info, setInfo] = useState<PageInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [reload, setReload] = useState(0);
  const [filterOpen, setFilterOpen] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  const [mode, setMode] = useState<Mode | null>(null);
  const [editing, setEditing] = useState<User | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [invalid, setInvalid] = useState<Partial<Record<keyof FormState, boolean>>>({});
  const [submitting, setSubmitting] = useState(false);

  const activeFilters = C.filters.filter(f => (filters[f.key] || '') !== '');

  useEffect(() => { setPage(0); }, [kw, filters, perPage]);

  const fetchList = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ page: String(page), size: String(perPage), sortBy: sort.col, sortDir: sort.asc ? 'asc' : 'desc' });
    if (kw) params.set('keyword', kw);
    C.filters.forEach(f => { const v = filters[f.key] || ''; if (v !== '') params.set(f.param, v); });
    try {
      const data = await adminGet<{ content: User[]; page?: PageInfo }>(`${C.api}?${params}`);
      if (data.content.length === 0 && page > 0) { setPage(p => p - 1); return; }
      setRows(data.content);
      setInfo(readPageInfo(data));
      setError(null);
    } catch (e) {
      if (isStaff && e instanceof ApiError && e.status === 403) {
        setForbidden(true);
        setError('Chỉ quản trị viên mới truy cập được trang quản lý nhân viên.');
      } else setError(apiErrorText(e, `Không tải được danh sách ${C.noun}.`));
    } finally {
      setLoading(false);
    }
  }, [page, perPage, sort, kw, filters, C, isStaff]);

  useEffect(() => { fetchList(); }, [fetchList, reload]);

  const isFiltering = kw !== '' || activeFilters.length > 0;

  /* ----- Mở form ----- */
  function openCreate() {
    setEditing(null);
    setForm(EMPTY);
    setInvalid({});
    setMode('create');
  }
  async function openWith(id: number, m: Mode) {
    try {
      const u = await adminGet<User>(`${C.api}/${id}`);   // lấy bản mới nhất
      setEditing(u);
      setForm({
        fullName: u.fullName || '', email: u.email || '', phoneNumber: u.phoneNumber || '', password: '',
        dateOfBirth: u.dateOfBirth || '', gender: u.gender || '', address: u.address || '', isActive: !!u.isActive, role: u.role || 'STAFF',
      });
      setInvalid({});
      setMode(m);
    } catch (e) {
      Swal.fire({ icon: 'error', title: `Không mở được ${C.noun}`, text: apiErrorText(e, '') });
    }
  }

  const today = toIso(new Date());
  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (mode === 'view') return;
    const inv: typeof invalid = {
      fullName: form.fullName.trim() === '',
      email: !EMAIL_RE.test(form.email.trim()),
      phoneNumber: !PHONE_RE.test(form.phoneNumber),
      password: mode === 'create' && form.password.length < 6,
      dateOfBirth: form.dateOfBirth !== '' && form.dateOfBirth >= today,
    };
    setInvalid(inv);
    if (Object.values(inv).some(Boolean)) {
      setTimeout(() => document.querySelector('#formModal .is-invalid')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 0);
      return;
    }
    const payload: Record<string, unknown> = {
      fullName: form.fullName.trim(), email: form.email.trim(), phoneNumber: form.phoneNumber,
      address: form.address.trim() || null, dateOfBirth: form.dateOfBirth || null, gender: form.gender || null, isActive: form.isActive,
    };
    if (isStaff) payload.role = form.role;
    if (mode === 'create') payload.password = form.password;
    if (editing && (payload.email as string).toLowerCase() !== (editing.email || '').toLowerCase()) {
      const ok = await confirmBox({
        title: 'Đổi email đăng nhập?', confirmText: 'Đổi email',
        html: `${isStaff ? 'Nhân viên' : 'Khách'} sẽ phải đăng nhập lại bằng email mới <b>${escapeHtml(String(payload.email))}</b>.`,
      });
      if (!ok) return;
    }
    setSubmitting(true);
    try {
      await adminRequest(editing ? `${C.api}/${editing.userId}` : C.api, { method: editing ? 'PUT' : 'POST', body: payload });
      setMode(null);
      toastOk(editing ? `Đã cập nhật ${C.noun}` : `Đã thêm ${C.noun}`);
      if (!editing) setPage(0);
      setReload(x => x + 1);
    } catch (err) {
      Swal.fire({ icon: 'error', title: editing ? `Không cập nhật được ${C.noun}` : `Không thêm được ${C.noun}`, text: apiErrorText(err, 'Vui lòng thử lại.') });
    } finally {
      setSubmitting(false);
    }
  }

  /* ----- Khoá / mở khoá ----- */
  async function toggleActive(u: User, value: boolean) {
    setBusyId(u.userId);
    setRows(rs => rs && rs.map(r => (r.userId === u.userId ? { ...r, isActive: value } : r)));
    try {
      await adminRequest(`${C.api}/${u.userId}/active?value=${value}`, { method: 'PATCH' });
      toastOk(value ? 'Đã mở khoá tài khoản' : 'Đã khoá tài khoản');
      if (filters.status) setReload(x => x + 1);   // dòng vừa đổi không còn khớp bộ lọc
    } catch (e) {
      setRows(rs => rs && rs.map(r => (r.userId === u.userId ? { ...r, isActive: !value } : r)));
      Swal.fire({ icon: 'error', title: value ? 'Không mở khoá được' : 'Không khoá được', text: apiErrorText(e, 'Vui lòng thử lại.') });
    } finally {
      setBusyId(null);
    }
  }

  /* ----- Xoá ----- */
  async function remove(u: User) {
    // Khách đã có đơn được giữ lại để đối chiếu đơn hàng và thanh toán
    if (!isStaff && (u.bookingCount || 0) > 0) {
      Swal.fire({
        icon: 'info', title: 'Không thể xoá khách hàng', confirmButtonText: 'Đã hiểu',
        html: `<b>${escapeHtml(u.fullName)}</b> đã có <b>${u.bookingCount}</b> đơn đặt tour.<br>
               Khách đã có đơn được giữ lại để đối chiếu đơn hàng và thanh toán. Nếu không muốn khách dùng tài khoản nữa, hãy <b>khoá tài khoản</b>.`,
      });
      return;
    }
    if (!await confirmBox({ title: `Xoá ${C.noun}?`, confirmText: 'Xoá', danger: true })) return;
    setBusyId(u.userId);
    try {
      await adminRequest(`${C.api}/${u.userId}`, { method: 'DELETE' });
      toastOk(`Đã xoá ${C.noun}`);
      setReload(x => x + 1);
    } catch (e) {
      Swal.fire({ icon: 'error', title: `Không xoá được ${C.noun}`, text: apiErrorText(e, 'Vui lòng thử lại.') });
    } finally {
      setBusyId(null);
    }
  }

  const view = mode === 'view';
  const self = isStaff && mode !== 'create' && !!editing?.self;
  const cols = isStaff ? 9 : 8;
  const setF = (k: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const v = e.target.type === 'checkbox' ? (e.target as HTMLInputElement).checked : e.target.value;
    setForm(f => ({ ...f, [k]: k === 'phoneNumber' ? String(v).replace(/\D/g, '').slice(0, 10) : v }));
    setInvalid(i => ({ ...i, [k]: false }));
  };

  return (
    <main id="main" className="main">
      <BodyClass name={C.css} />
      <PageTitle title={C.title} crumbs={['Quản lý chung', C.crumb]} />
      <section className="section">
        <div className="card">
          <div className="card-body">
            <div className="d-flex justify-content-between align-items-center mt-3 mb-3 flex-wrap gap-2">
              <h5 className="card-title p-0 m-0">Danh sách {C.noun}</h5>
              {!forbidden && <button type="button" className="btn btn-primary" onClick={openCreate}><i className="bi bi-plus-lg me-1" />Thêm {C.noun}</button>}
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
                    <input type="text" className="form-control border-start-0" id="searchInput" placeholder="Họ tên, email, số điện thoại..." style={{ minWidth: 260 }}
                      value={keyword} onChange={e => setKeyword(e.target.value)} />
                  </div>
                </div>
                <button type="button" className="btn btn-sm btn-outline-secondary btn-filter" title="Bộ lọc" aria-label="Mở bộ lọc" onClick={() => setFilterOpen(true)}>
                  <i className="bi bi-funnel" />{' '}
                  {activeFilters.length > 0 && <span className="badge bg-primary filter-count">{activeFilters.length}</span>}
                </button>
              </div>
            </div>
            {activeFilters.length > 0 && (
              <div className="active-filter-bar">
                <span>Bộ lọc đang kích hoạt</span>{' '}
                <span className="d-flex flex-wrap gap-2">
                  {activeFilters.map(f => (
                    <span key={f.key} className="filter-chip">{f.label}: {f.options.find(o => o[0] === filters[f.key])?.[1]}
                      <button type="button" title="Bỏ bộ lọc này" aria-label={`Bỏ bộ lọc ${f.label}`} onClick={() => setFilters(x => ({ ...x, [f.key]: '' }))}><i className="bi bi-x" /></button>
                    </span>
                  ))}
                </span>
                <button type="button" className="btn-clear-all" title="Xoá tất cả bộ lọc" onClick={() => setFilters({})}><i className="bi bi-x-lg" /></button>
              </div>
            )}
            <div className="border-bottom mb-3" />

            <div className="table-wrapper">
              <TableLoading show={loading} />
              <div className="table-responsive">
                <table className="table table-hover align-middle" id={isStaff ? 'staffTable' : 'customerTable'} style={{ minWidth: isStaff ? 1380 : 1250 }}>
                  <thead>
                    <tr>
                      <SortTh col="fullName" sort={sort} onSort={c => { setSort(s => nextSort(s, c)); setPage(0); }} style={{ width: 200 }}>Họ tên</SortTh>
                      <SortTh col="email" sort={sort} onSort={c => { setSort(s => nextSort(s, c)); setPage(0); }} style={{ width: 250 }}>Email</SortTh>
                      <th style={{ width: isStaff ? 150 : 160 }}>Số điện thoại</th>
                      {isStaff && <th style={{ width: 140 }}>Vai trò</th>}
                      <th style={{ width: 120 }}>Giới tính</th>
                      <th style={{ width: 140 }}>Ngày sinh</th>
                      <th style={{ minWidth: 220 }}>Địa chỉ</th>
                      <th className="text-center" style={{ width: 100 }}>Trạng thái</th>
                      <th className="text-center" style={{ width: 130 }}>Hành động</th>
                    </tr>
                  </thead>
                  <tbody>
                    {error ? (
                      <tr><td colSpan={cols} className="text-center text-danger py-4"><i className="bi bi-exclamation-triangle me-2" />{error}</td></tr>
                    ) : !rows ? (
                      <tr><td colSpan={cols} className="text-center py-4">Đang tải dữ liệu...</td></tr>
                    ) : !rows.length ? (
                      <tr><td colSpan={cols} className="text-center text-muted py-5">
                        <i className={`bi ${C.emptyIcon} fs-3 d-block mb-2 opacity-50`} />
                        {isFiltering ? `Không có ${C.noun} nào khớp bộ lọc.` : `Chưa có ${C.noun} nào.`}
                      </td></tr>
                    ) : rows.map(u => (
                      <tr key={u.userId}>
                        <td>
                          {isStaff
                            ? <div className="d-flex align-items-center"><span className="cus-name" title={u.fullName}>{u.fullName}</span>{u.self && <span className="self-tag">Bạn</span>}</div>
                            : <div className="cus-name" title={u.fullName}>{u.fullName}</div>}
                        </td>
                        <td><div className="cell-ellipsis" title={u.email}>{u.email}</div></td>
                        <td>{u.phoneNumber || '—'}</td>
                        {isStaff && <td><RoleBadge role={u.role} /></td>}
                        <td>{u.gender ? GENDER_TEXT[u.gender] : <span className="text-muted">—</span>}</td>
                        <td>{u.dateOfBirth ? fmtDate(u.dateOfBirth) : <span className="text-muted">—</span>}</td>
                        <td><div className="cell-ellipsis" title={u.address || ''}>{u.address || <span className="text-muted">—</span>}</div></td>
                        <td className="text-center">
                          <label className="status-switch" title={u.self ? 'Không thể khoá chính mình' : u.isActive ? 'Đang hoạt động, bấm để khoá' : 'Đã khoá, bấm để mở khoá'}>
                            <input type="checkbox" checked={u.isActive} disabled={!!u.self || busyId === u.userId} aria-label={`Trạng thái tài khoản ${u.fullName}`}
                              onChange={e => toggleActive(u, e.target.checked)} />
                            <span className="slider" />
                          </label>
                        </td>
                        <td className="text-center">
                          <div className="d-flex justify-content-center gap-1">
                            <button className="btn btn-sm btn-outline-info" title="Xem chi tiết" onClick={() => openWith(u.userId, 'view')}><i className="bi bi-eye" /></button>
                            <button className="btn btn-sm btn-outline-warning" title="Sửa" onClick={() => openWith(u.userId, 'edit')}><i className="bi bi-pencil-square" /></button>
                            <button className="btn btn-sm btn-outline-danger" title={u.self ? 'Không thể xoá chính mình' : 'Xoá'} disabled={!!u.self || busyId === u.userId} onClick={() => remove(u)}>
                              <i className="bi bi-trash" /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <Pagination info={info} unit={C.noun} onPage={setPage} error={!!error} />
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
            {C.filters.map(f => (
              <div key={f.key} className={isStaff && f.key !== 'gender' ? 'col-md-6' : isStaff ? 'col-md-6' : 'col-md-4'}>
                <label className="form-label" htmlFor={'f-' + f.key}>{f.label}</label>
                <select className="form-select" id={'f-' + f.key} value={filters[f.key] || ''} onChange={e => { const v = e.target.value; setFilters(x => ({ ...x, [f.key]: v })); }}>
                  <option value="">Tất cả</option>
                  {f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </div>
            ))}
          </div>
        </div>
        <div className="modal-footer justify-content-start">
          <button type="button" className="btn btn-danger" onClick={() => setFilters({})}>Đặt lại bộ lọc</button>
          <button type="button" className="btn btn-outline-secondary" onClick={() => setFilterOpen(false)}>Đóng</button>
        </div>
      </Modal>

      {/* ===== Thêm / sửa / xem ===== */}
      <Modal show={mode != null} onHide={() => setMode(null)} id="formModal" className={cx(view && 'is-view')} staticBackdrop
        dialogClassName="modal-lg modal-dialog-centered modal-dialog-scrollable" labelledBy="formModalTitle">
        <form noValidate onSubmit={onSubmit} style={{ display: 'contents' }}>
          <div className="modal-header">
            <h5 className="modal-title fw-bold" id="formModalTitle">
              {mode === 'create' ? `Thêm ${C.noun}` : view ? `Chi tiết ${C.noun}` : `Sửa ${C.noun}`}
            </h5>
            <button type="button" className="btn-close" aria-label="Đóng" onClick={() => setMode(null)} />
          </div>
          <div className="modal-body">
            {mode !== 'create' && editing && (
              <div className="form-profile">
                <div><Avatar url={editing.avatarUrl} /></div>
                <div>
                  <div className="form-profile-name">{editing.fullName}</div>
                  <div className="form-profile-meta">
                    {isStaff
                      ? `${C.idLabel}: #${editing.userId} · ${editing.role === 'ADMIN' ? 'Quản trị viên' : 'Nhân viên'}${editing.self ? ' · Bạn' : ''}`
                      : `${C.idLabel}: #${editing.userId}${editing.gender ? ' · ' + GENDER_TEXT[editing.gender] : ''}`}
                  </div>
                </div>
              </div>
            )}
            <div className="form-section">
              <div className="form-section-title">Thông tin tài khoản</div>
              <div className="row g-3">
                <div className="col-md-12">
                  <label className="form-label" htmlFor="formName">Họ và tên <span className="req">*</span></label>
                  <input type="text" className={cx('form-control', invalid.fullName && 'is-invalid')} id="formName" maxLength={255} placeholder="VD: Nguyễn Văn A" required
                    disabled={view} value={form.fullName} onChange={setF('fullName')} />
                  <div className="invalid-feedback">Vui lòng nhập họ tên.</div>
                </div>
                <div className="col-md-6">
                  <label className="form-label" htmlFor="formEmail">Email <span className="req">*</span></label>
                  <input type="email" className={cx('form-control', invalid.email && 'is-invalid')} id="formEmail" maxLength={255} placeholder={C.emailPh} required
                    disabled={view || self} value={form.email} onChange={setF('email')} />
                  <div className="invalid-feedback">Email không đúng định dạng.</div>
                  {self && !view && <div className="field-hint">Email của bạn đổi ở trang Hồ sơ.</div>}
                </div>
                <div className="col-md-6">
                  <label className="form-label" htmlFor="formPhone">Số điện thoại <span className="req">*</span></label>
                  <input type="tel" className={cx('form-control', invalid.phoneNumber && 'is-invalid')} id="formPhone" maxLength={10} placeholder="VD: 0901234567" required
                    disabled={view} value={form.phoneNumber} onChange={setF('phoneNumber')} />
                  <div className="invalid-feedback">Số điện thoại gồm 10 chữ số, bắt đầu bằng 0.</div>
                </div>
                {mode === 'create' && (
                  <div className="col-md-6">
                    <label className="form-label" htmlFor="formPassword">Mật khẩu <span className="req">*</span></label>
                    <input type="password" className={cx('form-control', invalid.password && 'is-invalid')} id="formPassword" autoComplete="new-password" placeholder="Ít nhất 6 ký tự"
                      value={form.password} onChange={setF('password')} />
                    <div className="invalid-feedback">Mật khẩu phải có ít nhất 6 ký tự.</div>
                  </div>
                )}
                {isStaff && (
                  <div className="col-md-6">
                    <label className="form-label" htmlFor="formRole">Vai trò <span className="req">*</span></label>
                    <select className="form-select" id="formRole" disabled={view || self} value={form.role} onChange={setF('role')}>
                      <option value="STAFF">Nhân viên</option><option value="ADMIN">Quản trị viên</option>
                    </select>
                    {self && !view && <div className="field-hint">Không thể đổi vai trò hoặc khoá chính mình.</div>}
                  </div>
                )}
                <div className="col-md-6">
                  <label className="form-label d-block" htmlFor="formActive">Kích hoạt</label>
                  <div className="form-check form-switch active-field">
                    <input className="form-check-input" type="checkbox" role="switch" id="formActive" disabled={view || self} checked={form.isActive} onChange={setF('isActive')} />
                  </div>
                </div>
              </div>
            </div>
            <div className="form-section">
              <div className="form-section-title">Thông tin cá nhân</div>
              <div className="row g-3">
                <div className="col-md-6">
                  <label className="form-label" htmlFor="formDob">Ngày sinh</label>
                  <input type="date" className={cx('form-control', invalid.dateOfBirth && 'is-invalid')} id="formDob" max={today} disabled={view} value={form.dateOfBirth} onChange={setF('dateOfBirth')} />
                  <div className="invalid-feedback">Ngày sinh phải là ngày trong quá khứ.</div>
                </div>
                <div className="col-md-6">
                  <label className="form-label" htmlFor="formGender">Giới tính</label>
                  <select className="form-select" id="formGender" disabled={view} value={form.gender} onChange={setF('gender')}>
                    <option value="">-- Chọn --</option><option value="MALE">Nam</option><option value="FEMALE">Nữ</option><option value="OTHER">Khác</option>
                  </select>
                </div>
                <div className="col-12">
                  <label className="form-label" htmlFor="formAddress">Địa chỉ</label>
                  <input type="text" className="form-control" id="formAddress" maxLength={255} placeholder="VD: Số 1 Cầu Diễn, Bắc Từ Liêm, Hà Nội"
                    disabled={view} value={form.address} onChange={setF('address')} />
                </div>
              </div>
            </div>
            {mode !== 'create' && editing && (
              <div className="form-section">
                <div className="form-section-title">Hoạt động</div>
                <div className="row g-3">
                  {!isStaff && <>
                    <div className="col-md-6"><label className="form-label">Số đơn đặt tour</label><div className="readonly-box">{editing.bookingCount ?? 0}</div></div>
                    <div className="col-md-6"><label className="form-label">Xác thực email</label><div className="readonly-box">{editing.emailVerified ? 'Đã xác thực' : 'Chưa xác thực'}</div></div>
                  </>}
                  <div className="col-md-6"><label className="form-label">Ngày tạo</label><div className="readonly-box">{fmtDateTime(editing.createdAt)}</div></div>
                  <div className="col-md-6"><label className="form-label">Đăng nhập gần nhất</label><div className="readonly-box">{editing.lastLogin ? fmtDateTime(editing.lastLogin) : 'Chưa đăng nhập'}</div></div>
                </div>
              </div>
            )}
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-outline-secondary" onClick={() => setMode(null)}>{view ? 'Đóng' : 'Huỷ'}</button>
            {view && <button type="button" className="btn btn-warning" onClick={() => setMode('edit')}><i className="bi bi-pencil-square me-1" />Sửa</button>}
            {!view && (
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting && <span className="spinner-border spinner-border-sm me-1" />} <span>{mode === 'create' ? `Thêm ${C.noun}` : 'Lưu thay đổi'}</span>
              </button>
            )}
          </div>
        </form>
      </Modal>
    </main>
  );
}

function escapeHtml(s: string) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}
