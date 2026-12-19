// Tiện ích định dạng dùng chung (thay cho các hàm lặp lại trong từng file HTML cũ)

const moneyFmt = new Intl.NumberFormat('vi-VN');

/** 1500000 → "1.500.000 ₫"; null → "" */
export function fmtMoney(v: number | string | null | undefined, empty = ''): string {
  if (v == null || v === '') return empty;
  return moneyFmt.format(Number(v)) + ' ₫';
}

export function fmtNumber(v: number | string | null | undefined): string {
  return moneyFmt.format(Number(v) || 0);
}

/** Date → "2026-11-08" theo giờ máy (toISOString lệch múi giờ UTC) */
export function toIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** "2026-11-08" → Date (giờ máy) */
export function parseIso(s: string): Date {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** "2026-11-26" → "26/11" */
export function shortDate(s: string): string {
  const [, m, d] = s.split('-');
  return `${d}/${m.slice(0, 2)}`;
}

/** "2026-11-26" | "2026-11-26T10:00:00" → "26/11/2026" */
export function fmtDate(s: string | null | undefined, empty = '—'): string {
  if (!s) return empty;
  const [y, m, d] = String(s).slice(0, 10).split('-');
  return d && m && y ? `${d}/${m}/${y}` : String(s);
}

/** "2026-11-26T10:05:00" → "26/11/2026 10:05" */
export function fmtDateTime(s: string | null | undefined, empty = '—'): string {
  if (!s) return empty;
  const str = String(s);
  const time = str.length > 10 ? str.slice(11, 16) : '';
  return (fmtDate(str) + (time ? ' ' + time : '')).trim();
}

/** "4N3Đ" → "4 ngày 3 đêm"; "1N0Đ" → "Trong ngày" (không đúng dạng thì giữ nguyên) */
export function durationText(d?: string | null): string {
  const m = /^\s*(\d+)\s*N\s*(\d+)\s*Đ/i.exec(d || '');
  if (!m) return d || '';
  return m[1] === '1' && m[2] === '0' ? 'Trong ngày' : `${m[1]} ngày ${m[2]} đêm`;
}

/** Chữ ngắn trên thẻ: giữ "4N3Đ", riêng tour trong ngày ghi "Trong ngày" */
export function durationShort(d?: string | null): string {
  const full = durationText(d);
  return full === 'Trong ngày' ? full : d || '';
}

/** "Hạ Long" → "ha long": tìm không dấu */
export function removeAccents(text: string | null | undefined): string {
  return String(text || '').replace(/đ/g, 'd').replace(/Đ/g, 'D').normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase();
}

export const TOUR_CLASS_LABELS: Record<string, string> = {
  BUDGET: 'Tiết kiệm', STANDARD: 'Tiêu chuẩn', GOOD_PRICE: 'Giá tốt', PREMIUM: 'Cao cấp',
};

/** Ghép class có điều kiện: cx('a', ok && 'b') */
export function cx(...xs: Array<string | false | null | undefined | 0>): string {
  return xs.filter(Boolean).join(' ');
}

/** Lỗi mạng của fetch → câu tiếng Việt */
export function errMsg(e: unknown, fallback = 'Có lỗi xảy ra, vui lòng thử lại'): string {
  const m = e instanceof Error ? e.message : String(e || '');
  if (!m) return fallback;
  if (m === 'Failed to fetch' || /NetworkError|Load failed/i.test(m)) return 'Không kết nối được tới máy chủ';
  return m;
}
