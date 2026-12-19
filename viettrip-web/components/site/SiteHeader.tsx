'use client';
// Header chung phía khách (thay header lặp lại ở từng file HTML + main.js của template)

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import LoginButton from './LoginButton';

const NAV = [
  { href: '/', label: 'Trang chủ', pages: [] as string[] },
  { href: '/about', label: 'Về chúng tôi', pages: [] },
  { href: '/destinations', label: 'Điểm đến', pages: [] },
  { href: '/tours', label: 'Tours', pages: ['/tour-details', '/booking'] },
  { href: '/contact', label: 'Liên hệ', pages: [] },
];

export default function SiteHeader() {
  const path = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  // .scrolled khi cuộn quá 100px (main.js của template)
  useEffect(() => {
    const onScroll = () => document.body.classList.toggle('scrolled', window.scrollY > 100);
    onScroll();
    document.addEventListener('scroll', onScroll);
    return () => document.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    document.body.classList.toggle('mobile-nav-active', mobileOpen);
    return () => document.body.classList.remove('mobile-nav-active');
  }, [mobileOpen]);

  useEffect(() => setMobileOpen(false), [path]);

  return (
    <header id="header" className="header d-flex align-items-center fixed-top">
      <div className="header-container container-fluid container-xl position-relative d-flex align-items-center justify-content-between">
        <Link href="/" className="logo d-flex align-items-center me-auto me-xl-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/assets/img/logo.webp" alt="VietTrip" />
        </Link>
        <nav id="navmenu" className="navmenu">
          <ul>
            {NAV.map(n => (
              <li key={n.href}>
                <Link href={n.href} className={path === n.href || n.pages.includes(path) ? 'active' : ''}>{n.label}</Link>
              </li>
            ))}
          </ul>
          <i className={`mobile-nav-toggle d-xl-none bi ${mobileOpen ? 'bi-x' : 'bi-list'}`} onClick={() => setMobileOpen(o => !o)} />
        </nav>
        <LoginButton />
      </div>
    </header>
  );
}
