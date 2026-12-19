'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import '@/styles/pages/admin-pages-login.css';
import BodyClass from '@/components/common/BodyClass';
import { isLoggedIn, saveSession } from '@/lib/adminAuth';
import { cx } from '@/lib/format';

const BACKOFFICE_ROLES = ['ADMIN', 'STAFF'];

export default function AdminLoginView() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [validated, setValidated] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Đã đăng nhập → vào thẳng bảng điều khiển
  useEffect(() => { if (isLoggedIn()) router.replace('/admin'); }, [router]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const em = email.trim();
    setEmail(em);
    if (!e.currentTarget.checkValidity()) { setValidated(true); return; }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: em, password }),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json && json.success) {
        if (!BACKOFFICE_ROLES.includes(json.data.role)) { setError('Tài khoản không có quyền truy cập trang quản trị.'); return; }
        saveSession(json.data);
        router.replace('/admin');
        return;
      }
      if (json && json.errors && json.errors.length) setError(json.errors.join(' • '));   // lỗi @Valid
      else if (json && json.message) setError(json.message);                            // sai mật khẩu, bị khoá...
      else setError('Đăng nhập thất bại (mã lỗi ' + res.status + ').');
      setPassword('');
      document.getElementById('yourPassword')?.focus();
    } catch {
      setError('Không kết nối được tới máy chủ. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main>
      <BodyClass name="pg-admin-pages-login" />
      <div className="container">
        <section className="section register min-vh-100 d-flex flex-column align-items-center justify-content-center py-4">
          <div className="container">
            <div className="row justify-content-center">
              <div className="col-lg-4 col-md-6 d-flex flex-column align-items-center justify-content-center">
                <div className="d-flex justify-content-center py-4">
                  <a href="/admin/login" className="logo d-flex align-items-center w-auto">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/admin-assets/img/logo.png" alt="" />
                    <span className="d-none d-lg-block">VietTrip Admin</span>
                  </a>
                </div>
                <div className="card mb-3 w-100">
                  <div className="card-body">
                    <div className="pt-4 pb-2">
                      <h5 className="card-title text-center pb-0 fs-4">Đăng nhập quản trị</h5>
                      <p className="text-center small">Nhập email và mật khẩu để đăng nhập</p>
                    </div>
                    <form className={cx('row g-3 needs-validation', validated && 'was-validated')} noValidate onSubmit={onSubmit}>
                      <div className="col-12">
                        <label htmlFor="yourEmail" className="form-label">Email</label>
                        <input type="email" name="email" className="form-control" id="yourEmail" autoComplete="username" required autoFocus
                          value={email} onChange={e => { setEmail(e.target.value); setError(null); }} />
                        <div className="invalid-feedback">Vui lòng nhập email hợp lệ.</div>
                      </div>
                      <div className="col-12">
                        <label htmlFor="yourPassword" className="form-label">Mật khẩu</label>
                        <div className="input-group has-validation">
                          <input type={showPw ? 'text' : 'password'} name="password" className="form-control" id="yourPassword" autoComplete="current-password" required
                            value={password} onChange={e => { setPassword(e.target.value); setError(null); }} />
                          <button className="btn btn-outline-secondary password-toggle" type="button" tabIndex={-1} aria-label="Hiện mật khẩu" onClick={() => setShowPw(s => !s)}>
                            <i className={showPw ? 'bi bi-eye-slash' : 'bi bi-eye'} />
                          </button>
                          <div className="invalid-feedback">Vui lòng nhập mật khẩu.</div>
                        </div>
                      </div>
                      {error && <div className="col-12"><div className="alert alert-danger py-2 small mb-0" role="alert">{error}</div></div>}
                      <div className="col-12">
                        <button className="btn btn-primary w-100" type="submit" disabled={loading}>
                          {loading && <span className="spinner-border spinner-border-sm" aria-hidden="true" />}{' '}
                          <span>{loading ? 'Đang đăng nhập...' : 'Đăng nhập'}</span>
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
