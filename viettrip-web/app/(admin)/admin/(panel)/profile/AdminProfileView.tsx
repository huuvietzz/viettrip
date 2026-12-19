'use client';
/**
 * Hồ sơ cá nhân ADMIN / STAFF — /api/admin/account-info
 *   GET / PUT (AdminUpdateProfileRequest; chỉ ADMIN đổi được email, đổi email → BE trả token mới)
 *   POST / DELETE /avatar (multipart "file") · PUT /password
 */

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import '@/styles/pages/admin-profile.css';
import BodyClass from '@/components/common/BodyClass';
import PasswordInput from '@/components/common/PasswordInput';
import { DefaultAvatarSvg } from '@/components/site/UserAvatar';
import { apiErrorText } from '@/components/admin/ui';
import { adminGet, adminRequest, saveSession, updateUser } from '@/lib/adminAuth';
import { cx, fmtDate } from '@/lib/format';

const PHONE_REGEX = /^0[0-9]{9}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
const GENDER_LABEL: Record<string, string> = { MALE: 'Nam', FEMALE: 'Nữ', OTHER: 'Khác' };
const ROLE_LABEL: Record<string, string> = { ADMIN: 'Quản trị viên', STAFF: 'Nhân viên' };

interface Profile {
  userId: number; fullName?: string; email?: string; phoneNumber?: string; address?: string; dateOfBirth?: string; gender?: string;
  avatarUrl?: string | null; role?: string; token?: string;
}
type Tab = 'overview' | 'edit' | 'password';

export default function AdminProfileView() {
  const [p, setP] = useState<Profile | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('overview');
  const [form, setForm] = useState({ fullName: '', email: '', phoneNumber: '', dateOfBirth: '', gender: '', address: '' });
  const [fe, setFe] = useState<{ fullName?: string; email?: string; phoneNumber?: string }>({});
  const [infoAlert, setInfoAlert] = useState<{ type: string; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [pe, setPe] = useState<{ current?: string; next?: string; confirm?: string }>({});
  const [pwAlert, setPwAlert] = useState<{ type: string; text: string } | null>(null);
  const [pwBusy, setPwBusy] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarMsg, setAvatarMsg] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [broken, setBroken] = useState(false);
  const fileId = 'avatarInput';

  function fill(u: Profile) {
    setP(u);
    setBroken(false);
    setForm({ fullName: u.fullName || '', email: u.email || '', phoneNumber: u.phoneNumber || '', dateOfBirth: u.dateOfBirth || '', gender: u.gender || '', address: u.address || '' });
  }

  useEffect(() => {
    adminGet<Profile>('/api/admin/account-info')
      .then(u => { fill(u); updateUser({ fullName: u.fullName, avatarUrl: u.avatarUrl || null }); })
      .catch(e => setLoadErr(apiErrorText(e, 'Không tải được thông tin tài khoản.')));
  }, []);

  /* ----- Ảnh đại diện ----- */
  async function upload(file: File) {
    if (!AVATAR_TYPES.includes(file.type)) return setAvatarMsg('Chỉ chấp nhận ảnh JPG, PNG hoặc WEBP');
    if (file.size > AVATAR_MAX_BYTES) return setAvatarMsg('Ảnh không được vượt quá 2MB');
    const url = URL.createObjectURL(file);
    setPreview(url);
    setAvatarBusy(true);
    const fd = new FormData();
    fd.append('file', file);   // khớp @RequestParam("file")
    try {
      const r = await adminRequest<{ avatarUrl: string }>('/api/admin/account-info/avatar', { method: 'POST', body: fd });
      setP(x => x && { ...x, avatarUrl: r.data.avatarUrl });
      setBroken(false);
      updateUser({ avatarUrl: r.data.avatarUrl });   // header đổi ảnh ngay
    } catch (e) {
      setAvatarMsg(apiErrorText(e, (e as { status?: number }).status === 413 ? 'Ảnh không được vượt quá 2MB' : 'Không tải được ảnh lên'));
    } finally {
      URL.revokeObjectURL(url);
      setPreview(null);
      setAvatarBusy(false);
    }
  }
  async function removeAvatar() {
    setAvatarMsg(null);
    setAvatarBusy(true);
    try {
      await adminRequest('/api/admin/account-info/avatar', { method: 'DELETE' });
      setP(x => x && { ...x, avatarUrl: null });
      updateUser({ avatarUrl: null });
    } catch (e) {
      setAvatarMsg(apiErrorText(e, 'Không xoá được ảnh'));
    } finally {
      setAvatarBusy(false);
    }
  }
  const pick = () => { setAvatarMsg(null); document.getElementById(fileId)?.click(); };

  /* ----- Sửa hồ sơ ----- */
  async function save(e: FormEvent) {
    e.preventDefault();
    setInfoAlert(null);
    const errs: typeof fe = {};
    if (!form.fullName.trim()) errs.fullName = 'Vui lòng nhập họ tên';
    if (!EMAIL_REGEX.test(form.email.trim())) errs.email = 'Email không đúng định dạng';
    if (!PHONE_REGEX.test(form.phoneNumber.trim())) errs.phoneNumber = 'Số điện thoại phải gồm 10 chữ số, bắt đầu bằng 0';
    setFe(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    try {
      const r = await adminRequest<Profile>('/api/admin/account-info', {
        method: 'PUT',
        body: {
          fullName: form.fullName.trim(), email: form.email.trim(),   // STAFF: ô bị khoá → luôn là email hiện tại
          phoneNumber: form.phoneNumber.trim(), address: form.address.trim() || null,
          dateOfBirth: form.dateOfBirth || null, gender: form.gender || null,
        },
      });
      const d = r.data;
      // Đổi email → JWT cũ (subject = email) hết dùng được → lưu token mới
      if (d.token) saveSession({ token: d.token, userId: d.userId, email: d.email || '', fullName: d.fullName || '', role: d.role || '', avatarUrl: d.avatarUrl });
      else updateUser({ fullName: d.fullName, avatarUrl: d.avatarUrl || null });
      fill(d);
      setInfoAlert({ type: 'success', text: r.message || 'Cập nhật thành công' });
    } catch (err) {
      setInfoAlert({ type: 'danger', text: apiErrorText(err, 'Cập nhật thất bại') });
    } finally {
      setSaving(false);
    }
  }

  /* ----- Đổi mật khẩu ----- */
  async function changePw(e: FormEvent) {
    e.preventDefault();
    setPwAlert(null);
    const errs: typeof pe = {};
    if (!pw.current) errs.current = 'Vui lòng nhập mật khẩu hiện tại';
    if (pw.next.length < 6) errs.next = 'Mật khẩu phải có ít nhất 6 ký tự';
    else if (pw.next === pw.current) errs.next = 'Mật khẩu mới phải khác mật khẩu hiện tại';
    if (pw.confirm !== pw.next) errs.confirm = 'Mật khẩu nhập lại không khớp';
    setPe(errs);
    if (Object.keys(errs).length) return;
    setPwBusy(true);
    try {
      const r = await adminRequest('/api/admin/account-info/password', { method: 'PUT', body: { currentPassword: pw.current, newPassword: pw.next, confirmPassword: pw.confirm } });
      setPw({ current: '', next: '', confirm: '' });
      setPwAlert({ type: 'success', text: r.message || 'Đổi mật khẩu thành công' });
    } catch (err) {
      setPwAlert({ type: 'danger', text: apiErrorText(err, 'Đổi mật khẩu thất bại') });
    } finally {
      setPwBusy(false);
    }
  }

  const isAdmin = p?.role === 'ADMIN';
  const roleText = p ? ROLE_LABEL[p.role || ''] || p.role || '—' : '—';
  const avatar = preview || (broken ? null : p?.avatarUrl);
  const setF = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => { const v = e.target.value; setForm(f => ({ ...f, [k]: v })); setFe(x => ({ ...x, [k]: undefined })); };

  return (
    <main id="main" className="main">
      <BodyClass name="pg-admin-profile" />
      <div className="pagetitle">
        <h1>Hồ sơ cá nhân</h1>
        <nav><ol className="breadcrumb"><li className="breadcrumb-item"><Link href="/admin">Trang chủ</Link></li><li className="breadcrumb-item active">Hồ sơ cá nhân</li></ol></nav>
      </div>
      <section className="section profile">
        {!p ? (
          <div className="text-center py-5">
            {loadErr ? <p className="text-danger mb-0">{loadErr}</p> : <><div className="spinner-border text-primary" /><p className="text-muted mt-3 mb-0">Đang tải thông tin tài khoản...</p></>}
          </div>
        ) : (
          <div className="row">
            <div className="col-xl-4">
              <div className="card">
                <div className="card-body profile-card pt-4 d-flex flex-column align-items-center">
                  <div className={cx('avatar-wrap', avatarBusy && 'uploading')} role="button" tabIndex={0} title="Đổi ảnh đại diện" aria-label="Đổi ảnh đại diện"
                    onClick={pick} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } }}>
                    {avatar
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img className="avatar-img" src={avatar} alt="Ảnh đại diện" onError={() => setBroken(true)} />
                      : <div className="avatar-default"><DefaultAvatarSvg /></div>}
                    <div className="avatar-overlay">{avatarBusy ? <span className="spinner-border spinner-border-sm" /> : <i className="bi bi-camera" />}</div>
                  </div>
                  <input type="file" id={fileId} accept="image/jpeg,image/png,image/webp" hidden
                    onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) upload(f); }} />
                  <div className="avatar-actions">
                    <button type="button" disabled={avatarBusy} onClick={pick}>Đổi ảnh</button>
                    {p.avatarUrl && <><span className="text-muted mx-1">·</span><button type="button" className="btn-remove" disabled={avatarBusy} onClick={removeAvatar}>Xoá ảnh</button></>}
                  </div>
                  {avatarMsg && <div className="avatar-msg text-danger">{avatarMsg}</div>}
                  <h2>{p.fullName || '—'}</h2>
                  <h3>{roleText}</h3>
                </div>
              </div>
            </div>

            <div className="col-xl-8">
              <div className="card">
                <div className="card-body pt-3">
                  <ul className="nav nav-tabs nav-tabs-bordered">
                    {([['overview', 'Tổng quan'], ['edit', 'Chỉnh sửa hồ sơ'], ['password', 'Đổi mật khẩu']] as const).map(([k, l]) => (
                      <li key={k} className="nav-item"><button className={cx('nav-link', tab === k && 'active')} onClick={() => setTab(k)}>{l}</button></li>
                    ))}
                  </ul>
                  <div className="tab-content pt-2">
                    {tab === 'overview' && (
                      <div className="tab-pane fade show active profile-overview">
                        <h5 className="card-title">Chi tiết hồ sơ</h5>
                        {([
                          ['Họ và tên', p.fullName], ['Vai trò', roleText], ['Email', p.email], ['Số điện thoại', p.phoneNumber],
                          ['Ngày sinh', fmtDate(p.dateOfBirth)], ['Giới tính', GENDER_LABEL[p.gender || '']], ['Địa chỉ', p.address],
                        ] as const).map(([l, v]) => (
                          <div key={l} className="row"><div className="col-lg-3 col-md-4 label">{l}</div><div className="col-lg-9 col-md-8">{v || '—'}</div></div>
                        ))}
                      </div>
                    )}

                    {tab === 'edit' && (
                      <div className="tab-pane fade show active profile-edit pt-3">
                        {infoAlert && <div className={`alert alert-${infoAlert.type}`} role="alert">{infoAlert.text}</div>}
                        <form noValidate onSubmit={save}>
                          {([
                            ['fullName', 'Họ và tên', 'text', true, 255],
                            ['email', 'Email', 'email', isAdmin, 255],
                            ['phoneNumber', 'Số điện thoại', 'tel', true, 10],
                          ] as const).map(([k, label, type, req, max]) => (
                            <div key={k} className="row mb-3">
                              <label htmlFor={k} className="col-md-4 col-lg-3 col-form-label">{label} {req && <span className="text-danger">*</span>}</label>
                              <div className="col-md-8 col-lg-9">
                                <input type={type} className={cx('form-control', fe[k] && 'is-invalid')} id={k} maxLength={max}
                                  disabled={k === 'email' && !isAdmin} value={form[k]} onChange={setF(k)} />
                                <div className="invalid-feedback">{fe[k]}</div>
                              </div>
                            </div>
                          ))}
                          <div className="row mb-3">
                            <label htmlFor="dateOfBirth" className="col-md-4 col-lg-3 col-form-label">Ngày sinh</label>
                            <div className="col-md-8 col-lg-9"><input type="date" className="form-control" id="dateOfBirth" value={form.dateOfBirth} onChange={setF('dateOfBirth')} /></div>
                          </div>
                          <div className="row mb-3">
                            <label htmlFor="gender" className="col-md-4 col-lg-3 col-form-label">Giới tính</label>
                            <div className="col-md-8 col-lg-9">
                              <select className="form-select" id="gender" value={form.gender} onChange={setF('gender')}>
                                <option value="">-- Chọn --</option><option value="MALE">Nam</option><option value="FEMALE">Nữ</option><option value="OTHER">Khác</option>
                              </select>
                            </div>
                          </div>
                          <div className="row mb-3">
                            <label htmlFor="address" className="col-md-4 col-lg-3 col-form-label">Địa chỉ</label>
                            <div className="col-md-8 col-lg-9"><input type="text" className="form-control" id="address" maxLength={255} value={form.address} onChange={setF('address')} /></div>
                          </div>
                          <div className="text-center">
                            <button type="submit" className="btn btn-primary" disabled={saving}>
                              {saving && <span className="spinner-border spinner-border-sm" />} <span>{saving ? 'Đang lưu...' : 'Lưu thay đổi'}</span>
                            </button>
                            <button type="button" className="btn btn-light ms-2" onClick={() => { fill(p); setInfoAlert(null); setFe({}); }}>Hoàn tác</button>
                          </div>
                        </form>
                      </div>
                    )}

                    {tab === 'password' && (
                      <div className="tab-pane fade show active pt-3">
                        {pwAlert && <div className={`alert alert-${pwAlert.type}`} role="alert">{pwAlert.text}</div>}
                        <form noValidate onSubmit={changePw}>
                          {([
                            ['current', 'currentPassword', 'Mật khẩu hiện tại', 'current-password', ''],
                            ['next', 'newPassword', 'Mật khẩu mới', 'new-password', 'Ít nhất 6 ký tự'],
                            ['confirm', 'confirmPassword', 'Nhập lại mật khẩu mới', 'new-password', ''],
                          ] as const).map(([k, id, label, ac, ph]) => (
                            <div key={k} className="row mb-3">
                              <label htmlFor={id} className="col-md-4 col-lg-3 col-form-label">{label}</label>
                              <div className="col-md-8 col-lg-9">
                                <PasswordInput className={cx('form-control', pe[k] && 'is-invalid')} id={id} autoComplete={ac} placeholder={ph || undefined}
                                  value={pw[k]} onChange={e => { const v = e.target.value; setPw(x => ({ ...x, [k]: v })); }} />
                                {pe[k] && <div className="invalid-feedback d-block">{pe[k]}</div>}
                              </div>
                            </div>
                          ))}
                          <div className="text-center">
                            <button type="submit" className="btn btn-primary" disabled={pwBusy}>
                              {pwBusy && <span className="spinner-border spinner-border-sm" />} <span>{pwBusy ? 'Đang xử lý...' : 'Đổi mật khẩu'}</span>
                            </button>
                          </div>
                        </form>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
