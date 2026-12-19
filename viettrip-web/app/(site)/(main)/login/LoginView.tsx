'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import '@/styles/pages/user-pages-login.css';
import BodyClass from '@/components/common/BodyClass';
import Modal from '@/components/common/Modal';
import PasswordInput from '@/components/common/PasswordInput';
import useMatchHeaderButton from '@/components/site/useMatchHeaderButton';
import { saveLogin, safeRedirect } from '@/lib/userAuth';
import { cx } from '@/lib/format';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginView() {
  const router = useRouter();
  const params = useSearchParams();
  useMatchHeaderButton('.btn-login-main', 'login-btn');

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [invalid, setInvalid] = useState({ username: false, password: false });
  const [loading, setLoading] = useState(false);
  const [errorPopup, setErrorPopup] = useState<string | null>(null);

  // Quên mật khẩu
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotInvalid, setForgotInvalid] = useState<string | null>(null);
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotResult, setForgotResult] = useState<{ ok: boolean; text: string } | null>(null);

  // Vừa xác thực email xong thì /verify-email chuyển về đây kèm ?verified=true
  const verified = params.get('verified') === 'true';

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const u = username.trim();
    const inv = { username: !u, password: !password };
    setInvalid(inv);
    if (inv.username || inv.password) return;

    setLoading(true);
    try {
      // Tên field PHẢI khớp LoginRequest.java: emailOrPhone
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emailOrPhone: u, password }),
      });
      const json = await res.json();
      if (json.success) {
        saveLogin(json.data);
        router.push(safeRedirect(params.get('redirect')));
        return;
      }
      // 403 = chưa xác thực email, 401 = sai thông tin đăng nhập
      setErrorPopup(json.message || 'Tài khoản hoặc mật khẩu không đúng');
    } catch {
      setErrorPopup('Không kết nối được tới máy chủ. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  }

  function closeForgot() {
    setForgotOpen(false);
    setForgotEmail('');
    setForgotInvalid(null);
    setForgotResult(null);
  }

  async function onForgot(e: FormEvent) {
    e.preventDefault();
    setForgotResult(null);
    const val = forgotEmail.trim();
    if (!val) return setForgotInvalid('Vui lòng nhập email');
    if (!EMAIL_REGEX.test(val)) return setForgotInvalid('Email không hợp lệ');
    setForgotLoading(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: val }),
      });
      const json = await res.json();
      // BE cố tình trả cùng một message dù email có tồn tại hay không (không dò được tài khoản)
      setForgotResult({ ok: !!json.success, text: json.message });
    } catch {
      setForgotResult({ ok: false, text: 'Không kết nối được tới máy chủ.' });
    } finally {
      setForgotLoading(false);
    }
  }

  const forgotDone = forgotResult?.ok === true;

  return (
    <main className="main login-main">
      <BodyClass name="login-page pg-user-pages-login" />
      <div className="container login-wrapper">
        <div className="login-card">
          <h4 className="text-center fw-bold mb-4">Đăng nhập</h4>
          {verified && (
            <div className="alert alert-success" role="alert">Xác thực email thành công. Bạn có thể đăng nhập ngay bây giờ.</div>
          )}
          <form className="row g-3" noValidate onSubmit={onSubmit}>
            <div className="col-12">
              <label htmlFor="username" className="form-label">Số điện thoại hoặc email <span className="text-danger">(*)</span></label>
              <input type="text" className={cx('form-control form-control-rounded', invalid.username && 'is-invalid')} id="username"
                placeholder="Nhập số điện thoại hoặc email" required value={username}
                onChange={e => { setUsername(e.target.value); setInvalid(v => ({ ...v, username: false })); }} />
              <div className="invalid-feedback">Vui lòng nhập số điện thoại hoặc email</div>
            </div>
            <div className="col-12">
              <label htmlFor="password" className="form-label">Mật khẩu <span className="text-danger">(*)</span></label>
              <PasswordInput className={cx('form-control form-control-rounded', invalid.password && 'is-invalid')} id="password"
                placeholder="Nhập mật khẩu" required value={password}
                onChange={e => { setPassword(e.target.value); setInvalid(v => ({ ...v, password: false })); }}
                feedback={<div className="invalid-feedback">Vui lòng nhập mật khẩu</div>} />
            </div>
            <div className="col-12 text-end mt-2">
              <a href="#" className="text-decoration-none small" onClick={e => { e.preventDefault(); setForgotOpen(true); }}>Quên mật khẩu?</a>
            </div>
            <div className="col-12 mt-4">
              <button className="btn btn-login-main btn-pill w-100 mb-3" type="submit" disabled={loading}>
                {loading && <span className="spinner-border spinner-border-sm" />}{' '}
                <span>{loading ? 'Đang xử lý...' : 'Đăng nhập'}</span>
              </button>
              <Link href="/register" className="btn btn-register btn-pill w-100">Đăng ký ngay</Link>
            </div>
          </form>
        </div>
      </div>

      <Modal show={!!errorPopup} onHide={() => setErrorPopup(null)} dialogClassName="modal-dialog-centered modal-sm" contentClassName="modal-content-rounded py-4 px-3">
        <div className="modal-body text-center p-0">
          <div className="modal-error-icon"><i className="bi bi-exclamation" /></div>
          <h5 className="fw-bold mb-2 text-dark">Thông báo</h5>
          <p className="text-secondary mb-4">{errorPopup}</p>
          <button type="button" className="btn btn-orange" onClick={() => setErrorPopup(null)}>OK</button>
        </div>
      </Modal>

      <Modal show={forgotOpen} onHide={closeForgot} dialogClassName="modal-dialog-centered" contentClassName="modal-content-rounded" labelledBy="forgotPasswordModalLabel">
        <div className="modal-header modal-header-custom">
          <h5 className="modal-title w-100 text-center fw-bold" id="forgotPasswordModalLabel">Quên mật khẩu</h5>
          <button type="button" className="btn-close" aria-label="Đóng" onClick={closeForgot} />
        </div>
        <div className="modal-body px-4 pb-4 pt-2">
          <p className="text-center text-muted small mb-4">Vui lòng nhập email</p>
          <form noValidate onSubmit={onForgot}>
            <div className="mb-3">
              <label htmlFor="forgotEmail" className="form-label">Email <span className="text-danger">(*)</span></label>
              <input type="email" className={cx('form-control form-control-rounded', forgotInvalid && 'is-invalid')} id="forgotEmail"
                placeholder="Nhập email của bạn" required value={forgotEmail} disabled={forgotDone}
                onChange={e => { setForgotEmail(e.target.value); setForgotInvalid(null); setForgotResult(null); }} />
              <div className="invalid-feedback">{forgotInvalid}</div>
            </div>
            {forgotResult && <div className={`forgot-msg mb-3 ${forgotResult.ok ? 'text-success' : 'text-danger'}`}>{forgotResult.text}</div>}
            <button className="btn btn-login-main btn-pill w-100" type="submit" disabled={forgotLoading || forgotDone || !forgotEmail.trim()}>
              {forgotLoading && <span className="spinner-border spinner-border-sm" />}{' '}
              <span>{forgotLoading ? 'Đang xử lý...' : 'Lấy lại mật khẩu'}</span>
            </button>
          </form>
        </div>
      </Modal>
    </main>
  );
}
