// Kiểu dữ liệu + hằng dùng chung của trang đặt tour
import { parseIso, toIso } from '@/lib/format';

export interface Tour {
  tourId: number; tourName: string; thumbnailUrl?: string; departureLocation?: string; locationName?: string; duration?: string;
}
export interface Schedule {
  scheduleId: number; scheduleCode: string; departureDate: string; returnDate?: string; transport?: string; status?: string;
  availableSlots: number; adultPrice: number; childPrice: number; toddlerPrice: number; singleRoomSupplement?: number;
}
export type PaxKey = 'ADULT' | 'CHILD' | 'TODDLER';
export interface Pax { fullName?: string; gender?: 'MALE' | 'FEMALE'; dateOfBirth?: string; phoneNumber?: string | null; singleRoom?: boolean; autoSingle?: boolean }

/** Loại hành khách — độ tuổi tính tại NGÀY KHỞI HÀNH (khớp checkAge ở BE) */
export const TYPES: { key: PaxKey; label: string; age: string; minAge: number; maxAge: number; price: (s: Schedule) => number; icon: string; minCount: number }[] = [
  { key: 'ADULT', label: 'Người lớn', age: 'Từ 12 tuổi trở lên', minAge: 12, maxAge: 120, price: s => s.adultPrice, icon: 'bi-people', minCount: 1 },
  { key: 'CHILD', label: 'Trẻ em', age: 'Từ 5 - 11 tuổi', minAge: 5, maxAge: 11, price: s => s.childPrice, icon: 'bi-person', minCount: 0 },
  { key: 'TODDLER', label: 'Trẻ nhỏ', age: 'Từ 2 - 4 tuổi', minAge: 2, maxAge: 4, price: s => s.toddlerPrice, icon: 'bi-emoji-smile', minCount: 0 },
];
export const typeOf = (k: PaxKey) => TYPES.find(t => t.key === k)!;

export const PHONE_RE = /^(0|\+84)\d{9}$/;
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
/** BE chỉ nhận 0xxxxxxxxx → đổi +84xxxxxxxxx về dạng 0 trước khi gửi */
export const normPhone = (v?: string | null) => { const s = (v || '').replace(/\s/g, ''); return s.startsWith('+84') ? '0' + s.slice(3) : s; };

const WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
export const vnDate = (iso: string) => parseIso(iso).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
export const longDate = (iso: string) => `${WEEKDAYS[parseIso(iso).getDay()]}, ${vnDate(iso)}`;

/** Tuổi tròn tính tại ngày khởi hành */
export function ageAt(dobIso: string, atIso: string) {
  const d = parseIso(dobIso), a = parseIso(atIso);
  let age = a.getFullYear() - d.getFullYear();
  if (a.getMonth() < d.getMonth() || (a.getMonth() === d.getMonth() && a.getDate() < d.getDate())) age--;
  return age;
}

/** Khoảng ngày sinh hợp lệ của 1 nhóm, tính tại ngày khởi hành: { min, max } yyyy-mm-dd */
export function dobRange(t: { minAge: number; maxAge: number }, departureDate: string) {
  const dep = parseIso(departureDate);
  const latest = new Date(dep.getFullYear() - t.minAge, dep.getMonth(), dep.getDate());
  const earliest = new Date(dep.getFullYear() - t.maxAge - 1, dep.getMonth(), dep.getDate() + 1);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return { min: toIso(earliest), max: toIso(latest < today ? latest : today) };
}

export const isFilled = (p: Pax) => !!(p.fullName && p.gender && p.dateOfBirth);
