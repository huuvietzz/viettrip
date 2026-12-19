'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import '@/styles/pages/user-pages-register.css';
import BodyClass from '@/components/common/BodyClass';
import PasswordInput from '@/components/common/PasswordInput';
import useMatchHeaderButton from '@/components/site/useMatchHeaderButton';
import { cx } from '@/lib/format';

const PHONE_REGEX = /^0[0-9]{9}$/;   // bắt đầu bằng 0, tổng 10 số
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Field = 'fullName' | 'phoneNumber' | 'email' | 'password' | 'confirmPassword';

export default function RegisterView() {
  useMatchHeaderButton('.btn-register-submit', 'reg-btn');
  const [f, setF] = useState({ fullName: '', phoneNumber: '', email: '', address: '', password: '', confirmPassword: '' });
  const [terms, setTerms] = useState(false);
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [loading, setLoading] = useState(false);
  const [registered, setRegistered] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string; errors?: string[] } | null>(null);

  const valid: Record<Field, boolean> = {
    fullName: f.fullName.trim() !== '',
    phoneNumber: PHONE_REGEX.test(f.phoneNumber.trim()),
    email: EMAIL_REGEX.test(f.email.trim()),
    password: f.password.length >= 6,
    confirmPassword: f.confirmPassword !== '' && f.confirmPassword === f.password && f.password.length >= 6,
  };
  const allValid = Object.values(valid).every(Boolean) && terms;
  // Báo đỏ khi rời ô mà sai; gõ lại đúng thì hết đỏ. Ô nhập lại: báo ngay khi mật khẩu đổi mà không khớp
  const bad = (k: Field) => !valid[k] && (touched[k] || (k === 'confirmPassword' && f.confirmPassword !== ''));
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF(s => ({ ...s, [k]: e.target.value }));
  const blur = (k: Field) => () => setTouched(t => ({ ...t, [k]: true }));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!allValid) return;
    setResult(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: f.fullName.trim(),
          phoneNumber: f.phoneNumber.trim(),
          email: f.email.trim(),
          address: f.address.trim() || null,
          password: f.password,
          confirmPassword: f.confirmPassword,
          termsAccepted: terms,
        }),
      });
      const json = await res.json();
      if (json.success) {
        setRegistered(true);
        setResult({ ok: true, message: json.message });
      } else {
        setResult({ ok: false, message: json.message || 'Đăng ký thất bại.', errors: Array.isArray(json.errors) ? json.errors : undefined });
      }
    } catch {
      setResult({ ok: false, message: 'Không kết nối được tới máy chủ. Vui lòng thử lại.' });
    } finally {
      setLoading(false);
      setTimeout(() => document.getElementById('resultMessageBox')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 0);
    }
  }

  return (
    <main className="main register-main">
      <BodyClass name="register-page pg-user-pages-register" />
      <div className="container register-wrapper">
        <div className="register-card">
          <h4 className="text-center fw-bold mb-2">Đăng ký tài khoản</h4>
          <p className="text-center text-muted small mb-4">
            Quý khách vui lòng điền thông tin vào mẫu bên dưới để đăng ký thành viên. Xin chân thành cảm ơn quý khách.
          </p>
          <form className="row g-3" noValidate onSubmit={onSubmit}>
            <fieldset disabled={registered} style={{ display: 'contents' }}>
              <div className="col-md-6">
                <label htmlFor="fullName" className="form-label">Họ tên <span className="text-danger">(*)</span></label>
                <input type="text" className={cx('form-control', bad('fullName') && 'is-invalid')} id="fullName" placeholder="Ví dụ: Nguyễn Văn A"
                  maxLength={255} required value={f.fullName} onChange={set('fullName')} onBlur={blur('fullName')} />
                <div className="invalid-feedback">Vui lòng nhập họ tên</div>
              </div>
              <div className="col-md-6">
                <label htmlFor="phoneNumber" className="form-label">Số điện thoại <span className="text-danger">(*)</span></label>
                <input type="tel" className={cx('form-control', bad('phoneNumber') && 'is-invalid')} id="phoneNumber" placeholder="Ví dụ: 0901234567"
                  maxLength={10} required value={f.phoneNumber} onChange={set('phoneNumber')} onBlur={blur('phoneNumber')} />
                <div className="invalid-feedback">Số điện thoại phải gồm 10 chữ số, bắt đầu bằng số 0</div>
              </div>
              <div className="col-md-6">
                <label htmlFor="email" className="form-label">Email <span className="text-danger">(*)</span></label>
                <input type="email" className={cx('form-control', bad('email') && 'is-invalid')} id="email" placeholder="Ví dụ: email@example.com"
                  maxLength={255} required value={f.email} onChange={set('email')} onBlur={blur('email')} />
                <div className="invalid-feedback">Vui lòng nhập email hợp lệ</div>
              </div>
              <div className="col-md-6">
                <label htmlFor="address" className="form-label">Địa chỉ</label>
                <input type="text" className="form-control" id="address" placeholder="Ví dụ: 190 Pasteur, Phường Xuân Hoà, TP.HCM"
                  maxLength={255} value={f.address} onChange={set('address')} />
              </div>
              <div className="col-md-6">
                <label htmlFor="password" className="form-label">Mật khẩu <span className="text-danger">(*)</span></label>
                <PasswordInput className={cx('form-control', bad('password') && 'is-invalid')} id="password" placeholder="Nhập mật khẩu" required
                  value={f.password} onChange={set('password')} onBlur={blur('password')}
                  feedback={<div className="invalid-feedback">Mật khẩu phải có ít nhất 6 ký tự</div>} />
              </div>
              <div className="col-md-6">
                <label htmlFor="confirmPassword" className="form-label">Nhập lại mật khẩu mới <span className="text-danger">(*)</span></label>
                <PasswordInput className={cx('form-control', bad('confirmPassword') && 'is-invalid')} id="confirmPassword" placeholder="Nhập lại mật khẩu mới" required
                  value={f.confirmPassword} onChange={set('confirmPassword')} onBlur={blur('confirmPassword')}
                  feedback={<div className="invalid-feedback">Mật khẩu nhập lại không khớp</div>} />
              </div>

              {result && (
                <div className="col-12 mt-3" id="resultMessageBox">
                  <div className={cx('custom-msg-box', result.ok && 'msg-success')}>
                    <i className={result.ok ? 'bi bi-check-circle-fill' : 'bi bi-exclamation-circle-fill'} />
                    <span>
                      {result.errors?.length
                        ? <><strong>{result.message}</strong>{result.errors.map((er, i) => <span key={i}><br />{er}</span>)}</>
                        : result.message}
                    </span>
                  </div>
                </div>
              )}

              <div className="col-12 mt-4 text-start">
                <div className="form-check d-inline-block text-start">
                  <input className="form-check-input" type="checkbox" id="termsAccepted" required checked={terms} onChange={e => setTerms(e.target.checked)} />
                  <label className="form-check-label small" htmlFor="termsAccepted">
                    Tôi đồng ý với <a href="/privacy" target="_blank">Chính sách bảo vệ dữ liệu cá nhân</a> và <a href="/terms" target="_blank">Các điều khoản</a>
                  </label>
                </div>
              </div>
              <div className="col-12 mt-4">
                <button className="btn btn-register-submit btn-pill w-100 mb-3" type="submit" disabled={!allValid || loading || registered}>
                  {loading && <span className="spinner-border spinner-border-sm" />}{' '}
                  <span>{loading ? 'Đang xử lý...' : 'Hoàn tất đăng ký'}</span>
                </button>
                <Link href="/login" className="btn btn-outline-secondary btn-pill w-100" style={{ color: '#495057' }}>
                  <i className="bi bi-arrow-left me-1" />Quay lại đăng nhập
                </Link>
              </div>
            </fieldset>
          </form>
        </div>
      </div>
    </main>
  );
}
