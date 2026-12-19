'use client';
// Khung trang quản trị: kiểm tra đăng nhập, header, sidebar (NiceAdmin) — thay admin-auth.js + sidebar-mini.js + main.js

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { ADMIN_LOGIN, DEFAULT_AVATAR, clearSession, isLoggedIn, logout, useAdminUser } from '@/lib/adminAuth';

interface NavItem { href: string; icon: string; label: string; pages?: string[]; adminOnly?: boolean }
const NAV: Array<NavItem | string> = [
  { href: '/admin', icon: 'bi-grid', label: 'Bảng điều khiển' },
  'Kinh doanh',
  { href: '/admin/bookings', icon: 'bi-cart-check', label: 'Quản lý đặt tour' },
  { href: '/admin/payments', icon: 'bi-credit-card', label: 'Quản lý thanh toán' },
  { href: '/admin/promotions', icon: 'bi-tags', label: 'Quản lý khuyến mãi' },
  'Sản phẩm',
  { href: '/admin/tours', icon: 'bi-map', label: 'Quản lý tour', pages: ['/admin/tour-form'] },
  { href: '/admin/tour-schedules', icon: 'bi-calendar-event', label: 'Quản lý lịch khởi hành' },
  { href: '/admin/locations', icon: 'bi-geo-alt', label: 'Quản lý điểm đến' },
  { href: '/admin/categories', icon: 'bi-bookmarks', label: 'Quản lý danh mục' },
  'Quản lý chung',
  { href: '/admin/customers', icon: 'bi-people', label: 'Quản lý khách hàng' },
  { href: '/admin/reviews', icon: 'bi-star', label: 'Quản lý đánh giá' },
  { href: '/admin/staff', icon: 'bi-person-badge', label: 'Quản lý nhân viên', adminOnly: true },
  { href: '/admin/reports', icon: 'bi-bar-chart', label: 'Báo cáo thống kê' },
];

const MINI_KEY = 'admin.sidebar.mini';

export default function AdminShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const user = useAdminUser();
  const [ready, setReady] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [mini, setMini] = useState(false);
  const [desktop, setDesktop] = useState(true);
  const [backTop, setBackTop] = useState(false);
  const menuRef = useRef<HTMLLIElement>(null);

  // Chưa đăng nhập / token hết hạn / không phải ADMIN-STAFF → về trang đăng nhập
  useEffect(() => {
    if (!isLoggedIn()) {
      clearSession();
      router.replace(ADMIN_LOGIN);
      return;
    }
    setReady(true);
  }, [router, user]);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1200px)');
    const sync = () => setDesktop(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    setMini(document.documentElement.classList.contains('sb-mini'));
    const onScroll = () => setBackTop(window.scrollY > 100);
    window.addEventListener('scroll', onScroll);
    return () => { mq.removeEventListener('change', sync); window.removeEventListener('scroll', onScroll); };
  }, []);

  // Màn nhỏ: chuyển trang thì đóng menu trượt
  useEffect(() => { document.body.classList.remove('toggle-sidebar'); setMenuOpen(false); }, [path]);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false); };
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [menuOpen]);

  function toggleSidebar() {
    if (desktop) {
      // Màn ≥ 1200px: thu gọn còn icon, nhớ trạng thái
      const on = !mini;
      setMini(on);
      document.body.classList.remove('toggle-sidebar');
      document.documentElement.classList.toggle('sb-mini', on);
      try { localStorage.setItem(MINI_KEY, on ? '1' : '0'); } catch { /* bỏ qua */ }
      // Nội dung rộng / hẹp lại → biểu đồ tính lại kích thước sau hiệu ứng .3s
      setTimeout(() => window.dispatchEvent(new Event('resize')), 320);
    } else {
      document.body.classList.toggle('toggle-sidebar');
    }
  }

  if (!ready || !user) return null;
  const isAdmin = user.role === 'ADMIN';
  const name = user.fullName || user.email;

  return (
    <>
      <header id="header" className="header fixed-top d-flex align-items-center">
        <div className="d-flex align-items-center justify-content-between">
          <Link href="/admin" className="logo d-flex align-items-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/admin-assets/img/logo.png" alt="" />
            <span className="d-none d-lg-block">VietTrip Admin</span>
          </Link>
          <i className="bi bi-list toggle-sidebar-btn" onClick={toggleSidebar} />
        </div>
        <nav className="header-nav ms-auto">
          <ul className="d-flex align-items-center">
            <li className="nav-item dropdown pe-3" ref={menuRef}>
              <a className={`nav-link nav-profile d-flex align-items-center pe-0 ${menuOpen ? 'show' : ''}`} href="#"
                onClick={e => { e.preventDefault(); setMenuOpen(o => !o); }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={user.avatarUrl || DEFAULT_AVATAR} alt="Profile" className="rounded-circle"
                  style={{ width: 36, height: 36, objectFit: 'cover' }}
                  onError={e => { const img = e.currentTarget; img.onerror = null; img.src = DEFAULT_AVATAR; }} />
                <span className="d-none d-md-block dropdown-toggle ps-2">{name}</span>
              </a>
              <ul className={`dropdown-menu dropdown-menu-end dropdown-menu-arrow profile ${menuOpen ? 'show' : ''}`} data-bs-popper="static">
                <li className="dropdown-header"><h6>{name}</h6><span>{isAdmin ? 'Quản trị viên' : 'Nhân viên'}</span></li>
                <li><hr className="dropdown-divider" /></li>
                <li>
                  <Link className="dropdown-item d-flex align-items-center" href="/admin/profile" onClick={() => setMenuOpen(false)}>
                    <i className="bi bi-person" /><span>Hồ sơ của tôi</span>
                  </Link>
                </li>
                <li><hr className="dropdown-divider" /></li>
                <li>
                  <a className="dropdown-item d-flex align-items-center" href="#" onClick={e => { e.preventDefault(); logout(); }}>
                    <i className="bi bi-box-arrow-right" /><span>Đăng xuất</span>
                  </a>
                </li>
              </ul>
            </li>
          </ul>
        </nav>
      </header>

      <aside id="sidebar" className="sidebar">
        <ul className="sidebar-nav" id="sidebar-nav">
          {NAV.map((n, i) => {
            if (typeof n === 'string') return <li key={i} className="nav-heading">{n}</li>;
            if (n.adminOnly && !isAdmin) return null;
            const active = path === n.href || (n.pages || []).includes(path);
            return (
              <li key={n.href} className="nav-item">
                <Link className={`nav-link ${active ? '' : 'collapsed'}`} href={n.href} title={mini && desktop ? n.label : undefined}>
                  <i className={`bi ${n.icon}`} /><span>{n.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </aside>

      {children}

      <a href="#" className={`back-to-top d-flex align-items-center justify-content-center ${backTop ? 'active' : ''}`}
        onClick={e => { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
        <i className="bi bi-arrow-up-short" />
      </a>
    </>
  );
}
