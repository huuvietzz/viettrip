'use client';
// Nút "Đăng nhập" trên header; đã đăng nhập → avatar + tên, bấm xổ menu Hồ sơ / Đăng xuất (thay auth-ui.js)

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { logout, useCurrentUser } from '@/lib/userAuth';
import UserAvatar from './UserAvatar';

function shortenName(fullName: string, max: number) {
  if (!fullName) return 'Tài khoản';
  return fullName.length <= max ? fullName : fullName.substring(0, max).trim() + '…';
}

export default function LoginButton() {
  const user = useCurrentUser();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('click', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('click', close); document.removeEventListener('keydown', esc); };
  }, [open]);

  if (!user) return <Link className="btn-getstarted" href="/login">Đăng nhập</Link>;

  return (
    <div className="dropdown user-menu" ref={ref}>
      <a href="#" role="button" className={`btn-getstarted btn-user dropdown-toggle ${open ? 'show' : ''}`}
        aria-expanded={open} title={`${user.fullName} (${user.email})`}
        onClick={e => { e.preventDefault(); setOpen(o => !o); }}>
        <span className="user-avatar"><UserAvatar url={user.avatarUrl} /></span>
        <span className="user-name">{shortenName(user.fullName, 10)}</span>
      </a>
      <ul className={`dropdown-menu dropdown-menu-end user-dropdown ${open ? 'show' : ''}`}
        data-bs-popper="static">
        <li className="user-dropdown-head">
          <div className="ud-name">{user.fullName || 'Tài khoản'}</div>
          <div className="ud-email">{user.email}</div>
        </li>
        <li><hr className="dropdown-divider" /></li>
        <li><Link className="dropdown-item" href="/profile" onClick={() => setOpen(false)}><i className="bi bi-person" /><span>Hồ sơ</span></Link></li>
        <li><hr className="dropdown-divider" /></li>
        <li><button type="button" className="dropdown-item" onClick={logout}><i className="bi bi-box-arrow-right" /><span>Đăng xuất</span></button></li>
      </ul>
    </div>
  );
}
