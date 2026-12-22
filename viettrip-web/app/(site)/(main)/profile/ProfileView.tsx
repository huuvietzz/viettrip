'use client';
/**
 * Trang cá nhân (chuyển từ user/profile.html)
 *   GET/PUT /api/users/account-info, POST/DELETE /api/users/account-info/avatar, PUT /api/users/account-info/password
 *   GET /api/user/promotions/my, GET /api/favorites?page&size
 * Tab theo hash: #info #password #bookings #favorites #promo
 */

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import '@/styles/pages/user-profile.css';
import BodyClass from '@/components/common/BodyClass';
import Modal from '@/components/common/Modal';
import PasswordInput from '@/components/common/PasswordInput';
import TourCard, { type TourCardData } from '@/components/site/TourCard';
import { markFavorites } from '@/components/site/favorites';
import { DefaultAvatarSvg } from '@/components/site/UserAvatar';
import copyText from '@/components/site/copyText';
import { cx, errMsg, fmtDate } from '@/lib/format';
import { authHeaders, getToken, logout, updateUser } from '@/lib/userAuth';
import BookingsTab from './BookingsTab';

const PHONE_REGEX = /^0[0-9]{9}$/;
const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const AVATAR_MAX_BYTES = 2 * 1024 * 1024;   // khớp spring.servlet.multipart.max-file-size

type Tab = 'info' | 'password' | 'bookings' | 'favorites' | 'promo';
const TABS: { key: Tab; icon: string; label: string }[] = [
  { key: 'info', icon: 'bi-person', label: 'Thông tin cá nhân' },
  { key: 'password', icon: 'bi-shield-lock', label: 'Đổi mật khẩu' },
  { key: 'bookings', icon: 'bi-journal-text', label: 'Đơn đặt tour' },
  { key: 'favorites', icon: 'bi-heart', label: 'Tour yêu thích' },
  { key: 'promo', icon: 'bi-ticket-perforated', label: 'Mã khuyến mãi' },
];

interface Profile { fullName?: string; phoneNumber?: string; email?: string; address?: string; dateOfBirth?: string; gender?: string; avatarUrl?: string | null }

async function readJson(res: Response) { try { return await res.json(); } catch { return null; } }
function errorMessage(json: { errors?: string[]; message?: string } | null, fallback: string) {
  if (json && json.errors && json.errors.length) return json.errors.join(' • ');
  return (json && json.message) || fallback;
}
/** Chỉ Authorization: FormData cần trình duyệt tự đặt Content-Type multipart */
const tokenHeader = () => ({ Authorization: 'Bearer ' + getToken() });

/* ================= Mã khuyến mãi ================= */
interface Promo {
  promotionName: string; promotionCode: string; description?: string; discountType: string; discountValue: number;
  minOrderAmount?: number; endDate?: string; usedUp?: boolean; userUsedCount?: number; maxUsesPerUser?: number;
}
const moneyFmt = new Intl.NumberFormat('vi-VN');
function shortMoney(v: number) {
  v = Number(v) || 0;
  if (v >= 1e6) return (v / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + 'TR';
  if (v >= 1e3) return (v / 1e3).toLocaleString('vi-VN', { maximumFractionDigits: 0 }) + 'K';
  return moneyFmt.format(v);
}
const kMoney = (v?: number) => { const n = Number(v) || 0; return n >= 1000 ? moneyFmt.format(Math.round(n / 1000)) + 'k' : moneyFmt.format(n) + ' ₫'; };

function Voucher({ p }: { p: Promo }) {
  const [copied, setCopied] = useState(false);
  const percent = p.discountType === 'PERCENT';
  const soon = !p.usedUp && p.endDate && new Date(p.endDate).getTime() - Date.now() <= 3 * 24 * 3600 * 1000;
  const used = Number(p.userUsedCount) || 0;
  return (
    <div className={cx('voucher', p.usedUp && 'is-used')} title={p.usedUp ? 'Bạn đã dùng hết lượt của mã này' : undefined}>
      <div className="voucher-left">
        <div className="voucher-value">{percent ? `${Number(p.discountValue)}%` : shortMoney(p.discountValue)}</div>
        <div className="voucher-unit">GIẢM GIÁ</div>
      </div>
      <div className="voucher-body">
        {used > 0 && (p.usedUp
          ? <span className="voucher-used"><i className="bi bi-check2-circle" />Đã dùng{(p.maxUsesPerUser || 0) > 1 ? ` hết ${p.maxUsesPerUser} lượt` : ''}</span>
          : <span className="voucher-used partial"><i className="bi bi-info-circle" />Đã dùng {used}{p.maxUsesPerUser ? '/' + p.maxUsesPerUser : ''} lượt</span>)}
        <div className="voucher-name">{p.promotionName}</div>
        <div className="voucher-code-row">
          Mã: <span className="voucher-code">{p.promotionCode}</span>
          <button type="button" className={cx('voucher-copy', copied && 'copied')} title={copied ? 'Đã sao chép' : 'Sao chép mã'} aria-label={`Sao chép mã ${p.promotionCode}`}
            onClick={async () => { await copyText(p.promotionCode); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
            <i className={copied ? 'bi bi-check2' : 'bi bi-copy'} />
          </button>
        </div>
        {p.description && <div className="voucher-desc">{p.description}</div>}
        <div className="voucher-meta" title="Đơn tối thiểu"><i className="bi bi-basket2" /> <b>{Number(p.minOrderAmount) > 0 ? '≥ ' + kMoney(p.minOrderAmount) : 'Mọi đơn hàng'}</b></div>
        <div className={cx('voucher-meta', soon && 'soon')} title="Ngày hết hạn"><i className="bi bi-clock" /> <b>{fmtDate(p.endDate)}</b></div>
      </div>
    </div>
  );
}

function PromoTab({ active }: { active: boolean }) {
  const [list, setList] = useState<Promo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch('/api/user/promotions/my', { headers: authHeaders() });
      if (res.status === 401) { logout(); return; }
      const json = await readJson(res);
      if (!res.ok || !json || !json.success) throw new Error(errorMessage(json, 'Không tải được mã khuyến mãi.'));
      setList(json.data || []);
    } catch (e) { setError(errMsg(e)); }
  }, []);
  useEffect(() => { if (active && !list) load(); }, [active, list, load]);
  return (
    <div className="profile-card">
      <h5 className="profile-card-title mb-4">Mã khuyến mãi</h5>
      {error ? (
        <div className="promo-empty text-danger">{error}<div className="mt-2"><button type="button" className="btn btn-sm btn-light" onClick={load}>Thử lại</button></div></div>
      ) : !list ? <div className="text-center py-4"><div className="spinner-border text-primary" /></div>
        : list.length ? <div className="promo-list">{list.map(p => <Voucher key={p.promotionCode} p={p} />)}</div>
        : <div className="promo-empty"><i className="bi bi-ticket-perforated" />Hiện chưa có mã khuyến mãi nào.</div>}
    </div>
  );
}

/* ================= Tour yêu thích ================= */
const FAV_PAGE_SIZE = 9;

function FavoritesTab({ active }: { active: boolean }) {
  const [tours, setTours] = useState<TourCardData[]>([]);
  const [total, setTotal] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [moreErr, setMoreErr] = useState(false);
  const [removing, setRemoving] = useState<number[]>([]);
  const toursRef = useRef<TourCardData[]>([]);
  toursRef.current = tours;

  async function fetchPage(page: number) {
    const res = await fetch(`/api/favorites?page=${page}&size=${FAV_PAGE_SIZE}`, { headers: tokenHeader() });
    if (res.status === 401) { logout(); throw new Error('Phiên đăng nhập đã hết hạn'); }
    const json = await readJson(res);
    if (!res.ok || !json || !json.success) throw new Error(errorMessage(json, 'Không tải được tour yêu thích.'));
    const d = json.data;
    return { content: (d.content || []) as TourCardData[], total: d.page ? d.page.totalElements : d.totalElements };
  }

  /**
   * Tải tiếp từ vị trí đang hiện (khách bỏ thích vài tour thì các tour sau dồn lên)
   * → lấy trang chứa vị trí đó (+ trang kế nếu lệch giữa trang), rồi bỏ trùng.
   */
  const load = useCallback(async (reset: boolean) => {
    setLoading(true);
    setMoreErr(false);
    if (reset) { setTours([]); setError(null); setLoaded(false); }
    try {
      const current = reset ? [] : toursRef.current;
      const start = current.length;
      const first = Math.floor(start / FAV_PAGE_SIZE);
      const pages = [await fetchPage(first)];
      if (start % FAV_PAGE_SIZE !== 0) pages.push(await fetchPage(first + 1));
      const shown = new Set(current.map(t => t.tourId));
      const fresh = pages.flatMap(p => p.content).filter(t => !shown.has(t.tourId)).slice(0, FAV_PAGE_SIZE);
      setTotal(pages[pages.length - 1].total);
      setTours([...current, ...fresh]);
      setLoaded(true);
      markFavorites(fresh.map(t => t.tourId));   // toàn tour đã thích → tim đỏ ngay
    } catch (e) {
      if (reset) setError(errMsg(e)); else setMoreErr(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { if (active) load(true); }, [active, load]);

  // Bỏ thích ngay trên thẻ → gỡ thẻ khỏi danh sách
  useEffect(() => {
    const onChange = (e: Event) => {
      const { tourId, on } = (e as CustomEvent<{ tourId: number; on: boolean }>).detail;
      if (on || !toursRef.current.some(t => t.tourId === tourId)) return;
      setRemoving(r => [...r, tourId]);
      setTimeout(() => {
        setRemoving(r => r.filter(x => x !== tourId));
        const next = toursRef.current.filter(t => t.tourId !== tourId);
        setTours(next);
        setTotal(t => {
          const nt = Math.max(t - 1, 0);
          if (!next.length && nt > 0) load(true);
          return nt;
        });
      }, 250);
    };
    document.addEventListener('favorite:change', onChange);
    return () => document.removeEventListener('favorite:change', onChange);
  }, [load]);

  return (
    <div className="profile-card">
      <div className="fav-head">
        <h5 className="profile-card-title mb-0">Tour yêu thích</h5>
        <span className="fav-count">{total ? `${total} tour` : ''}</span>
      </div>
      <div className="row g-4 fav-grid">
        {error ? (
          <div className="col-12"><div className="fav-empty text-danger">{error}<div><button type="button" className="btn btn-sm btn-light" onClick={() => load(true)}>Thử lại</button></div></div></div>
        ) : !loaded ? (
          <div className="col-12 text-center py-4"><div className="spinner-border text-primary" /></div>
        ) : !tours.length ? (
          <div className="col-12"><div className="fav-empty">
            <i className="bi bi-heart" />
            Bạn chưa có tour yêu thích nào.<br />Bấm vào biểu tượng trái tim trên thẻ tour để lưu lại.
            <div><Link href="/tours" className="btn btn-accent">Khám phá tour</Link></div>
          </div></div>
        ) : tours.map(t => (
          <div key={t.tourId} className={cx('col-xl-4 col-md-6', removing.includes(t.tourId) && 'is-removing')}><TourCard t={t} /></div>
        ))}
      </div>
      {loaded && tours.length < total && (
        <div className="text-center mt-4">
          <button type="button" className="fav-more" disabled={loading} onClick={() => load(false)}>
            {loading ? 'Đang tải...' : moreErr ? 'Tải lỗi, bấm để thử lại' : 'Xem thêm'}
          </button>
        </div>
      )}
    </div>
  );
}

/* ================= Trang ================= */
export default function ProfileView() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('info');
  // Điện thoại: /profile (không có #...) là trang MENU tài khoản; có #tab là trang con. Máy tính bỏ qua cờ này.
  const [atMenu, setAtMenu] = useState(true);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [original, setOriginal] = useState<Profile | null>(null);
  const [form, setForm] = useState({ fullName: '', phoneNumber: '', address: '', dateOfBirth: '', gender: '' });
  const [fieldErr, setFieldErr] = useState<{ fullName?: string; phoneNumber?: string }>({});
  const [infoAlert, setInfoAlert] = useState<{ type: string; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [pwErr, setPwErr] = useState<{ current?: string; next?: string; confirm?: string }>({});
  const [pwAlert, setPwAlert] = useState<{ type: string; text: string } | null>(null);
  const [pwBusy, setPwBusy] = useState(false);

  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarMsg, setAvatarMsg] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [avatarBroken, setAvatarBroken] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [logoutOpen, setLogoutOpen] = useState(false);

  // Bắt buộc đăng nhập
  useEffect(() => { if (!getToken()) router.replace('/login?redirect=' + encodeURIComponent('/profile' + location.hash)); }, [router]);

  // Tab theo hash (#bookings...) — hỗ trợ link từ chatbot / email / header
  useEffect(() => {
    const fromHash = () => {
      const h = location.hash.slice(1) as Tab;
      if (TABS.some(t => t.key === h)) { setTab(h); setAtMenu(false); }
      else { setTab('info'); setAtMenu(true); }
    };
    fromHash();
    window.addEventListener('hashchange', fromHash);
    return () => window.removeEventListener('hashchange', fromHash);
  }, []);
  function selectTab(t: Tab) {
    const fromMenu = atMenu;
    setTab(t);
    setAtMenu(false);
    window.scrollTo(0, 0);
    if (location.hash !== '#' + t) {
      // Từ menu (điện thoại) mở trang con → thêm vào lịch sử để nút Back của máy quay về menu
      if (fromMenu && window.matchMedia('(max-width: 991.98px)').matches) history.pushState(null, '', '#' + t);
      else history.replaceState(null, '', '#' + t);
      window.dispatchEvent(new HashChangeEvent('hashchange'));   // báo cho thanh điều hướng dưới (mobile)
    }
  }
  /** Nút "‹ Tài khoản" trên điện thoại: về trang menu */
  function backToMenu() {
    history.replaceState(null, '', '/profile');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    window.scrollTo(0, 0);
  }

  const fill = useCallback((u: Profile) => {
    setOriginal(u);
    setForm({ fullName: u.fullName || '', phoneNumber: u.phoneNumber || '', address: u.address || '', dateOfBirth: u.dateOfBirth || '', gender: u.gender || '' });
    setAvatarBroken(false);
    updateUser({ fullName: u.fullName || '', email: u.email || '', avatarUrl: u.avatarUrl || '' });   // đồng bộ header
  }, []);

  useEffect(() => {
    if (!getToken()) return;
    (async () => {
      try {
        const res = await fetch('/api/users/account-info', { headers: authHeaders() });
        if (res.status === 401 || res.status === 403) { logout(); return; }
        const json = await readJson(res);
        if (json && json.success) fill(json.data);
        else setLoadErr(errorMessage(json, 'Không tải được thông tin tài khoản.'));
      } catch {
        setLoadErr('Không kết nối được tới máy chủ.');
      }
    })();
  }, [fill]);

  /* ----- Ảnh đại diện ----- */
  async function uploadAvatar(file: File) {
    if (!AVATAR_TYPES.includes(file.type)) return setAvatarMsg('Chỉ chấp nhận ảnh JPG, PNG hoặc WEBP');
    if (file.size > AVATAR_MAX_BYTES) return setAvatarMsg('Ảnh không được vượt quá 2MB');
    const url = URL.createObjectURL(file);
    setPreview(url);
    setAvatarBusy(true);
    const fd = new FormData();
    fd.append('file', file);   // tên "file" khớp @RequestParam("file")
    try {
      const res = await fetch('/api/users/account-info/avatar', { method: 'POST', headers: tokenHeader(), body: fd });
      if (res.status === 401) { logout(); return; }
      const json = await readJson(res);
      if (res.ok && json && json.success) fill({ ...original, avatarUrl: json.data.avatarUrl });
      else setAvatarMsg(errorMessage(json, res.status === 413 ? 'Ảnh không được vượt quá 2MB' : 'Không tải được ảnh lên'));
    } catch {
      setAvatarMsg('Không kết nối được tới máy chủ.');
    } finally {
      URL.revokeObjectURL(url);
      setPreview(null);
      setAvatarBusy(false);
    }
  }

  async function removeAvatar() {
    setAvatarMsg(null);
    setAvatarBusy(true);
    try {
      const res = await fetch('/api/users/account-info/avatar', { method: 'DELETE', headers: tokenHeader() });
      if (res.status === 401) { logout(); return; }
      const json = await readJson(res);
      if (res.ok && json && json.success) fill({ ...original, avatarUrl: null });
      else setAvatarMsg(errorMessage(json, 'Không xoá được ảnh'));
    } catch {
      setAvatarMsg('Không kết nối được tới máy chủ.');
    } finally {
      setAvatarBusy(false);
    }
  }

  const openPicker = () => { setAvatarMsg(null); fileRef.current?.click(); };

  /* ----- Thông tin cá nhân ----- */
  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    setInfoAlert(null);
    const errs: typeof fieldErr = {};
    if (!form.fullName.trim()) errs.fullName = 'Vui lòng nhập họ tên';
    if (!PHONE_REGEX.test(form.phoneNumber.trim())) errs.phoneNumber = 'Số điện thoại phải gồm 10 chữ số, bắt đầu bằng 0';
    setFieldErr(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    try {
      const res = await fetch('/api/users/account-info', {
        method: 'PUT', headers: authHeaders(),
        body: JSON.stringify({
          fullName: form.fullName.trim(), phoneNumber: form.phoneNumber.trim(),
          address: form.address.trim() || null, dateOfBirth: form.dateOfBirth || null, gender: form.gender || null,
        }),
      });
      if (res.status === 401) { logout(); return; }
      const json = await readJson(res);
      if (res.ok && json && json.success) { fill(json.data); setInfoAlert({ type: 'success', text: json.message }); }
      else setInfoAlert({ type: 'danger', text: errorMessage(json, 'Cập nhật thất bại') });
    } catch {
      setInfoAlert({ type: 'danger', text: 'Không kết nối được tới máy chủ.' });
    } finally {
      setSaving(false);
    }
  }

  /* ----- Đổi mật khẩu ----- */
  async function changePassword(e: FormEvent) {
    e.preventDefault();
    setPwAlert(null);
    const errs: typeof pwErr = {};
    if (!pw.current) errs.current = 'Vui lòng nhập mật khẩu hiện tại';
    if (pw.next.length < 6) errs.next = 'Mật khẩu phải có ít nhất 6 ký tự';
    else if (pw.next === pw.current) errs.next = 'Mật khẩu mới phải khác mật khẩu hiện tại';
    if (pw.confirm !== pw.next) errs.confirm = 'Mật khẩu nhập lại không khớp';
    setPwErr(errs);
    if (Object.keys(errs).length) return;
    setPwBusy(true);
    try {
      const res = await fetch('/api/users/account-info/password', {
        method: 'PUT', headers: authHeaders(),
        body: JSON.stringify({ currentPassword: pw.current, newPassword: pw.next, confirmPassword: pw.confirm }),
      });
      if (res.status === 401) { logout(); return; }
      const json = await readJson(res);
      if (res.ok && json && json.success) { setPw({ current: '', next: '', confirm: '' }); setPwAlert({ type: 'success', text: json.message }); }
      else setPwAlert({ type: 'danger', text: errorMessage(json, 'Đổi mật khẩu thất bại') });
    } catch {
      setPwAlert({ type: 'danger', text: 'Không kết nối được tới máy chủ.' });
    } finally {
      setPwBusy(false);
    }
  }

  const avatarUrl = preview || (avatarBroken ? null : original?.avatarUrl);
  const setF = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm(f => ({ ...f, [k]: e.target.value }));

  return (
    <main className="main">
      <BodyClass name="profile-page pg-user-profile" />
      <div className={cx('container py-4', atMenu ? 'pf-at-menu' : 'pf-at-page')}>
        {!original ? (
          <div className="text-center py-5">
            {loadErr ? <p className="text-danger mb-0">{loadErr}</p> : <>
              <div className="spinner-border text-primary" />
              <p className="text-muted mt-3 mb-0">Đang tải thông tin tài khoản...</p>
            </>}
          </div>
        ) : (
          <div className="row g-4">
            <div className="col-lg-3">
              <div className="profile-sidebar">
                <div className="profile-sidebar-head">
                  <div className={cx('avatar-wrap', avatarBusy && 'uploading')} role="button" tabIndex={0} title="Đổi ảnh đại diện" aria-label="Đổi ảnh đại diện"
                    onClick={openPicker} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPicker(); } }}>
                    {avatarUrl
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img className="profile-avatar-img" src={avatarUrl} alt="Ảnh đại diện" onError={() => setAvatarBroken(true)} />
                      : <div className="profile-avatar"><DefaultAvatarSvg /></div>}
                    <div className="avatar-overlay">{avatarBusy ? <span className="spinner-border spinner-border-sm" /> : <i className="bi bi-camera" />}</div>
                  </div>
                  <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden
                    onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) uploadAvatar(f); }} />
                  <div className="avatar-actions">
                    <button type="button" disabled={avatarBusy} onClick={openPicker}>Đổi ảnh</button>
                    {original.avatarUrl && <>
                      <span className="text-muted mx-1">·</span>
                      <button type="button" className="btn-remove" disabled={avatarBusy} onClick={removeAvatar}>Xoá ảnh</button>
                    </>}
                  </div>
                  {avatarMsg && <div className="avatar-msg text-danger">{avatarMsg}</div>}
                  <div className="profile-name">{original.fullName || 'Tài khoản'}</div>
                  <div className="profile-email">{original.email || ''}</div>
                </div>
                <div className="profile-nav nav flex-column" role="tablist">
                  {TABS.map(t => (
                    <button key={t.key} data-tab={t.key} className={cx('nav-link', tab === t.key && 'active')} type="button" role="tab" aria-selected={tab === t.key} onClick={() => selectTab(t.key)}>
                      <i className={`bi ${t.icon}`} /> {t.label}<i className="bi bi-chevron-right pf-chev" aria-hidden="true" />
                    </button>
                  ))}
                  <button className="nav-link text-danger pf-logout" type="button" onClick={() => setLogoutOpen(true)}><i className="bi bi-box-arrow-right" /> Đăng xuất</button>
                </div>
                {/* Chỉ hiện ở menu tài khoản trên điện thoại */}
                <div className="pf-more d-lg-none">
                  <div className="pf-more-title">Hỗ trợ</div>
                  <a href="tel:+84123456789"><i className="bi bi-telephone" />Hotline: +84 123 456 789<i className="bi bi-chevron-right pf-chev" /></a>
                  <Link href="/contact"><i className="bi bi-chat-dots" />Liên hệ<i className="bi bi-chevron-right pf-chev" /></Link>
                  <Link href="/about"><i className="bi bi-info-circle" />Về chúng tôi<i className="bi bi-chevron-right pf-chev" /></Link>
                  <Link href="/terms"><i className="bi bi-file-text" />Điều khoản dịch vụ<i className="bi bi-chevron-right pf-chev" /></Link>
                  <Link href="/privacy"><i className="bi bi-shield-check" />Chính sách bảo mật<i className="bi bi-chevron-right pf-chev" /></Link>
                </div>
              </div>
            </div>

            <div className="col-lg-9">
              <button type="button" className="pf-back d-lg-none" onClick={backToMenu}>
                <i className="bi bi-chevron-left" />Tài khoản
              </button>
              <div className="tab-content">
                {tab === 'info' && (
                  <div className="tab-pane fade show active" role="tabpanel">
                    <div className="profile-card">
                      <h5 className="profile-card-title">Thông tin cá nhân</h5>
                      <p className="profile-card-desc">Cập nhật thông tin để điền nhanh khi đặt tour.</p>
                      {infoAlert && <div className={`alert alert-${infoAlert.type}`} role="alert">{infoAlert.text}</div>}
                      <form className="row g-3" noValidate onSubmit={saveProfile}>
                        <div className="col-md-6">
                          <label htmlFor="fullName" className="form-label">Họ và tên <span className="text-danger">*</span></label>
                          <input type="text" className={cx('form-control', fieldErr.fullName && 'is-invalid')} id="fullName" maxLength={255} required value={form.fullName} onChange={setF('fullName')} />
                          <div className="invalid-feedback">{fieldErr.fullName}</div>
                        </div>
                        <div className="col-md-6">
                          <label htmlFor="phoneNumber" className="form-label">Số điện thoại <span className="text-danger">*</span></label>
                          <input type="tel" className={cx('form-control', fieldErr.phoneNumber && 'is-invalid')} id="phoneNumber" maxLength={10} required value={form.phoneNumber} onChange={setF('phoneNumber')} />
                          <div className="invalid-feedback">{fieldErr.phoneNumber}</div>
                        </div>
                        <div className="col-md-6">
                          <label htmlFor="email" className="form-label">Email</label>
                          <input type="email" className="form-control" id="email" disabled value={original.email || ''} readOnly />
                        </div>
                        <div className="col-md-3">
                          <label htmlFor="dateOfBirth" className="form-label">Ngày sinh</label>
                          <input type="date" className="form-control" id="dateOfBirth" value={form.dateOfBirth} onChange={setF('dateOfBirth')} />
                        </div>
                        <div className="col-md-3">
                          <label htmlFor="gender" className="form-label">Giới tính</label>
                          <select className="form-select" id="gender" value={form.gender} onChange={setF('gender')}>
                            <option value="">-- Chọn --</option><option value="MALE">Nam</option><option value="FEMALE">Nữ</option><option value="OTHER">Khác</option>
                          </select>
                        </div>
                        <div className="col-12">
                          <label htmlFor="address" className="form-label">Địa chỉ</label>
                          <input type="text" className="form-control" id="address" maxLength={255} value={form.address} onChange={setF('address')} />
                        </div>
                        <div className="col-12 mt-4 d-flex gap-2">
                          <button type="submit" className="btn btn-accent" disabled={saving}>
                            {saving && <span className="spinner-border spinner-border-sm" />} <span>{saving ? 'Đang lưu...' : 'Lưu thay đổi'}</span>
                          </button>
                          <button type="button" className="btn btn-light" onClick={() => { fill(original); setInfoAlert(null); setFieldErr({}); }}>Hoàn tác</button>
                        </div>
                      </form>
                    </div>
                  </div>
                )}

                {tab === 'password' && (
                  <div className="tab-pane fade show active" role="tabpanel">
                    <div className="profile-card">
                      <h5 className="profile-card-title">Đổi mật khẩu</h5>
                      <p className="profile-card-desc">Nhập mật khẩu hiện tại để xác nhận đây là bạn.</p>
                      {pwAlert && <div className={`alert alert-${pwAlert.type}`} role="alert">{pwAlert.text}</div>}
                      <form className="row g-3" noValidate style={{ maxWidth: 460 }} onSubmit={changePassword}>
                        {([
                          ['current', 'currentPassword', 'Mật khẩu hiện tại', ''],
                          ['next', 'newPassword', 'Mật khẩu mới', 'Ít nhất 6 ký tự'],
                          ['confirm', 'confirmPassword', 'Nhập lại mật khẩu mới', ''],
                        ] as const).map(([k, id, label, ph]) => (
                          <div key={k} className="col-12">
                            <label htmlFor={id} className="form-label">{label} <span className="text-danger">*</span></label>
                            <PasswordInput className={cx('form-control', pwErr[k] && 'is-invalid')} id={id} placeholder={ph || undefined} required
                              value={pw[k]} onChange={e => setPw(p => ({ ...p, [k]: e.target.value }))} />
                            {pwErr[k] && <div className="invalid-feedback d-block">{pwErr[k]}</div>}
                          </div>
                        ))}
                        <div className="col-12 mt-4">
                          <button type="submit" className="btn btn-accent" disabled={pwBusy}>
                            {pwBusy && <span className="spinner-border spinner-border-sm" />} <span>{pwBusy ? 'Đang xử lý...' : 'Đổi mật khẩu'}</span>
                          </button>
                        </div>
                      </form>
                    </div>
                  </div>
                )}

                <div className={cx('tab-pane fade', tab === 'bookings' && 'show active')} role="tabpanel"><BookingsTab active={tab === 'bookings'} /></div>
                <div className={cx('tab-pane fade', tab === 'favorites' && 'show active')} role="tabpanel"><FavoritesTab active={tab === 'favorites'} /></div>
                <div className={cx('tab-pane fade', tab === 'promo' && 'show active')} role="tabpanel"><PromoTab active={tab === 'promo'} /></div>
              </div>
            </div>
          </div>
        )}
      </div>

      <Modal show={logoutOpen} onHide={() => setLogoutOpen(false)} className="confirm-modal" dialogClassName="modal-dialog-centered modal-sm" contentClassName="border-0">
        <div className="modal-body text-center px-4 py-4">
          <div className="confirm-icon"><i className="bi bi-box-arrow-right" /></div>
          <h6 className="fw-semibold mb-2">Đăng xuất</h6>
          <p className="text-secondary small mb-4">Bạn có chắc muốn đăng xuất khỏi tài khoản?</p>
          <div className="d-flex gap-2">
            <button type="button" className="btn btn-light flex-fill" onClick={() => setLogoutOpen(false)}>Huỷ</button>
            <button type="button" className="btn btn-danger flex-fill" onClick={logout}>Đăng xuất</button>
          </div>
        </div>
      </Modal>
    </main>
  );
}
