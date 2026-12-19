'use client';
// Phiên đăng nhập phía khách (thay auth-ui.js). Giữ nguyên key localStorage của bản cũ.

import { useSyncExternalStore } from 'react';

export interface SiteUser {
  token: string;
  userId: string | null;
  email: string;
  fullName: string;
  role: string;
  avatarUrl: string;
}

const KEYS = ['token', 'userId', 'email', 'fullName', 'role', 'avatarUrl'] as const;
const EVENT = 'viettrip:auth';

let cacheKey = '';
let cacheUser: SiteUser | null = null;

export function getCurrentUser(): SiteUser | null {
  if (typeof window === 'undefined') return null;
  const token = localStorage.getItem('token');
  if (!token) { cacheKey = ''; cacheUser = null; return null; }
  const key = KEYS.map(k => localStorage.getItem(k) || '').join('|');
  if (key !== cacheKey) {
    cacheKey = key;
    cacheUser = {
      token,
      userId: localStorage.getItem('userId'),
      email: localStorage.getItem('email') || '',
      fullName: localStorage.getItem('fullName') || '',
      role: localStorage.getItem('role') || 'CUSTOMER',
      avatarUrl: localStorage.getItem('avatarUrl') || '',
    };
  }
  return cacheUser;
}

export function getToken(): string | null {
  return typeof window === 'undefined' ? null : localStorage.getItem('token');
}

function notify() { window.dispatchEvent(new Event(EVENT)); }

/** Lưu AuthResponse sau khi đăng nhập */
export function saveLogin(d: { token: string; userId: number | string; fullName: string; email: string; role: string; avatarUrl?: string | null }) {
  localStorage.setItem('token', d.token);
  localStorage.setItem('userId', String(d.userId));
  localStorage.setItem('fullName', d.fullName || '');
  localStorage.setItem('email', d.email || '');
  localStorage.setItem('role', d.role || 'CUSTOMER');
  // Chưa có ảnh thì XOÁ key, không để sót ảnh của tài khoản đăng nhập trước
  if (d.avatarUrl) localStorage.setItem('avatarUrl', d.avatarUrl);
  else localStorage.removeItem('avatarUrl');
  notify();
}

/** Cập nhật một phần (đổi tên, đổi ảnh...) */
export function updateUser(patch: Partial<Pick<SiteUser, 'fullName' | 'email' | 'avatarUrl'>>) {
  for (const [k, v] of Object.entries(patch)) {
    if (v) localStorage.setItem(k, v); else localStorage.removeItem(k);
  }
  notify();
}

export function clearSession() {
  KEYS.forEach(k => localStorage.removeItem(k));
  notify();
}

/** Xoá phiên rồi về trang chủ */
export function logout() {
  clearSession();
  window.location.href = '/';
}

export function authHeaders(): Record<string, string> {
  const t = getToken();
  return t ? { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t } : { 'Content-Type': 'application/json' };
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener('storage', cb);   // đăng nhập / đăng xuất ở tab khác
  return () => { window.removeEventListener(EVENT, cb); window.removeEventListener('storage', cb); };
}

/** Hook: người dùng hiện tại (null khi chưa đăng nhập; luôn null lúc render phía server) */
export function useCurrentUser(): SiteUser | null {
  return useSyncExternalStore(subscribe, getCurrentUser, () => null);
}

/** Hook: đã chạy phía trình duyệt chưa (tránh lệch hydrate khi đọc localStorage) */
export function useHydrated(): boolean {
  return useSyncExternalStore(() => () => {}, () => true, () => false);
}

/**
 * Trang đăng nhập nhận ?redirect=... Chỉ nhận đường dẫn nội bộ "/xxx?a=1" hoặc "xxx.html?a=1" (bản cũ)
 * → chặn open redirect (?redirect=https://trang-gia-mao.com)
 */
export function safeRedirect(back: string | null): string {
  if (!back) return '/';
  if (/^\/(?!\/)[\w\-/]*(\?[\w=&%.\-]*)?$/.test(back) && !back.startsWith('/login')) return back;
  const m = /^([\w-]+)\.html(\?[\w=&%.\-]*)?$/.exec(back);
  if (m && m[1] !== 'pages-login') return (m[1] === 'index' ? '/' : '/' + m[1]) + (m[2] || '');
  return '/';
}

/** URL trang đăng nhập kèm trang quay lại */
export function loginUrl(back?: string): string {
  const cur = back ?? (typeof window !== 'undefined' ? window.location.pathname + window.location.search : '/');
  return '/login?redirect=' + encodeURIComponent(cur);
}
