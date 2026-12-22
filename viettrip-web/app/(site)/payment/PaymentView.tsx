'use client';
/**
 * THANH TOÁN — /payment?code=BK26111700020&token=...
 * Luồng (SePay):
 *   1. Khách mở QR (SePay) — số tiền + nội dung = mã đơn đã điền sẵn → quét bằng app ngân hàng
 *   2. Tiền vào TK → SePay gọi webhook BE → BE tự chuyển đơn PAID
 *   3. Trang này hỏi BE mỗi vài giây (/payment-status) → thấy PAID thì chuyển sang "Thanh toán thành công"
 * Thông tin đơn: GET /api/public/bookings/{code}/payment?token=...
 *   (khách đã đăng nhập và là chủ đơn → BE cho xem dù không có token)
 * VNPAY: POST /api/public/bookings/{code}/vnpay → paymentUrl; BE trả khách về kèm ?vnpay=success|failed|invalid
 */

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import '@/styles/pages/user-payment.css';
import BodyClass from '@/components/common/BodyClass';
import Modal from '@/components/common/Modal';
import CheckoutHeader from '@/components/site/CheckoutHeader';
import copyText from '@/components/site/copyText';
import { cx, fmtMoney } from '@/lib/format';
import { authHeaders, getCurrentUser, useCurrentUser } from '@/lib/userAuth';

const POLL_MS = 3000;
const BANK = {
  bankCode: 'MBBank',            // mã ngân hàng theo SePay: MBBank, Vietcombank, ACB...
  bankName: 'MB Bank',
  accountNo: '0327117388',       // TODO: thay bằng STK MB đã liên kết SePay
  accountName: 'NGUYEN HUU VIET',
};
const HOTLINE = '+84 123 456 789';
const METHODS = [
  { key: 'BANK_TRANSFER', name: 'Chuyển khoản' },
  { key: 'VNPAY', name: 'Thanh toán VNPAY' },
];
const PAX_TYPE: Record<string, string> = { ADULT: 'Người lớn', CHILD: 'Trẻ em', TODDLER: 'Trẻ nhỏ' };
const WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

const pad = (n: number) => String(n).padStart(2, '0');
/** "2026-11-17T11:29:00" hoặc "2026-11-17" → Date giờ máy */
function parseLocal(s: string) {
  const [d, t = '00:00:00'] = String(s).split('T');
  const [y, m, day] = d.split('-').map(Number);
  const [hh, mm, ss] = t.split(':').map(Number);
  return new Date(y, m - 1, day, hh || 0, mm || 0, ss || 0);
}
const vnDate = (s?: string) => (s ? String(s).slice(0, 10).split('-').reverse().join('/') : '—');
const longDate = (s?: string) => (s ? `${WEEKDAYS[parseLocal(s).getDay()]}, ${vnDate(s)}` : '—');
const fmtDT = (d: Date) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;

interface Booking {
  bookingCode: string; bookingStatus: string; paymentStatus: string; paymentDeadline: string; createdAt: string;
  tourId: number; tourName: string; thumbnailUrl?: string; scheduleCode?: string; departureDate?: string; returnDate?: string; transport?: string;
  totalAdults?: number; totalChildren?: number; totalToddlers?: number; totalAmount: number;
  contactName: string; contactPhone: string; contactEmail: string; contactAddress?: string; note?: string;
  participants?: { fullName: string; participantType: string; gender?: string; dateOfBirth?: string; singleRoom?: boolean }[];
}

class ReqError extends Error { status: number; constructor(m: string, s: number) { super(m); this.status = s; } }

async function api<T>(url: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, { ...init, headers: getCurrentUser() ? authHeaders() : { 'Content-Type': 'application/json' } });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json || !json.success) throw new ReqError((json && json.message) || 'Có lỗi xảy ra, vui lòng thử lại.', res.status);
  return json.data as T;
}

function CopyBtn({ text, className, label, children }: { text: string; className: string; label?: string; children?: (copied: boolean) => ReactNode }) {
  const [copied, setCopied] = useState(false);
  return (
    <button type="button" className={cx(className, copied && 'copied')} title="Sao chép" aria-label={label}
      onClick={async () => { await copyText(text); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
      {children ? children(copied) : <i className={copied ? 'bi bi-check2' : 'bi bi-copy'} />}
    </button>
  );
}

type Screen = { kind: 'loading' } | { kind: 'page' } | { kind: 'paid' } | { kind: 'cancelled' } | { kind: 'notfound'; message: ReactNode };

export default function PaymentView() {
  const sp = useSearchParams();
  const code = (sp.get('code') || '').trim();
  const user = useCurrentUser();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [screen, setScreen] = useState<Screen>({ kind: 'loading' });
  const [expired, setExpired] = useState(false);
  const [expiredModal, setExpiredModal] = useState(false);
  const [method, setMethod] = useState('BANK_TRANSFER');
  const [payModal, setPayModal] = useState(false);
  const [vnpayAlert, setVnpayAlert] = useState<string | null>(null);
  const [vnpayBusy, setVnpayBusy] = useState(false);
  const [accTrip, setAccTrip] = useState(false);
  const polling = useRef(false);

  const token = useRef('');
  useEffect(() => {
    // token: trong link từ trang đặt tour / email; lưu sessionStorage để F5 vẫn xem được
    const key = 'payToken:' + code;
    token.current = sp.get('token') || sessionStorage.getItem(key) || '';
    if (token.current) { try { sessionStorage.setItem(key, token.current); } catch { /* bỏ qua */ } }
    try { Object.keys(localStorage).filter(k => k.startsWith('booking:')).forEach(k => localStorage.removeItem(k)); } catch { /* bỏ qua */ }
  }, [code, sp]);

  const showExpired = useCallback(() => {
    polling.current = false;
    setPayModal(false);
    setExpired(true);
    setExpiredModal(true);
  }, []);

  /* ===== Khởi động: đơn ở trạng thái nào thì hiện màn hình đó ===== */
  useEffect(() => {
    if (!code) { setScreen({ kind: 'notfound', message: 'Đường dẫn thanh toán không hợp lệ.' }); return; }
    let alive = true;
    (async () => {
      const tq = (sp.get('token') || sessionStorage.getItem('payToken:' + code)) ? `?token=${encodeURIComponent(sp.get('token') || sessionStorage.getItem('payToken:' + code) || '')}` : '';
      let b: Booking;
      try {
        b = await api<Booking>(`/api/public/bookings/${encodeURIComponent(code)}/payment${tq}`);
      } catch (e) {
        if (!alive) return;
        const st = e instanceof ReqError ? e.status : 0;
        setScreen({
          kind: 'notfound',
          message: st === 404 || st === 401 || st === 403
            ? <>Không tìm thấy đơn <b>{code}</b>, hoặc đường dẫn không hợp lệ.<br />Vui lòng mở lại đường dẫn trong email xác nhận, hoặc đăng nhập đúng tài khoản đã đặt tour.</>
            : (e as Error).message,
        });
        return;
      }
      if (!alive) return;
      document.title = `Thanh toán ${b.bookingCode} - VietTrip`;
      setBooking(b);
      if (b.bookingStatus === 'CANCELLED') return setScreen({ kind: 'cancelled' });
      if (b.paymentStatus === 'PAID' || b.bookingStatus === 'COMPLETED') return setScreen({ kind: 'paid' });
      setScreen({ kind: 'page' });
      if (Date.now() >= parseLocal(b.paymentDeadline).getTime()) return showExpired();
      // VNPAY trả khách về (?vnpay=failed|invalid): BE đã kiểm tra chữ ký + cập nhật đơn
      const r = sp.get('vnpay');
      if (r) {
        setVnpayAlert(r === 'invalid'
          ? 'Không xác thực được kết quả thanh toán VNPAY. Nếu quý khách đã bị trừ tiền, vui lòng gọi hotline ' + HOTLINE + '.'
          : 'Thanh toán VNPAY chưa thành công. Quý khách vui lòng thử lại hoặc chọn phương thức khác.');
        const q = new URLSearchParams(sp.toString());
        q.delete('vnpay');
        history.replaceState(null, '', location.pathname + '?' + q.toString());
      }
      polling.current = true;
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  /* ===== Hỏi trạng thái định kỳ: thấy PAID / CANCELLED thì đổi màn hình ===== */
  const pollOnce = useCallback(async () => {
    if (!polling.current || document.hidden) return;   // tab ẩn thì không hỏi
    try {
      const res = await fetch(`/api/public/bookings/${encodeURIComponent(code)}/payment-status`, { cache: 'no-store' });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json || !json.success) return;
      const s = json.data as { bookingStatus: string; paymentStatus: string };
      setBooking(b => (b ? { ...b, bookingStatus: s.bookingStatus, paymentStatus: s.paymentStatus } : b));
      if (s.paymentStatus === 'PAID') { polling.current = false; setPayModal(false); setScreen({ kind: 'paid' }); }
      else if (s.bookingStatus === 'CANCELLED') { polling.current = false; setPayModal(false); setScreen({ kind: 'cancelled' }); }
    } catch { /* lỗi mạng tạm thời → lần sau hỏi lại */ }
  }, [code]);

  useEffect(() => {
    if (screen.kind !== 'page') return;
    const id = setInterval(pollOnce, POLL_MS);
    const vis = () => { if (!document.hidden) pollOnce(); };
    document.addEventListener('visibilitychange', vis);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', vis); };
  }, [screen.kind, pollOnce]);

  // Không hiện đồng hồ; quá hạn khi đang mở trang → chuyển sang chế độ hết hạn
  useEffect(() => {
    if (screen.kind !== 'page' || expired || !booking) return;
    const deadline = parseLocal(booking.paymentDeadline).getTime();
    const id = setInterval(() => { if (Date.now() >= deadline) showExpired(); }, 15000);
    return () => clearInterval(id);
  }, [screen.kind, expired, booking, showExpired]);

  useEffect(() => { if (screen.kind !== 'loading' && screen.kind !== 'page') window.scrollTo({ top: 0, behavior: 'smooth' }); }, [screen.kind]);

  async function payByVnpay() {
    setVnpayBusy(true);
    setVnpayAlert(null);
    try {
      const res = await fetch(`/api/public/bookings/${encodeURIComponent(code)}/vnpay`, { method: 'POST' });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json || !json.success) throw new Error((json && json.message) || 'Không tạo được giao dịch VNPAY.');
      polling.current = false;
      location.href = json.data.paymentUrl;   // giữ spinner cho tới khi trang VNPAY mở
    } catch (e) {
      setVnpayAlert((e as Error).message);
      setVnpayBusy(false);
    }
  }

  function onSubmit() {
    if (expired) { location.href = '/'; return; }
    if (method === 'VNPAY') return payByVnpay();
    setPayModal(true);
    pollOnce();   // hỏi ngay 1 lần khi mở QR
  }

  /* ===== Hiển thị ===== */
  const homeButtons = (
    <>
      {user && <Link href="/profile#bookings" className="bk-btn">Xem đơn của tôi</Link>}
      <Link href="/" className="bk-btn bk-btn-ghost">Về trang chủ</Link>
    </>
  );
  const state = (kind: 'ok' | 'bad', icon: string, title: string, body: ReactNode, buttons: ReactNode) => (
    <div className="bk-state">
      <i className={`bi ${icon} pm-${kind}`} />
      <h1>{title}</h1>
      {body && <p>{body}</p>}
      <div>{buttons}</div>
    </div>
  );

  const b = booking;
  const deadline = b ? parseLocal(b.paymentDeadline) : null;
  const total = Number(b?.totalAmount) || 0;

  // Điện thoại: thanh "Cần thanh toán" dính đáy, ẩn khi khung thanh toán thật đã hiện trên màn hình
  const [payCardVisible, setPayCardVisible] = useState(false);
  const payIo = useRef<IntersectionObserver | null>(null);
  const payCardRef = useCallback((el: HTMLDivElement | null) => {
    payIo.current?.disconnect();
    if (!el) return;
    payIo.current = new IntersectionObserver(([e]) => setPayCardVisible(e.isIntersecting), { threshold: 0.1 });
    payIo.current.observe(el);
  }, []);
  const paid = b?.paymentStatus === 'PAID' ? total : 0;
  const amount = String(Math.round(total));
  const qrUrl = b ? 'https://qr.sepay.vn/img?' + new URLSearchParams({
    acc: BANK.accountNo, bank: BANK.bankCode, amount,
    des: b.bookingCode,   // CHỈ mã đơn → SePay tách đúng "Mã thanh toán"
    template: 'compact',
  }) : '';
  const bankRow = (label: string, value: string, copy?: string, hl?: boolean) => (
    <div className="pm-bank-row"><span>{label}</span>
      <span className="d-flex align-items-center gap-2 min-w-0"><b className={hl ? 'hl' : ''}>{value}</b>
        {copy && <CopyBtn className="pm-copy" text={copy} label={`Sao chép ${label}`} />}</span></div>
  );

  return (
    <>
      <BodyClass name="booking-page pg-user-payment" />
      <CheckoutHeader step={screen.kind === 'paid' ? 3 : 2} failed={expired} />
      <main className="bk-main">
        <div className="bk-wrap">
          {screen.kind === 'loading' && (
            <div className="row g-4">
              <div className="col-lg-8"><div className="bk-skel" style={{ height: 520 }} /></div>
              <div className="col-lg-4"><div className="bk-skel" style={{ height: 520 }} /></div>
            </div>
          )}
          {screen.kind === 'notfound' && state('bad', 'bi-x-circle', 'Không tìm thấy đơn đặt tour', screen.message, homeButtons)}
          {screen.kind === 'paid' && b && state('ok', 'bi-check-circle-fill', 'Thanh toán thành công',
            <>Đơn <b>{b.bookingCode}</b> đã thanh toán thành công.<br />Nếu cần hỗ trợ, gọi hotline <b>{HOTLINE}</b>. Chúc quý khách có chuyến đi vui vẻ!</>, homeButtons)}
          {screen.kind === 'cancelled' && b && state('bad', 'bi-x-circle', 'Đơn đã bị huỷ',
            <>Đơn <b>{b.bookingCode}</b> đã bị huỷ. Cần hỗ trợ, vui lòng gọi hotline <b>{HOTLINE}</b>.</>,
            <><Link href={`/tour-details?id=${encodeURIComponent(b.tourId)}`} className="bk-btn">Đặt lại tour</Link>{homeButtons}</>)}

          {screen.kind === 'page' && b && deadline && (
            <div className="row g-4">
              <div className="col-lg-8">
                <h1 className="bk-title">Đơn hàng của bạn</h1>
                <p className="bk-sub">Chọn phương thức thanh toán và kiểm tra đơn hàng của bạn</p>

                {!expired && (
                  <section className="bk-card">
                    <h2>Chọn phương thức thanh toán</h2>
                    <div className="pm-deadline">
                      <ul className="mb-0 ps-3">
                        <li className="lbl">Hạn thanh toán: <b>{fmtDT(deadline)}</b><em>Thanh toán khi đặt chỗ</em></li>
                      </ul>
                    </div>
                    {vnpayAlert && (
                      <div className="alert alert-warning d-flex align-items-start gap-2" role="alert">
                        <i className="bi bi-exclamation-triangle-fill mt-1" /><span>{vnpayAlert}</span>
                      </div>
                    )}
                    <div role="radiogroup" aria-label="Phương thức thanh toán">
                      {METHODS.map(m => (
                        <label key={m.key} className="pm-method">
                          <input type="radio" name="pmMethod" value={m.key} checked={method === m.key} onChange={() => setMethod(m.key)} />
                          <span className="txt"><b>{m.name}</b></span>
                        </label>
                      ))}
                    </div>
                  </section>
                )}

                <section className="bk-card">
                  <h2>Thông tin liên lạc</h2>
                  <dl className="pm-kv">
                    <dt>Họ tên</dt><dd>{b.contactName}</dd>
                    <dt>Điện thoại</dt><dd>{b.contactPhone}</dd>
                    <dt>Email</dt><dd>{b.contactEmail}</dd>
                    {b.contactAddress && <><dt>Địa chỉ</dt><dd>{b.contactAddress}</dd></>}
                    {b.note && <><dt>Ghi chú</dt><dd>{b.note}</dd></>}
                  </dl>
                </section>

                <section className="bk-card">
                  <h2>Chi tiết booking</h2>
                  <dl className="pm-kv pm-detail">
                    <dt>Mã đặt chỗ:</dt>
                    <dd><span className="code">{b.bookingCode}</span>{' '}
                      <CopyBtn className="pm-copy-code" text={b.bookingCode}>
                        {c => (c ? <><i className="bi bi-check2 me-1" />Đã chép</> : <><i className="bi bi-copy me-1" />Sao chép</>)}
                      </CopyBtn>
                    </dd>
                    <dt>Ngày tạo:</dt><dd>{fmtDT(parseLocal(b.createdAt))}</dd>
                    <dt>Trị giá booking:</dt><dd>{fmtMoney(total)}</dd>
                    <dt>Số tiền đã thanh toán:</dt><dd>{fmtMoney(paid)}</dd>
                    <dt>Số tiền còn lại:</dt><dd>{fmtMoney(total - paid)}</dd>
                    <dt>Tình trạng:</dt>
                    <dd>{expired ? 'Booking đã tự hủy do quá thời hạn thanh toán' : 'Booking của quý khách đã được xác nhận thành công'}</dd>
                    <dt>Thời hạn thanh toán:</dt>
                    <dd><span className="red">{fmtDT(deadline)}</span> - (Booking sẽ tự động hủy nếu quá thời hạn thanh toán trên)
                      {expired && <span className="pm-expired-note">Đã quá hạn thanh toán.</span>}</dd>
                  </dl>
                </section>

                <section className="bk-card">
                  <h2>Danh sách hành khách</h2>
                  <div className="table-responsive">
                    <table className="pm-pax">
                      <thead><tr><th>#</th><th>Họ tên</th><th>Loại khách</th><th>Giới tính</th><th>Ngày sinh</th><th>Phòng đơn</th></tr></thead>
                      <tbody>
                        {(b.participants || []).map((p, i) => (
                          <tr key={i}>
                            <td>{i + 1}</td><td><b className="fw-medium">{p.fullName}</b></td>
                            <td>{PAX_TYPE[p.participantType] || p.participantType}</td>
                            <td>{p.gender === 'MALE' ? 'Nam' : p.gender === 'FEMALE' ? 'Nữ' : 'Khác'}</td>
                            <td>{vnDate(p.dateOfBirth)}</td>
                            <td>{p.singleRoom && <i className="bi bi-check2 text-success" />}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>

              <aside className="col-lg-4">
                <div className="bk-side">
                  <div className="bk-summary">
                    <h2>Phiếu xác nhận booking</h2>
                    <div className="bk-tour">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <div className="bk-tour-img">{b.thumbnailUrl && <img src={b.thumbnailUrl} alt="" />}</div>
                      <div className="min-w-0">
                        <div className="bk-tour-name">{b.tourName}</div>
                        <div className="bk-tour-code"><i className="bi bi-upc-scan" /><span>{b.scheduleCode || ''}</span></div>
                      </div>
                    </div>
                    <div className={cx('bk-acc', accTrip && 'open')}>
                      <button type="button" className="bk-acc-head" aria-expanded={accTrip} onClick={() => setAccTrip(o => !o)}>
                        <i className="bi bi-signpost-2" />Thông tin chuyến đi<i className="bi bi-chevron-down chev" />
                      </button>
                      <div className="bk-acc-body">
                        {([
                          ['Ngày đi', longDate(b.departureDate)],
                          ['Ngày về', longDate(b.returnDate)],
                          ['Phương tiện', b.transport || 'Đang cập nhật'],
                          ['Số khách', ([[b.totalAdults, 'người lớn'], [b.totalChildren, 'trẻ em'], [b.totalToddlers, 'trẻ nhỏ']] as [number | undefined, string][])
                            .filter(([n]) => (n || 0) > 0).map(([n, l]) => `${n} ${l}`).join(', ')],
                        ] as const).map(([k, v]) => <div key={k} className="bk-line"><span>{k}</span><b>{v}</b></div>)}
                      </div>
                    </div>
                  </div>
                  <div className="bk-total-card" ref={payCardRef}>
                    {!expired && <div className="bk-total"><span>Cần thanh toán</span><strong>{fmtMoney(total)}</strong></div>}
                    <button type="button" className={cx('bk-submit', expired && 'home')} disabled={vnpayBusy} onClick={onSubmit}>
                      {expired ? 'Quay về trang chủ'
                        : vnpayBusy ? <><span className="spinner-border spinner-border-sm me-2" />Đang chuyển sang VNPAY...</>
                        : 'Xác nhận thanh toán'}
                    </button>
                  </div>
                </div>
              </aside>

              {!expired && (
                <div className={cx('bk-mbar', payCardVisible && 'hide')} aria-hidden={payCardVisible}>
                  <div className="bk-mbar-total"><small>Cần thanh toán</small><strong>{fmtMoney(total)}</strong></div>
                  <button type="button" tabIndex={payCardVisible ? -1 : 0} disabled={vnpayBusy} onClick={onSubmit}>
                    {method === 'VNPAY' ? 'Thanh toán VNPAY' : 'Thanh toán'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      <Modal show={expiredModal} onHide={() => setExpiredModal(false)} className="pm-expired" dialogClassName="modal-dialog-centered"
        dialogStyle={{ maxWidth: 520 }} labelledBy="expiredTitle">
        <div className="ico"><i className="bi bi-exclamation-triangle-fill" /></div>
        <h5 id="expiredTitle">Đã quá hạn thanh toán</h5>
        <p>Thời hạn thanh toán đã hết. Quý khách vui lòng quay lại để tìm và đặt lại dịch vụ.</p>
        <div><button type="button" className="bk-btn" onClick={() => setExpiredModal(false)}>Quay lại</button></div>
      </Modal>

      {b && (
        <Modal show={payModal} onHide={() => setPayModal(false)} className="pm-modal" dialogClassName="modal-dialog-centered modal-dialog-scrollable"
          staticBackdrop labelledBy="payModalTitle">
          <div className="modal-header">
            <h5 className="modal-title" id="payModalTitle">Chuyển khoản</h5>
            <button type="button" className="btn-close" aria-label="Đóng" onClick={() => setPayModal(false)} />
          </div>
          <div className="modal-body">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="pm-qr" src={qrUrl} alt={`Mã QR chuyển khoản ${b.bookingCode}`} />
            <div className="mt-3">
              {bankRow('Ngân hàng', BANK.bankName)}
              {bankRow('Số tài khoản', BANK.accountNo, BANK.accountNo)}
              {bankRow('Chủ tài khoản', BANK.accountName)}
              {bankRow('Số tiền', fmtMoney(total), amount, true)}
              {bankRow('Nội dung', b.bookingCode, b.bookingCode, true)}
            </div>
          </div>
          <div className="modal-footer">
            <span className="pm-waiting"><span className="spinner-border spinner-border-sm" />Đang chờ thanh toán...</span>
            <button type="button" className="bk-btn bk-btn-ghost" onClick={() => setPayModal(false)}>Đóng</button>
          </div>
        </Modal>
      )}
    </>
  );
}
