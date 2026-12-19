'use client';
// Phiên đăng nhập trang quản trị (thay admin/assets/js/admin-auth.js).
// Key có tiền tố "admin_" để không đụng phiên khách hàng (cùng origin).

import { useSyncExternalStore } from 'react';
import { ApiError, request, getData, type RequestOpts, type ApiResponse } from './api';

export interface AdminUser {
  userId: number | string;
  email: string;
  fullName: string;
  role: 'ADMIN' | 'STAFF' | string;
  avatarUrl: string | null;
}

const TOKEN_KEY = 'admin_token';
const USER_KEY = 'admin_user';
const EVENT = 'viettrip:admin-auth';
export const ADMIN_LOGIN = '/admin/login';
const ALLOWED = ['ADMIN', 'STAFF'];

/** Avatar mặc định kiểu Facebook (đầu + vai xám) */
export const DEFAULT_AVATAR =
  'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
    '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">' +
    '<rect width="100" height="100" fill="#e4e6eb"/>' +
    '<circle cx="50" cy="38" r="18" fill="#bcc0c4"/>' +
    '<ellipse cx="50" cy="94" rx="33" ry="27" fill="#bcc0c4"/></svg>');

export function getToken(): string | null {
  return typeof window === 'undefined' ? null : localStorage.getItem(TOKEN_KEY);
}

let rawCache: string | null = null;
let userCache: AdminUser | null = null;
export function getUser(): AdminUser | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem(USER_KEY);
  if (raw !== rawCache) {
    rawCache = raw;
    try { userCache = raw ? JSON.parse(raw) : null; } catch { userCache = null; }
  }
  return userCache;
}

function notify() { window.dispatchEvent(new Event(EVENT)); }

/** Đọc exp trong JWT. Chỉ để điều hướng cho tiện, server mới là nơi kiểm tra thật. */
function isTokenExpired(token: string): boolean {
  try {
    const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(base64));
    return payload.exp ? payload.exp * 1000 <= Date.now() : false;
  } catch { return true; }
}

export function isLoggedIn(): boolean {
  const t = getToken(), u = getUser();
  return !!(t && u && ALLOWED.includes(u.role) && !isTokenExpired(t));
}

export function isAdmin(): boolean { return getUser()?.role === 'ADMIN'; }

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  notify();
}

/** Lưu sau khi đăng nhập thành công, hoặc khi vừa đổi email (có token mới) */
export function saveSession(d: { token: string; userId: number | string; email: string; fullName: string; role: string; avatarUrl?: string | null }) {
  localStorage.setItem(TOKEN_KEY, d.token);
  localStorage.setItem(USER_KEY, JSON.stringify({
    userId: d.userId, email: d.email, fullName: d.fullName, role: d.role, avatarUrl: d.avatarUrl || null,
  }));
  notify();
}

/** Cập nhật một phần thông tin đã lưu (đổi tên, đổi ảnh). Không đụng token. */
export function updateUser(patch: Partial<AdminUser>) {
  const u = getUser();
  if (!u) return;
  localStorage.setItem(USER_KEY, JSON.stringify({ ...u, ...patch }));
  notify();
}

export function logout() {
  clearSession();
  window.location.replace(ADMIN_LOGIN);
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener('storage', cb);
  return () => { window.removeEventListener(EVENT, cb); window.removeEventListener('storage', cb); };
}

export function useAdminUser(): AdminUser | null {
  return useSyncExternalStore(subscribe, getUser, () => null);
}

/**
 * fetch có sẵn token. 401 thì tự đăng xuất; 403 KHÔNG đăng xuất (thiếu quyền, trang tự xử lý).
 * Trả về Response thô — dùng cho tải file.
 */
export async function apiFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const headers: Record<string, string> = { ...(init.headers as Record<string, string>) };
  const t = getToken();
  if (t) headers.Authorization = 'Bearer ' + t;
  if (init.body && !(init.body instanceof FormData) && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    logout();
    throw new Error('Phiên đăng nhập đã hết hạn');
  }
  return res;
}

/** Gọi API admin → ApiResponse; 401 tự đăng xuất */
export async function adminRequest<T = unknown>(url: string, opts: RequestOpts = {}): Promise<ApiResponse<T>> {
  try {
    return await request<T>(url, { ...opts, token: getToken() });
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) {
      logout();
      throw new Error('Phiên đăng nhập đã hết hạn');
    }
    throw e;
  }
}

/** Như adminRequest nhưng trả thẳng data */
export async function adminGet<T = unknown>(url: string, opts: RequestOpts = {}): Promise<T> {
  return (await adminRequest<T>(url, opts)).data;
}

export { getData };
