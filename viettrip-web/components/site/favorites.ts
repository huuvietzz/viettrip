'use client';
/**
 * YÊU THÍCH — nối BE /api/favorites (bắt buộc đăng nhập)
 *   GET    /api/favorites/ids        → id các tour đã thích
 *   PUT    /api/favorites/{tourId}   → thêm
 *   DELETE /api/favorites/{tourId}   → bỏ
 * Store dùng chung cho mọi thẻ tour trên trang (cùng 1 tour hiện nhiều chỗ → đổi hết).
 */
import { useSyncExternalStore } from 'react';
import { getCurrentUser, getToken } from '@/lib/userAuth';

const FAV_API = '/api/favorites';
let favorites = new Set<number>();
const pending = new Set<number>();
const listeners = new Set<() => void>();
let loadedFor: string | null = null;
let loginModal = false;

function emit() { favorites = new Set(favorites); listeners.forEach(l => l()); }
function subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; }

export function useFavorites(): Set<number> {
  return useSyncExternalStore(subscribe, () => favorites, () => favorites);
}

export function useLoginModal(): [boolean, (v: boolean) => void] {
  const open = useSyncExternalStore(subscribe, () => loginModal, () => false);
  return [open, (v: boolean) => { loginModal = v; listeners.forEach(l => l()); }];
}

export function showLoginRequired() { loginModal = true; listeners.forEach(l => l()); }

/** Trang tự biết chắc các tour này đã thích (vd danh sách yêu thích) → tô đỏ ngay */
export function markFavorites(ids: Array<number | string>) {
  ids.forEach(id => favorites.add(Number(id)));
  emit();
}

/** Lúc mở trang: lấy id đã thích (1 lần cho mỗi token) */
export async function loadFavoriteIds() {
  const token = getToken();
  if (!token || !getCurrentUser()) { if (loadedFor) { loadedFor = null; favorites.clear(); emit(); } return; }
  if (loadedFor === token) return;
  loadedFor = token;
  try {
    const res = await fetch(FAV_API + '/ids', { headers: { Authorization: 'Bearer ' + token } });
    if (!res.ok) return;   // 401 hết hạn / 403 tài khoản nhân viên → coi như chưa thích gì
    const json = await res.json();
    if (json && json.success) markFavorites(json.data || []);
  } catch (e) {
    console.error(e);
  }
}

export class FavError extends Error {
  status: number;
  constructor(m: string, status: number) { super(m); this.status = status; }
}

/**
 * Bấm tim: đổi giao diện NGAY, API lỗi thì trả tim về như cũ.
 * Thành công phát sự kiện "favorite:change" { tourId, on } (profile nghe để gỡ thẻ).
 * Trả về trạng thái mới; null = đang chờ request trước.
 */
export async function toggleFavorite(id: number): Promise<boolean | null> {
  if (pending.has(id)) return null;
  const on = !favorites.has(id);
  if (on) favorites.add(id); else favorites.delete(id);
  emit();
  pending.add(id);
  try {
    const res = await fetch(`${FAV_API}/${id}`, { method: on ? 'PUT' : 'DELETE', headers: { Authorization: 'Bearer ' + getToken() } });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json || !json.success) throw new FavError((json && json.message) || 'Không lưu được, vui lòng thử lại', res.status);
    document.dispatchEvent(new CustomEvent('favorite:change', { detail: { tourId: id, on } }));
    return on;
  } catch (err) {
    if (on) favorites.delete(id); else favorites.add(id);
    emit();
    throw err;
  } finally {
    pending.delete(id);
  }
}
