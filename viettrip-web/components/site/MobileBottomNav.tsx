'use client';
/**
 * Thanh điều hướng dưới cùng, chỉ hiện trên điện thoại (< 768px).
 * Ẩn trên máy tính bằng CSS (assets/css/bottom-nav.css).
 */
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useCurrentUser } from '@/lib/userAuth';

interface Item {
  href: string;
  label: string;
  icon: string;
  iconActive: string;
  match: (path: string) => boolean;
}

export default function MobileBottomNav() {
  const path = usePathname() || '/';
  const user = useCurrentUser();
  // usePathname không có phần #... → tự theo dõi hash để tô đúng mục "Yêu thích" ở /profile#favorites
  const [hash, setHash] = useState('');
  useEffect(() => {
    const read = () => setHash(window.location.hash);
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, [path]);
  const onFav = path.startsWith('/profile') && hash === '#favorites';

  const items: Item[] = [
    { href: '/', label: 'Trang chủ', icon: 'bi-house', iconActive: 'bi-house-fill', match: (p) => p === '/' },
    { href: '/tours', label: 'Tour', icon: 'bi-compass', iconActive: 'bi-compass-fill', match: (p) => p.startsWith('/tour') },
    { href: '/destinations', label: 'Điểm đến', icon: 'bi-geo-alt', iconActive: 'bi-geo-alt-fill', match: (p) => p.startsWith('/destinations') },
    {
      href: user ? '/profile#favorites' : '/login?redirect=' + encodeURIComponent('/profile#favorites'),
      label: 'Yêu thích', icon: 'bi-heart', iconActive: 'bi-heart-fill', match: () => onFav,
    },
    {
      href: user ? '/profile' : '/login',
      label: user ? 'Tài khoản' : 'Đăng nhập', icon: 'bi-person', iconActive: 'bi-person-fill',
      match: (p) => (p.startsWith('/profile') && !onFav) || p.startsWith('/login') || p.startsWith('/register'),
    },
  ];

  return (
    <>
      <div className="vt-bottom-nav-spacer" aria-hidden="true" />
      <nav className="vt-bottom-nav" aria-label="Điều hướng nhanh">
        {items.map((it) => {
          const active = it.match(path);
          return (
            <Link key={it.label} href={it.href} className={`vt-bn-item${active ? ' active' : ''}`}
              aria-current={active ? 'page' : undefined}
              onClick={e => {
                // Đang ở /profile mà bấm sang tab khác (#favorites ↔ #info): đổi hash để trang cá nhân tự chuyển tab
                const [p, h] = it.href.split('#');
                if (path === '/profile' && p === '/profile') {
                  e.preventDefault();
                  if (h) window.location.hash = h;
                  else { history.replaceState(null, '', '/profile'); window.dispatchEvent(new HashChangeEvent('hashchange')); window.scrollTo(0, 0); }
                }
              }}>
              <i className={`bi ${active ? it.iconActive : it.icon}`} />
              <span>{it.label}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
