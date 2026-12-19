'use client';
// Header rút gọn của luồng đặt tour (booking → payment → hoàn tất)

import Link from 'next/link';
import LoginButton from './LoginButton';

export default function CheckoutHeader({ step, wrapClass = 'bk-wrap', showSteps = true, failed = false }: { step: 1 | 2 | 3; wrapClass?: string; showSteps?: boolean; failed?: boolean }) {
  const cls = (n: number) => `bk-step ${n === 3 && failed ? 'fail' : n < step ? 'done' : n === step ? 'active' : ''}`;
  return (
    <header className="bk-header">
      <div className={wrapClass}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <Link href="/" className="bk-logo"><img src="/assets/img/logo.webp" alt="VietTrip" /></Link>
        {showSteps && (
          <>
            <nav className="bk-steps" aria-label="Các bước đặt tour">
              <span className={cls(1)}><b>1</b>Nhập thông tin</span><i className="bi bi-chevron-right bk-step-sep" />
              <span className={cls(2)}><b>2</b>Thanh toán</span><i className="bi bi-chevron-right bk-step-sep" />
              <span className={cls(3)}><b>3</b>{failed ? 'Hủy thanh toán' : 'Hoàn tất'}</span>
            </nav>
            <LoginButton />
          </>
        )}
      </div>
    </header>
  );
}
