'use client';
/**
 * ĐẶT TOUR — /booking?tourId=5&scheduleId=12 (từ nút "Đặt ngay" ở trang chi tiết tour)
 *   GET  /api/public/tours/{tourId}            → tên, ảnh, nơi khởi hành...
 *   GET  /api/public/tours/{tourId}/schedules  → đúng lịch: giá từng độ tuổi, số chỗ còn
 *   GET  /api/user/promotions/my?tourId=       → mã áp dụng cho tour + khách đã dùng hết lượt chưa (usedUp)
 *   POST /api/user/promotions/check            → "Áp dụng" mã (cần đăng nhập) → số tiền được giảm
 *   POST /api/public/bookings                  → tạo đơn (khách vãng lai cũng đặt được; có token thì gắn vào tài khoản)
 * Tổng tiền hiển thị chỉ để XEM; BE tự tính lại từ giá của lịch khi tạo đơn.
 */

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import '@/styles/pages/user-booking.css';
import BodyClass from '@/components/common/BodyClass';
import CheckoutHeader from '@/components/site/CheckoutHeader';
import { cx, durationText, fmtMoney } from '@/lib/format';
import { authHeaders, loginUrl, useCurrentUser } from '@/lib/userAuth';
import PaxModal from './PaxModal';
import { EMAIL_RE, PHONE_RE, TYPES, isFilled, longDate, normPhone, vnDate, type Pax, type PaxKey, type Schedule, type Tour } from './shared';

class ReqError extends Error { status: number; constructor(m: string, s: number) { super(m); this.status = s; } }

function errorMessage(json: { errors?: string[]; data?: unknown; message?: string } | null, fallback: string) {
  if (json && Array.isArray(json.errors) && json.errors.length) return json.errors.join(' • ');
  if (json && json.data && typeof json.data === 'object' && !Array.isArray(json.data)) {
    const first = Object.values(json.data).find(v => typeof v === 'string');   // lỗi @Valid dạng { field: message }
    if (first) return first as string;
  }
  return (json && json.message) || fallback;
}

/** auth = true: gửi kèm token (nếu đã đăng nhập). API public để false: token hết hạn cũng không làm hỏng trang */
async function api<T>(url: string, { method = 'GET', body, auth = false }: { method?: string; body?: unknown; auth?: boolean } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { method, headers: auth ? authHeaders() : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ReqError('Không kết nối được tới máy chủ. Vui lòng thử lại.', 0);
  }
  const json = await res.json().catch(() => null);
  if (!res.ok || !json || !json.success) {
    throw new ReqError(res.status === 401 && auth ? 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' : errorMessage(json, 'Có lỗi xảy ra, vui lòng thử lại.'), res.status);
  }
  return json.data as T;
}

interface Promo { promotionId?: number; promotionCode: string; promotionName?: string; discountType: string; discountValue: number; maxDiscountAmount?: number; minOrderAmount?: number; endDate?: string; usedUp?: boolean }
interface Coupon { promotionId: number; code: string; name?: string; discountAmount: number }

function discountText(p: Promo) {
  if (p.discountType === 'PERCENT') return `Giảm ${Number(p.discountValue)}%` + (Number(p.maxDiscountAmount) > 0 ? `, tối đa ${fmtMoney(p.maxDiscountAmount)}` : '');
  return `Giảm ${fmtMoney(p.discountValue)}`;
}

const CONTACT_RULES = {
  name: (v: string) => v.trim().length > 0,
  phone: (v: string) => PHONE_RE.test(v.replace(/\s/g, '')),
  email: (v: string) => EMAIL_RE.test(v.trim()),
};
type ContactKey = keyof typeof CONTACT_RULES;
const MIN_PROCESSING_MS = 200;

export default function BookingView() {
  const router = useRouter();
  const sp = useSearchParams();
  const tourId = Number(sp.get('tourId')), scheduleId = Number(sp.get('scheduleId'));
  const user = useCurrentUser();

  const [tour, setTour] = useState<Tour | null>(null);
  const [schedule, setSchedule] = useState<Schedule | null>(null);
  const [error, setError] = useState<{ text: string; href: string; link: string } | null>(null);

  const [contact, setContact] = useState({ name: '', phone: '', email: '', address: '' });
  const [invalid, setInvalid] = useState<Partial<Record<ContactKey, boolean>>>({});
  const [note, setNote] = useState('');
  const [agree, setAgree] = useState(false);

  const [counts, setCounts] = useState<Record<PaxKey, number>>({ ADULT: 1, CHILD: 0, TODDLER: 0 });
  const [pax, setPax] = useState<Record<PaxKey, Pax[]>>({ ADULT: [{}], CHILD: [], TODDLER: [] });
  const [paxOpen, setPaxOpen] = useState(false);
  const [toasts, setToasts] = useState<{ id: number; text: string; hide?: boolean }[]>([]);
  const [acc, setAcc] = useState({ trip: false, cost: true, coupon: true });

  const [coupon, setCoupon] = useState<Coupon | null>(null);
  const [couponInput, setCouponInput] = useState('');
  const [couponMsg, setCouponMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [couponChecking, setCouponChecking] = useState(false);
  const [promos, setPromos] = useState<Promo[] | null>(null);
  const [promoErr, setPromoErr] = useState<string | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const promoLoading = useRef<Promise<Promo[]> | null>(null);
  const couponWrapRef = useRef<HTMLDivElement>(null);

  const [submitting, setSubmitting] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [submitMsg, setSubmitMsg] = useState('');

  /* ===== Tải dữ liệu ===== */
  useEffect(() => {
    if (!tourId || !scheduleId) { setError({ text: 'Vui lòng chọn ngày khởi hành ở trang chi tiết tour.', href: '/tours', link: 'Xem danh sách tour' }); return; }
    (async () => {
      let t: Tour, list: Schedule[];
      try {
        [t, list] = await Promise.all([api<Tour>(`/api/public/tours/${tourId}`), api<Schedule[]>(`/api/public/tours/${tourId}/schedules`)]);
      } catch (e) {
        console.error(e);
        setError({ text: e instanceof ReqError && e.status === 404 ? 'Tour không tồn tại hoặc đã ngừng mở bán.' : 'Không tải được thông tin tour. Vui lòng thử lại sau.', href: '/tours', link: 'Xem các tour khác' });
        return;
      }
      const s = list.find(x => x.scheduleId === scheduleId);
      if (!s) return setError({ text: 'Lịch khởi hành này không còn mở bán.', href: `/tour-details?id=${tourId}`, link: 'Chọn ngày khác' });
      if (s.status === 'FULL' || s.availableSlots <= 0) return setError({ text: 'Lịch khởi hành này đã hết chỗ.', href: `/tour-details?id=${tourId}`, link: 'Chọn ngày khác' });
      document.title = `Đặt tour ${t.tourName} - VietTrip`;
      setTour(t);
      setSchedule(s);
    })();
  }, [tourId, scheduleId]);

  // Đã đăng nhập thì điền sẵn thông tin liên lạc từ hồ sơ
  useEffect(() => {
    if (!user || !tour) return;
    setContact(c => ({ ...c, name: c.name || user.fullName || '', email: c.email || user.email || '' }));
    api<{ fullName?: string; phoneNumber?: string; address?: string }>('/api/users/account-info', { auth: true })
      .then(p => setContact(c => ({ ...c, name: c.name || p.fullName || '', phone: c.phone || p.phoneNumber || '', address: c.address || p.address || '' })))
      .catch(() => { /* không lấy được hồ sơ → khách tự nhập */ });
  }, [user, tour]);

  /* ===== Hành khách ===== */
  const seatsUsed = counts.ADULT + counts.CHILD + counts.TODDLER;
  const travelsAlone = counts.ADULT === 1 && counts.CHILD === 0 && counts.TODDLER === 0;
  const enoughSlots = !schedule || seatsUsed <= schedule.availableSlots;

  // Đi 1 mình thì BẮT BUỘC phòng đơn (BE cũng tự ép). autoSingle: trang tự bật → hết đi 1 mình thì tự tắt
  useEffect(() => {
    setPax(p => {
      const first = p.ADULT[0];
      if (!first) return p;
      if (travelsAlone && !first.singleRoom) return { ...p, ADULT: [{ ...first, singleRoom: true, autoSingle: true }, ...p.ADULT.slice(1)] };
      if (!travelsAlone && first.autoSingle) return { ...p, ADULT: [{ ...first, singleRoom: false, autoSingle: false }, ...p.ADULT.slice(1)] };
      return p;
    });
  }, [travelsAlone]);

  const toastId = useRef(0);
  function toast(text: string) {
    const id = ++toastId.current;
    setToasts(ts => [...ts, { id, text }].slice(-3));   // bấm liên tục → tối đa 3 cái
    setTimeout(() => {
      setToasts(ts => ts.map(t => (t.id === id ? { ...t, hide: true } : t)));
      setTimeout(() => setToasts(ts => ts.filter(t => t.id !== id)), 300);
    }, 3000);
  }
  const slotsToast = (n: number) => toast(`Rất tiếc Tour hiện tại số chỗ còn nhận chỉ còn: ${n} chỗ`);

  /** Nút "+" luôn bấm được: vượt số chỗ thì hiện thông báo thay vì làm mờ nút */
  function step(key: PaxKey, d: number) {
    if (!schedule) return;
    if (d > 0 && seatsUsed >= schedule.availableSlots) return slotsToast(schedule.availableSlots);
    setCounts(c => ({ ...c, [key]: c[key] + d }));
    setPax(p => ({ ...p, [key]: d > 0 ? [...p[key], {}] : p[key].slice(0, -1) }));   // bớt khách → bỏ người cuối của nhóm
  }

  /** Cập nhật lại số chỗ còn (đặt lỗi có thể do người khác vừa đặt mất chỗ) */
  async function refreshSchedule() {
    try {
      const fresh = (await api<Schedule[]>(`/api/public/tours/${tourId}/schedules`)).find(s => s.scheduleId === scheduleId);
      if (!fresh) return;
      setSchedule(fresh);
      if (seatsUsed > fresh.availableSlots) slotsToast(fresh.availableSlots);
    } catch { /* giữ số cũ */ }
  }

  /* ===== Chi phí — cùng công thức với BE ===== */
  const cost = useMemo(() => {
    if (!schedule) return { temp: 0, lines: [] as [string, number | '', string][] };
    let temp = 0;
    const lines: [string, number | '', string][] = [];
    TYPES.forEach(t => {
      if (!counts[t.key]) return;
      const price = Number(t.price(schedule)) || 0;
      temp += price * counts[t.key];
      lines.push([t.label, counts[t.key], price ? fmtMoney(price) : 'Miễn phí']);
    });
    const singles = pax.ADULT.filter(p => p.singleRoom).length;
    const sup = Number(schedule.singleRoomSupplement) || 0;
    if (singles && sup) { temp += sup * singles; lines.push(['Phụ thu phòng đơn', singles, fmtMoney(sup)]); }
    else lines.push(['Phụ thu phòng đơn', '', fmtMoney(0)]);
    return { temp, lines };
  }, [schedule, counts, pax]);
  const discount = coupon ? Math.min(Number(coupon.discountAmount) || 0, cost.temp) : 0;
  const total = cost.temp - discount;

  // Điện thoại: thanh tổng tiền dính đáy, ẩn khi khung "Tổng tiền" thật đã hiện trên màn hình
  const [totalVisible, setTotalVisible] = useState(false);
  const totalIo = useRef<IntersectionObserver | null>(null);
  const totalCardRef = useCallback((el: HTMLDivElement | null) => {
    totalIo.current?.disconnect();
    if (!el) return;
    totalIo.current = new IntersectionObserver(([e]) => setTotalVisible(e.isIntersecting), { threshold: 0.1 });
    totalIo.current.observe(el);
  }, []);

  /* ===== Mã giảm giá ===== */
  const checkCoupon = useCallback((code: string, amount: number) => api<{ promotionId: number; promotionCode: string; promotionName?: string; discountAmount: number }>(
    '/api/user/promotions/check', { method: 'POST', auth: true, body: { promotionCode: code, tourId, orderAmount: amount } }), [tourId]);

  function loadPromos() {
    if (promos) return Promise.resolve(promos);
    if (!promoLoading.current) {
      promoLoading.current = api<Promo[]>(`/api/user/promotions/my?tourId=${tourId}`, { auth: true })
        .then(list => { setPromos(list || []); return list || []; })
        .catch(e => { promoLoading.current = null; throw e; });
    }
    return promoLoading.current;
  }

  async function openPromoList() {
    if (coupon) return;
    setListOpen(true);
    setActiveIdx(-1);
    if (!promos) {
      setPromoErr(null);
      try { await loadPromos(); } catch (e) { setPromoErr(e instanceof Error ? e.message : 'Lỗi'); }
    }
  }

  async function applyCoupon(raw?: string) {
    const code = (raw ?? couponInput).trim().toUpperCase();
    if (!code) return;
    setListOpen(false);
    setCouponInput(code);
    setCouponChecking(true);
    try {
      const r = await checkCoupon(code, cost.temp);
      if (r.promotionId == null) throw new Error('BE chưa trả promotionId trong PromotionCheckResponse');
      setCoupon({ promotionId: r.promotionId, code: r.promotionCode, name: r.promotionName, discountAmount: r.discountAmount });
      setCouponMsg(null);
    } catch (e) {
      setCouponMsg({ text: e instanceof Error ? e.message : 'Lỗi', ok: false });
    } finally {
      setCouponChecking(false);
    }
  }

  function removeCoupon(msg?: string) {
    setCoupon(null);
    setCouponInput('');
    setCouponMsg(msg ? { text: msg, ok: false } : null);
  }

  // Đổi số khách / phòng đơn khi đang có mã → tính lại số tiền giảm (đợi khách bấm xong mới gọi)
  const lastTemp = useRef<number | null>(null);
  const recheckSeq = useRef(0);
  useEffect(() => {
    const prev = lastTemp.current;
    lastTemp.current = cost.temp;
    if (prev === null || prev === cost.temp || !coupon) return;
    const code = coupon.code;
    const t = setTimeout(async () => {
      const seq = ++recheckSeq.current;
      try {
        const r = await checkCoupon(code, cost.temp);
        if (seq !== recheckSeq.current) return;
        setCoupon(c => (c && c.code === code ? { ...c, discountAmount: r.discountAmount } : c));
        setCouponMsg(null);
      } catch (e) {
        if (seq !== recheckSeq.current) return;
        removeCoupon(`Mã ${code} không còn áp dụng: ${e instanceof Error ? e.message : ''}`);
      }
    }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cost.temp]);

  useEffect(() => {
    if (!listOpen) return;
    const close = (e: MouseEvent) => { if (!couponWrapRef.current?.contains(e.target as Node)) setListOpen(false); };
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [listOpen]);

  const kw = couponInput.trim().toUpperCase();
  const promoList = (promos || []).filter(p => !kw || p.promotionCode.toUpperCase().includes(kw) || (p.promotionName || '').toUpperCase().includes(kw));
  const enabledPromos = promoList.filter(p => !p.usedUp && !((Number(p.minOrderAmount) || 0) > cost.temp));

  /* ===== Gửi đơn ===== */
  const contactOk = (Object.keys(CONTACT_RULES) as ContactKey[]).every(k => CONTACT_RULES[k](contact[k]));
  const allPaxFilled = TYPES.every(t => pax[t.key].every(isFilled));
  const ready = contactOk && allPaxFilled && enoughSlots && agree;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting || !schedule) return;
    const inv: Partial<Record<ContactKey, boolean>> = {};
    (Object.keys(CONTACT_RULES) as ContactKey[]).forEach(k => { inv[k] = !CONTACT_RULES[k](contact[k]); });
    setInvalid(inv);
    if (!ready) return;
    setSubmitting(true);
    setSubmitMsg('');
    setProcessing(true);
    setPaxOpen(false);
    setListOpen(false);
    window.scrollTo({ top: 0 });
    const started = Date.now();
    let booking: { bookingCode: string; paymentToken: string } | null = null, err: Error | null = null;
    try {
      // Khớp BookingRequest + ParticipantRequest. Không gửi tiền: BE tự tính
      booking = await api('/api/public/bookings', {
        method: 'POST', auth: !!user, body: {
          scheduleId: schedule.scheduleId,
          promotionId: coupon?.promotionId ?? null,
          contactName: contact.name.trim(),
          contactEmail: contact.email.trim(),
          contactPhone: normPhone(contact.phone),
          contactAddress: contact.address.trim() || null,
          totalAdults: counts.ADULT,
          totalChildren: counts.CHILD,
          totalToddlers: counts.TODDLER,
          note: note.trim() || null,
          participants: TYPES.flatMap(t => pax[t.key].map(p => ({
            fullName: p.fullName, dateOfBirth: p.dateOfBirth, gender: p.gender, participantType: t.key,
            phoneNumber: p.phoneNumber ? normPhone(p.phoneNumber) : null,
            singleRoom: t.key === 'ADULT' && !!p.singleRoom,
          }))),
        },
      });
    } catch (x) {
      err = x as Error;
    }
    const wait = MIN_PROCESSING_MS - (Date.now() - started);
    if (wait > 0) await new Promise(r => setTimeout(r, wait));
    if (booking) {
      // token bí mật của đơn: ai có link mới xem / thanh toán được; replace: bấm Back không quay lại form đã gửi
      router.replace('/payment?' + new URLSearchParams({ code: booking.bookingCode, token: booking.paymentToken }));
      return;
    }
    setProcessing(false);
    setSubmitMsg(err?.message || 'Có lỗi xảy ra');
    setTimeout(() => document.getElementById('bkSubmitMsg')?.scrollIntoView({ block: 'center' }), 0);
    if (coupon && err && /mã giảm giá|khuyến mãi/i.test(err.message)) removeCoupon(err.message);
    setSubmitting(false);
    refreshSchedule();
  }

  /* ===== Hiển thị ===== */
  const single = Number(schedule?.singleRoomSupplement) || 0;
  const setC = (k: keyof typeof contact) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = e.target.value;
    setContact(c => ({ ...c, [k]: v }));
    if (k !== 'address' && invalid[k as ContactKey] && CONTACT_RULES[k as ContactKey](v)) setInvalid(i => ({ ...i, [k]: false }));
  };
  const blurC = (k: ContactKey) => () => setInvalid(i => ({ ...i, [k]: !CONTACT_RULES[k](contact[k]) }));

  return (
    <>
      <BodyClass name="booking-page pg-user-booking" />
      <CheckoutHeader step={1} />
      <main className="bk-main">
        <div className="bk-wrap">
          {!schedule && !error && (
            <div className="row g-4">
              <div className="col-lg-8"><div className="bk-skel" style={{ height: 520 }} /></div>
              <div className="col-lg-4"><div className="bk-skel" style={{ height: 520 }} /></div>
            </div>
          )}
          {error && (
            <div className="bk-state">
              <i className="bi bi-calendar-x" />
              <div>{error.text}</div>
              <Link href={error.href}>{error.link}</Link>
            </div>
          )}
          {processing && (
            <div className="bk-processing" role="status" aria-live="polite">
              <h1>Chúng tôi đang xử lý thông tin đặt chỗ của Quý khách. Xin vui lòng chờ một chút!</h1>
              <div className="bk-progress"><span /></div>
            </div>
          )}

          {tour && schedule && (
            <form className={cx('row g-4', processing && 'd-none')} noValidate autoComplete="on" onSubmit={onSubmit}>
              <div className="col-lg-8">
                <h1 className="bk-title">Đặt tour của bạn</h1>
                <p className="bk-sub">Hãy đảm bảo tất cả thông tin chi tiết trên trang này đã chính xác trước khi tiến hành thanh toán.</p>

                <section className="bk-card">
                  <h2>Thông tin liên lạc</h2>
                  {!user && (
                    <div className="bk-login-tip">
                      <i className="bi bi-person-circle" />{' '}
                      <span><a href={loginUrl()}>Đăng nhập</a> để nhận ưu đãi, tích điểm và quản lý đơn hàng dễ dàng hơn!</span>
                    </div>
                  )}
                  <div className="row g-4">
                    <div className="col-md-6">
                      <label className="bk-label" htmlFor="cName">Họ tên <span className="req">(*)</span></label>
                      <input className={cx('bk-input', invalid.name && 'is-invalid')} id="cName" name="name" autoComplete="name" maxLength={100}
                        placeholder="Ví dụ: Nguyễn Văn A" value={contact.name} onChange={setC('name')} onBlur={blurC('name')} />
                      <div className="bk-error">Vui lòng nhập họ tên</div>
                    </div>
                    <div className="col-md-6">
                      <label className="bk-label" htmlFor="cPhone">Số điện thoại <span className="req">(*)</span></label>
                      <input className={cx('bk-input', invalid.phone && 'is-invalid')} id="cPhone" name="tel" type="tel" autoComplete="tel" maxLength={12}
                        placeholder="Ví dụ: 0901234567 / +84901234567" value={contact.phone} onChange={setC('phone')} onBlur={blurC('phone')} />
                      <div className="bk-error">Số điện thoại gồm 10 số, bắt đầu bằng 0 hoặc +84</div>
                    </div>
                    <div className="col-md-6">
                      <label className="bk-label" htmlFor="cEmail">Email <span className="req">(*)</span></label>
                      <input className={cx('bk-input', invalid.email && 'is-invalid')} id="cEmail" name="email" type="email" autoComplete="email" maxLength={100}
                        placeholder="Ví dụ: email@example.com" value={contact.email} onChange={setC('email')} onBlur={blurC('email')} />
                      <div className="bk-error">Email không hợp lệ</div>
                    </div>
                    <div className="col-md-6">
                      <label className="bk-label" htmlFor="cAddress">Địa chỉ</label>
                      <input className="bk-input" id="cAddress" name="address" autoComplete="street-address" maxLength={255}
                        placeholder="Ví dụ: 190 Pasteur, Phường Xuân Hoà, TP.HCM" value={contact.address} onChange={setC('address')} />
                    </div>
                  </div>
                </section>

                <section className="bk-card">
                  <h2>Hành khách</h2>
                  <div className="bk-counters">
                    {TYPES.map(t => (
                      <div key={t.key} className="bk-counter">
                        <div>
                          <b>{t.label}</b>
                          <small>{t.age} <i className="bi bi-info-circle-fill" title={fmtMoney(Number(t.price(schedule)) || 0) + ' / khách'} /></small>
                        </div>
                        <div className="bk-step-ctrl">
                          <button type="button" aria-label={`Bớt ${t.label}`} disabled={counts[t.key] <= t.minCount} onClick={() => step(t.key, -1)}><i className="bi bi-dash-lg" /></button>
                          <span>{counts[t.key]}</span>
                          <button type="button" aria-label={`Thêm ${t.label}`} onClick={() => step(t.key, 1)}><i className="bi bi-plus-lg" /></button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="bk-card">
                  <h2>Thông tin hành khách</h2>
                  <div>
                    {TYPES.filter(t => counts[t.key] > 0).map(t => (
                      <div key={t.key} className="bk-group">
                        <div className="bk-group-title"><i className={`bi ${t.icon}`} />{t.label} <small>({t.age})</small></div>
                        {t.key === 'ADULT' && single > 0 && (
                          <div className="bk-single-note">Phòng đơn dành cho khách hàng từ 12 tuổi trở lên, giá phòng đơn là: <b>{fmtMoney(single)} / phòng</b></div>
                        )}
                        {pax[t.key].map((p, i) => {
                          const filled = isFilled(p);
                          const locked = t.key === 'ADULT' && i === 0 && travelsAlone;
                          return (
                            <div key={i}>
                              <div className="bk-pax">
                                <span className="bk-pax-no">#{i + 1}</span>
                                <button type="button" className={cx('bk-pax-box', filled && 'filled')} onClick={() => setPaxOpen(true)}>
                                  <span className="who">
                                    {filled
                                      ? <>{p.fullName}<small>{p.gender === 'MALE' ? 'Nam' : 'Nữ'} · {vnDate(p.dateOfBirth!)}</small></>
                                      : <>{t.label} <span className="req">(*)</span></>}
                                  </span>
                                  <span className="act">{filled ? 'Sửa' : 'Nhập thông tin'} <i className="bi bi-arrow-right" /></span>
                                </button>
                                {t.key === 'ADULT' && single > 0 && (
                                  <div className="bk-single">
                                    <label htmlFor={`single-${i}`}>Phòng đơn:</label>
                                    <div className="form-check form-switch">
                                      <input className="form-check-input" type="checkbox" role="switch" id={`single-${i}`} checked={!!p.singleRoom}
                                        disabled={locked} title={locked ? 'Khách đi một mình bắt buộc phòng đơn' : undefined}
                                        onChange={e => {
                                          const on = e.target.checked;   // khách tự chọn → không tự tắt nữa
                                          setPax(px => ({ ...px, ADULT: px.ADULT.map((x, k) => (k === i ? { ...x, singleRoom: on, autoSingle: false } : x)) }));
                                        }} />
                                    </div>
                                  </div>
                                )}
                              </div>
                              {p.singleRoom && <div className="bk-pax-tag">Phòng đơn</div>}
                            </div>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </section>

                <section className="bk-card">
                  <h2 className="mb-2">Ghi chú</h2>
                  <p className="mb-3">Vui lòng cho chúng tôi biết nếu Quý khách có ghi chú hoặc yêu cầu đặc biệt.</p>
                  <textarea className="bk-input" maxLength={1000} placeholder="Ví dụ: Bữa ăn chay, đến muộn, ..." value={note} onChange={e => setNote(e.target.value)} />
                </section>
              </div>

              <aside className="col-lg-4">
                <div className="bk-side">
                  <div className="bk-summary">
                    <h2>Tóm tắt đơn hàng</h2>
                    <div className="bk-tour">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <div className="bk-tour-img">{tour.thumbnailUrl && <img src={tour.thumbnailUrl} alt="" />}</div>
                      <div className="min-w-0">
                        <div className="bk-tour-name">{tour.tourName}</div>
                        <div className="bk-tour-code"><i className="bi bi-upc-scan" /><span>{schedule.scheduleCode}</span></div>
                      </div>
                    </div>

                    <div className={cx('bk-acc', acc.trip && 'open')}>
                      <button type="button" className="bk-acc-head" aria-expanded={acc.trip} onClick={() => setAcc(a => ({ ...a, trip: !a.trip }))}>
                        <i className="bi bi-signpost-2" />Thông tin chuyến đi<i className="bi bi-chevron-down chev" />
                      </button>
                      <div className="bk-acc-body">
                        {([
                          ['Ngày đi', longDate(schedule.departureDate)],
                          ['Ngày về', schedule.returnDate ? longDate(schedule.returnDate) : '—'],
                          ['Khởi hành', tour.departureLocation || 'Đang cập nhật'],
                          ['Điểm đến', tour.locationName || 'Đang cập nhật'],
                          ['Thời gian', durationText(tour.duration) || '—'],
                          ['Phương tiện', schedule.transport || 'Đang cập nhật'],
                        ] as const).map(([k, v]) => <div key={k} className="bk-line"><span>{k}</span><b>{v}</b></div>)}
                      </div>
                    </div>

                    <div className={cx('bk-acc', acc.cost && 'open')}>
                      <button type="button" className="bk-acc-head" aria-expanded={acc.cost} onClick={() => setAcc(a => ({ ...a, cost: !a.cost }))}>
                        <i className="bi bi-receipt" />Chi tiết chi phí<i className="bi bi-chevron-down chev" />
                      </button>
                      <div className="bk-acc-body">
                        {cost.lines.map(([k, qty, price]) => (
                          <div key={k} className="bk-cost"><span>{k}</span><em>{qty === '' ? '' : qty + ' x'}</em><b>{price}</b></div>
                        ))}
                      </div>
                    </div>

                    <div className={cx('bk-acc', acc.coupon && 'open')}>
                      <button type="button" className="bk-acc-head" aria-expanded={acc.coupon} onClick={() => setAcc(a => ({ ...a, coupon: !a.coupon }))}>
                        <i className="bi bi-patch-check-fill" />Mã giảm giá<i className="bi bi-chevron-down chev" />
                      </button>
                      <div className="bk-acc-body">
                        {!user ? (
                          <div className="bk-coupon-login">
                            <i className="bi bi-lock" />{' '}<span><a href={loginUrl()}>Đăng nhập</a> để sử dụng mã giảm giá</span>
                          </div>
                        ) : coupon ? (
                          <div className="bk-coupon-on">
                            <span><i className="bi bi-ticket-perforated me-2" /><b>{coupon.code}</b> · <span>Giảm {fmtMoney(coupon.discountAmount)}</span></span>
                            <button type="button" onClick={() => removeCoupon()}>Bỏ mã</button>
                          </div>
                        ) : (
                          <div className="bk-coupon-wrap" ref={couponWrapRef}>
                            <div className="bk-coupon">
                              <input className="bk-input" maxLength={50} placeholder="Nhập hoặc chọn mã giảm giá" autoComplete="off" role="combobox"
                                aria-expanded={listOpen} aria-controls="couponList" value={couponInput}
                                onFocus={openPromoList} onClick={openPromoList}
                                onChange={e => { setCouponInput(e.target.value); setCouponMsg(null); setActiveIdx(-1); if (!listOpen) openPromoList(); }}
                                onKeyDown={e => {
                                  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                                    if (!listOpen || !enabledPromos.length) return;
                                    e.preventDefault();
                                    setActiveIdx(i => (i + (e.key === 'ArrowDown' ? 1 : -1) + enabledPromos.length) % enabledPromos.length);
                                  } else if (e.key === 'Enter') {
                                    e.preventDefault();
                                    if (listOpen && enabledPromos[activeIdx]) applyCoupon(enabledPromos[activeIdx].promotionCode);
                                    else applyCoupon();
                                  } else if (e.key === 'Escape') setListOpen(false);
                                }} />
                              <button type="button" className={cx('bk-apply', couponChecking && 'loading')} disabled={!couponInput.trim()} onClick={() => applyCoupon()}>
                                {couponChecking ? 'Đang kiểm tra...' : 'Áp dụng'}
                              </button>
                            </div>
                            {listOpen && (
                              <div className="bk-promo-dd" id="couponList" role="listbox" onMouseDown={e => e.preventDefault()}>
                                {promoErr ? <div className="bk-promo-empty text-danger">{promoErr}</div>
                                  : !promos ? <div className="bk-promo-empty"><span className="spinner-border spinner-border-sm me-2" />Đang tải mã giảm giá...</div>
                                  : !promoList.length ? (
                                    <div className="bk-promo-empty">{promos.length ? 'Không có mã nào khớp. Bạn vẫn có thể bấm "Áp dụng" để kiểm tra mã.' : 'Tour này hiện chưa có mã giảm giá.'}</div>
                                  ) : promoList.map(p => {
                                    const min = Number(p.minOrderAmount) || 0;
                                    const lack = min > cost.temp;
                                    const meta = [min > 0 ? `Đơn từ ${fmtMoney(min)}` : 'Mọi đơn hàng', p.endDate ? `HSD ${vnDate(p.endDate)}` : ''].filter(Boolean).join(' · ');
                                    return (
                                      <button key={p.promotionCode} type="button" role="option" disabled={lack || !!p.usedUp}
                                        className={cx('bk-promo-item', enabledPromos[activeIdx] === p && 'active')} onClick={() => applyCoupon(p.promotionCode)}>
                                        <i className="bi bi-ticket-perforated" />
                                        <span className="min-w-0">
                                          <span className="code">{p.promotionCode}</span> · <span className="name">{discountText(p)}</span>
                                          {p.promotionName && <div className="name">{p.promotionName}</div>}
                                          <div className="meta">{meta}</div>
                                          {p.usedUp ? <div className="meta used"><i className="bi bi-check2-circle me-1" />Bạn đã dùng hết lượt của mã này</div>
                                            : lack ? <div className="meta warn">Mua thêm {fmtMoney(min - cost.temp)} để dùng mã này</div> : null}
                                        </span>
                                      </button>
                                    );
                                  })}
                              </div>
                            )}
                          </div>
                        )}
                        <div className={cx('bk-coupon-msg', couponMsg && (couponMsg.ok ? 'ok' : 'err'))}>{couponMsg?.text}</div>
                      </div>
                    </div>
                  </div>

                  <div className="bk-total-card" ref={totalCardRef}>
                    <div className="bk-sub-line"><span>Tạm tính</span><b>{fmtMoney(cost.temp)}</b></div>
                    <div className="bk-sub-line"><span>Giảm giá</span><b>{discount ? '- ' + fmtMoney(discount) : '0 ₫'}</b></div>
                    <div className="bk-total"><span>Tổng tiền</span><strong>{fmtMoney(total)}</strong></div>
                    <label className="bk-agree">
                      <input type="checkbox" checked={agree} onChange={e => setAgree(e.target.checked)} />
                      <span>Tôi đồng ý với <a href="/privacy" target="_blank" rel="noopener">Chính sách bảo vệ dữ liệu cá nhân</a> và <a href="/terms" target="_blank" rel="noopener">Các điều khoản</a></span>
                    </label>
                    <div className="bk-actions">
                      <a href="tel:+84123456789" className="bk-call" title="Gọi tư vấn: +84 123 456 789" aria-label="Gọi tư vấn"><i className="bi bi-telephone-fill" /></a>
                      <button type="submit" className="bk-submit" disabled={!ready || submitting}>
                        {!enoughSlots ? 'Không đủ chỗ' : ready ? 'Đặt tour' : 'Chưa nhập đủ thông tin'}
                      </button>
                    </div>
                    <div className={cx('bk-submit-msg', submitMsg && 'show')} id="bkSubmitMsg" role="alert">{submitMsg}</div>
                  </div>
                </div>
              </aside>

              <div className={cx('bk-mbar', totalVisible && 'hide')} aria-hidden={totalVisible}>
                <div className="bk-mbar-total"><small>Tổng tiền</small><strong>{fmtMoney(total)}</strong></div>
                <button type="button" tabIndex={totalVisible ? -1 : 0}
                  onClick={() => document.querySelector('.bk-total-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>
                  Tiếp tục
                </button>
              </div>
            </form>
          )}
        </div>
      </main>

      {schedule && (
        <PaxModal show={paxOpen} onHide={() => setPaxOpen(false)} schedule={schedule} counts={counts} pax={pax} alone={travelsAlone}
          onSave={next => { setPax(next); setPaxOpen(false); }} />
      )}

      {toasts.length > 0 && (
        <div className="bk-toasts" role="alert">
          {toasts.map(t => <div key={t.id} className={cx('bk-toast', t.hide && 'hide')}><i className="bi bi-x-circle-fill" /><span>{t.text}</span></div>)}
        </div>
      )}
    </>
  );
}
