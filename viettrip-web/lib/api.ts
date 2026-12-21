// Gọi API Spring Boot. Mọi response bọc trong ApiResponse<T> { success, message, data }.
// Đường dẫn vẫn là /api/... như bản HTML cũ — next.config.ts chuyển tiếp sang BE.

export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
  errors?: Record<string, string> | unknown;
}

/** Trang Spring Data (Page<T>) */
export interface PageData<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
  first?: boolean;
  last?: boolean;
}

export class ApiError extends Error {
  status: number;
  body: ApiResponse<unknown> | null;
  constructor(message: string, status: number, body: ApiResponse<unknown> | null) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

export type Query = Record<string, string | number | boolean | null | undefined | Array<string | number>>;

/** Ghép query string, bỏ giá trị rỗng; mảng → lặp key (ids=1&ids=2) */
export function qs(params: Query): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v == null || v === '') continue;
    if (Array.isArray(v)) v.forEach(x => sp.append(k, String(x)));
    else sp.append(k, String(v));
  }
  const s = sp.toString();
  return s ? '?' + s : '';
}

export interface RequestOpts extends Omit<RequestInit, 'body'> {
  body?: unknown;          // object → JSON; FormData → gửi nguyên
  token?: string | null;   // Bearer
}

/** fetch → ApiResponse; ném ApiError khi HTTP lỗi hoặc success=false */
export async function request<T = unknown>(url: string, opts: RequestOpts = {}): Promise<ApiResponse<T>> {
  const { body, token, headers, ...rest } = opts;
  const h: Record<string, string> = { ...(headers as Record<string, string>) };
  let payload: BodyInit | undefined;
  if (body instanceof FormData) payload = body;
  else if (body !== undefined) { payload = JSON.stringify(body); h['Content-Type'] = 'application/json'; }
  if (token) h.Authorization = 'Bearer ' + token;

  const res = await fetch(url, { ...rest, headers: h, body: payload });
  const json = (await res.json().catch(() => null)) as ApiResponse<T> | null;
  if (!res.ok || !json || json.success === false) {
    throw new ApiError((json && json.message) || defaultMessage(res.status), res.status, json as ApiResponse<unknown>);
  }
  return json;
}

/** Như request nhưng trả thẳng data */
export async function getData<T = unknown>(url: string, opts: RequestOpts = {}): Promise<T> {
  return (await request<T>(url, opts)).data;
}

function defaultMessage(status: number): string {
  if (status === 401) return 'Phiên đăng nhập đã hết hạn';
  if (status === 403) return 'Bạn không có quyền thực hiện thao tác này';
  if (status === 404) return 'Không tìm thấy dữ liệu';
  if (status === 429) return 'Bạn thao tác hơi nhanh, vui lòng thử lại sau ít giây';
  if (status >= 500) return 'Máy chủ đang gặp sự cố, vui lòng thử lại sau';
  return 'Có lỗi xảy ra, vui lòng thử lại';
}

/** Tải file (Excel / PDF) từ API có token */
export async function downloadFile(url: string, token: string | null, fallbackName: string): Promise<void> {
  const res = await fetch(url, { headers: token ? { Authorization: 'Bearer ' + token } : {} });
  if (!res.ok) {
    const json = await res.json().catch(() => null);
    throw new ApiError(json?.message || defaultMessage(res.status), res.status, json);
  }
  const blob = await res.blob();
  const cd = res.headers.get('Content-Disposition') || '';
  const name = fileNameFrom(cd) || fallbackName;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/**
 * Lấy tên file từ Content-Disposition. Spring gửi cả 2 dạng:
 *   filename="=?UTF-8?Q?Phieu=5Fdat...?="; filename*=UTF-8''Phieu_dat_tour_160.pdf
 * Ưu tiên filename* (RFC 5987); bỏ qua filename dạng "=?UTF-8?Q?...?=" (RFC 2047, trình duyệt không tự giải)
 */
function fileNameFrom(cd: string): string | null {
  const star = /filename\*\s*=\s*(?:UTF-8|utf-8)''([^;]+)/i.exec(cd);
  if (star) {
    try { return decodeURIComponent(star[1].trim().replace(/^"|"$/g, '')); } catch { /* bỏ qua */ }
  }
  const plain = /filename\s*=\s*"?([^";]+)"?/i.exec(cd);
  if (plain && !plain[1].startsWith('=?')) return plain[1].trim();
  return null;
}
