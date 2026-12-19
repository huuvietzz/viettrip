'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import '@/styles/pages/user-reset-password.css';
import BodyClass from '@/components/common/BodyClass';
import PasswordInput from '@/components/common/PasswordInput';
import useMatchHeaderButton from '@/components/site/useMatchHeaderButton';
import { cx } from '@/lib/format';

export default function ResetPasswordView() {
  const token = useSearchParams().get('token');
  useMatchHeaderButton('.btn-main', 'main-btn');
  const [pw, setPw] = useState('');
  const [cf, setCf] = useState('');
  const [touched, setTouched] = useState({ pw: false, cf: false });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string[] | null>(null);
  const [state, setState] = useState<{ kind: 'form' | 'success' | 'invalid'; message?: string }>(
    token ? { kind: 'form' } : { kind: 'invalid', message: 'Link không hợp lệ: thiếu mã xác thực.' });

  const ok = pw.length >= 6 && cf === pw;
  const pwBad = pw.length < 6 && touched.pw;
  const cfBad = cf !== pw && (touched.cf || cf !== '');

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!ok) return;
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, newPassword: pw, confirmPassword: cf }),
      });
      const json = await res.json();
      if (json.success) return setState({ kind: 'success', message: json.message });
      if (json.code === 400 || res.status === 400 && !json.errors) return setState({ kind: 'invalid', message: json.message });
      setError(Array.isArray(json.errors) && json.errors.length ? json.errors : [json.message]);
    } catch {
      setError(['Không kết nối được tới máy chủ. Vui lòng thử lại.']);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="main reset-main">
      <BodyClass name="reset-password-page pg-user-reset-password" />
      <div className="container reset-wrapper">
        <div className="reset-card">
          {state.kind === 'form' && (
            <div>
              <h4 className="text-center fw-bold mb-4">Đặt lại mật khẩu</h4>
              <form className="row g-3" noValidate onSubmit={onSubmit}>
                <div className="col-12">
                  <label htmlFor="newPassword" className="form-label">Mật khẩu mới <span className="text-danger">(*)</span></label>
                  <PasswordInput className={cx('form-control form-control-rounded', pwBad && 'is-invalid')} id="newPassword" placeholder="Nhập mật khẩu mới" required
                    value={pw} onChange={e => setPw(e.target.value)} onBlur={() => setTouched(t => ({ ...t, pw: true }))}
                    feedback={<div className="invalid-feedback">Mật khẩu phải có ít nhất 6 ký tự</div>} />
                </div>
                <div className="col-12">
                  <label htmlFor="confirmPassword" className="form-label">Nhập lại mật khẩu mới <span className="text-danger">(*)</span></label>
                  <PasswordInput className={cx('form-control form-control-rounded', cfBad && 'is-invalid')} id="confirmPassword" placeholder="Nhập lại mật khẩu mới" required
                    value={cf} onChange={e => setCf(e.target.value)} onBlur={() => setTouched(t => ({ ...t, cf: true }))}
                    feedback={<div className="invalid-feedback">Mật khẩu nhập lại không khớp</div>} />
                </div>
                {error && (
                  <div className="col-12"><div className="text-danger small">{error.map((x, i) => <div key={i}>{x}</div>)}</div></div>
                )}
                <div className="col-12 mt-4">
                  <button className="btn btn-main btn-pill w-100" type="submit" disabled={!ok || loading}>
                    {loading && <span className="spinner-border spinner-border-sm" />}{' '}
                    <span>{loading ? 'Đang xử lý...' : 'Đặt lại mật khẩu'}</span>
                  </button>
                </div>
              </form>
            </div>
          )}
          {state.kind === 'success' && (
            <div className="text-center">
              <div className="status-icon icon-success"><i className="bi bi-check-lg" /></div>
              <h5 className="fw-bold mb-3">Đổi mật khẩu thành công</h5>
              <p className="text-secondary mb-4">{state.message}</p>
              <Link href="/login" className="btn btn-main btn-pill w-100">Đăng nhập ngay</Link>
            </div>
          )}
          {state.kind === 'invalid' && (
            <div className="text-center">
              <div className="status-icon icon-error"><i className="bi bi-exclamation" /></div>
              <h5 className="fw-bold mb-3">Link không hợp lệ</h5>
              <p className="text-secondary mb-4">{state.message}</p>
              <p className="text-muted small mb-4">Link đặt lại mật khẩu chỉ dùng được một lần và có hiệu lực trong 15 phút.</p>
              <Link href="/login" className="btn btn-main btn-pill w-100">Về trang đăng nhập</Link>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
