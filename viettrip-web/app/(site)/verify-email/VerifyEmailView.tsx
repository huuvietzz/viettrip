'use client';
// Token nằm trên query string của link trong email: /verify-email?token=...
// (link cũ /user/verify-email.html?token=... được next.config.ts chuyển hướng về đây)

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import '@/styles/pages/user-verify-email.css';
import BodyClass from '@/components/common/BodyClass';

type State = { kind: 'loading' } | { kind: 'success'; message: string } | { kind: 'error'; message: string };

export default function VerifyEmailView() {
  const token = useSearchParams().get('token');
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [seconds, setSeconds] = useState(3);
  const started = useRef(false);   // StrictMode chạy effect 2 lần → token dùng 1 lần sẽ báo "đã dùng"

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!token) { setState({ kind: 'error', message: 'Link không hợp lệ: thiếu mã xác thực.' }); return; }
    (async () => {
      try {
        const res = await fetch('/api/auth/verify-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token }),
        });
        const json = await res.json();
        if (json.success) setState({ kind: 'success', message: json.message });
        // INVALID_TOKEN / TOKEN_EXPIRED / TOKEN_ALREADY_USED
        else setState({ kind: 'error', message: json.message || 'Link xác thực không hợp lệ hoặc đã hết hạn.' });
      } catch {
        setState({ kind: 'error', message: 'Không kết nối được tới máy chủ. Vui lòng thử lại.' });
      }
    })();
  }, [token]);

  // Đếm ngược rồi tự chuyển sang trang đăng nhập
  useEffect(() => {
    if (state.kind !== 'success') return;
    if (seconds <= 0) { router.push('/login?verified=true'); return; }
    const t = setTimeout(() => setSeconds(s => s - 1), 1000);
    return () => clearTimeout(t);
  }, [state.kind, seconds, router]);

  return (
    <main className="py-5">
      <BodyClass name="pg-user-verify-email" />
      <div className="container verify-wrapper">
        <div className="text-center mb-4">
          <Link href="/" className="logo d-inline-flex align-items-center text-decoration-none">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/assets/img/logo.webp" alt="VietTrip" height={48} />
          </Link>
        </div>
        <div className="verify-card text-center">
          {state.kind === 'loading' && (
            <div>
              <div className="spinner-border text-primary mb-3" style={{ width: '3rem', height: '3rem' }} />
              <p className="text-muted mb-0">Đang xác thực email của bạn...</p>
            </div>
          )}
          {state.kind === 'success' && (
            <div>
              <div className="status-icon icon-success"><i className="bi bi-check-lg" /></div>
              <h5 className="fw-bold mb-3">Xác thực thành công</h5>
              <p className="text-secondary mb-4">{state.message}</p>
              <p className="text-muted small mb-4">Đang chuyển tới trang đăng nhập sau <span>{Math.max(seconds, 0)}</span> giây...</p>
              <Link href="/login?verified=true" className="btn btn-primary btn-pill w-100">Đăng nhập ngay</Link>
            </div>
          )}
          {state.kind === 'error' && (
            <div>
              <div className="status-icon icon-error"><i className="bi bi-exclamation" /></div>
              <h5 className="fw-bold mb-3">Xác thực không thành công</h5>
              <p className="text-secondary mb-4">{state.message}</p>
              <p className="text-muted small mb-4">
                Link xác thực chỉ dùng được một lần và có hiệu lực trong 24 giờ. Nếu link đã hết hạn, vui lòng đăng ký lại bằng chính email này để nhận link mới.
              </p>
              <Link href="/register" className="btn btn-primary btn-pill w-100 mb-2">Về trang đăng ký</Link>{' '}
              <Link href="/login" className="btn btn-outline-secondary btn-pill w-100">Về trang đăng nhập</Link>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
