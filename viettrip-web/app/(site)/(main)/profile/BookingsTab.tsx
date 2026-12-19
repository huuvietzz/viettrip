'use client';
/**
 * Đơn đặt tour của khách
 *   GET  /api/users/bookings/my?page&size&bookingStatus&paymentStatus
 *   GET  /api/users/bookings/my/{id}
 *   POST|PUT /api/users/bookings/my/{id}/review   {rating, comment}
 * Phía khách KHÔNG có "Chờ xác nhận / Đã xác nhận": đặt được = đã giữ chỗ.
 */

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import Modal from '@/components/common/Modal';
import { cx, errMsg, fmtMoney } from '@/lib/format';
import { authHeaders, logout } from '@/lib/userAuth';

const BK_PAGE_SIZE = 5;
const HOTLINE = '+84 123 456 789';
const PAX_TYPE: Record<string, string> = { ADULT: 'Người lớn', CHILD: 'Trẻ em', TODDLER: 'Trẻ nhỏ' };
const RATING_TEXT = ['', 'Rất tệ', 'Tệ', 'Bình thường', 'Tốt', 'Tuyệt vời'];
const REVIEW_MAX = 1000;

const FILTERS = [
  { label: 'Tất cả', booking: '', payment: '' },
  { label: 'Chưa thanh toán', booking: 'CONFIRMED', payment: 'PENDING' },
  { label: 'Đã thanh toán', booking: 'CONFIRMED', payment: 'PAID' },
  { label: 'Đã hủy', booking: 'CANCELLED', payment: '' },
  { label: 'Hoàn thành', booking: 'COMPLETED', payment: '' },
];

interface Review { rating: number; comment?: string; createdAt?: string; updatedAt?: string; hidden?: boolean; hiddenReason?: string; adminResponse?: string }
interface Booking {
  bookingId: number; bookingCode: string; bookingDate?: string; createdAt?: string; bookingStatus: string; paymentStatus: string;
  tourId: number; tourName: string; thumbnailUrl?: string; scheduleCode?: string; departureDate?: string; returnDate?: string; transport?: string;
  totalAdults?: number; totalChildren?: number; totalToddlers?: number; totalAmount: number; tempAmount?: number; discountAmount?: number; promotionCode?: string;
  adultPrice?: number; childPrice?: number; toddlerPrice?: number; singleRoomSupplement?: number; singleRoomCount?: number;
  contactName?: string; contactPhone?: string; contactEmail?: string; contactAddress?: string; note?: string;
  participants?: { fullName: string; participantType: string; gender?: string; dateOfBirth?: string; phoneNumber?: string; singleRoom?: boolean }[];
  review?: Review | null;
}

/** Gộp trạng thái đơn + thanh toán thành 1 trạng thái hiển thị */
function viewStatus(b: Booking) {
  if (b.bookingStatus === 'CANCELLED') return { text: 'Đã hủy', cls: 'CANCELLED' };
  if (b.bookingStatus === 'COMPLETED') return { text: 'Hoàn thành', cls: 'COMPLETED' };
  return b.paymentStatus === 'PAID' ? { text: 'Đã thanh toán', cls: 'PAID' } : { text: 'Chưa thanh toán', cls: 'UNPAID' };
}
const StatusBadge = ({ b }: { b: Booking }) => { const v = viewStatus(b); return <span className={`bk-status ${v.cls}`}>{v.text}</span>; };

const vnDate = (s?: string) => (s ? s.slice(0, 10).split('-').reverse().join('/') : '—');
const vnDateTime = (s?: string) => (s ? `${s.slice(11, 16)} ${vnDate(s)}` : '—');
const paxText = (b: Booking) => ([[b.totalAdults, 'người lớn'], [b.totalChildren, 'trẻ em'], [b.totalToddlers, 'trẻ nhỏ']] as [number | undefined, string][])
  .filter(([n]) => (n || 0) > 0).map(([n, l]) => `${n} ${l}`).join(', ') || '—';

function RvStars({ rating, size = '' }: { rating: number; size?: string }) {
  return (
    <span className={`rv-stars ${size}`} aria-label={`${rating} trên 5 sao`}>
      {[1, 2, 3, 4, 5].map(i => <i key={i} className={`bi ${i <= rating ? 'bi-star-fill' : 'bi-star'}`} />)}
    </span>
  );
}

function ReviewView({ r }: { r: Review }) {
  return (
    <>
      {r.hidden && <div className="rv-hidden-note mb-2"><i className="bi bi-eye-slash me-1" />Đánh giá đang bị ẩn khỏi trang tour{r.hiddenReason ? ` · Lý do: ${r.hiddenReason}` : ''}</div>}
      <div className="d-flex align-items-center gap-2 flex-wrap mb-2"><RvStars rating={r.rating} size="lg" /><b>{RATING_TEXT[r.rating]}</b></div>
      <div className="rv-comment">{r.comment || <span className="text-secondary fst-italic">Không có bình luận</span>}</div>
      <div className="text-secondary small mt-2">Gửi lúc {vnDateTime(r.createdAt)}{r.updatedAt ? ` · sửa lúc ${vnDateTime(r.updatedAt)}` : ''}</div>
      {r.adminResponse && (
        <div className="rv-reply"><div className="fw-semibold mb-1"><i className="bi bi-reply me-1" />Phản hồi từ VietTrip</div>{r.adminResponse}</div>
      )}
    </>
  );
}

async function bkApi<T>(url: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, { ...init, headers: authHeaders() });
  if (res.status === 401) { logout(); throw new Error('Phiên đăng nhập đã hết hạn'); }
  const json = await res.json().catch(() => null);
  if (!res.ok || !json || !json.success) {
    throw new Error((json && json.errors?.length && json.errors.join(' • ')) || (json && json.message) || 'Có lỗi xảy ra, vui lòng thử lại.');
  }
  return json.data as T;
}

export default function BookingsTab({ active }: { active: boolean }) {
  const [filter, setFilter] = useState(0);
  const [items, setItems] = useState<Booking[]>([]);
  const [total, setTotal] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [moreErr, setMoreErr] = useState(false);
  const seq = useRef(0);

  const [detail, setDetail] = useState<{ open: boolean; b: Booking | null; err?: string }>({ open: false, b: null });
  const [rv, setRv] = useState<{ open: boolean; bookingId: number | null; mode: 'view' | 'form'; editing: boolean }>({ open: false, bookingId: null, mode: 'form', editing: false });
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState('');
  const [rvErr, setRvErr] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const load = useCallback(async (reset: boolean, current: Booking[] = []) => {
    const s = reset ? ++seq.current : seq.current;   // đổi bộ lọc liên tục → chỉ nhận kết quả lần bấm cuối
    setLoading(true);
    setMoreErr(false);
    if (reset) { setItems([]); setError(null); setLoaded(false); }
    try {
      const f = FILTERS[filter];
      const q = new URLSearchParams({ page: String(Math.floor(current.length / BK_PAGE_SIZE)), size: String(BK_PAGE_SIZE) });
      if (f.booking) q.set('bookingStatus', f.booking);
      if (f.payment) q.set('paymentStatus', f.payment);
      const data = await bkApi<{ content: Booking[]; totalElements?: number; page?: { totalElements: number } }>('/api/users/bookings/my?' + q);
      if (s !== seq.current) return;
      const shown = new Set(current.map(b => b.bookingId));   // đơn mới chen vào → không lặp thẻ
      setItems([...current, ...(data.content || []).filter(b => !shown.has(b.bookingId))]);
      setTotal(data.page ? data.page.totalElements : data.totalElements || 0);
      setLoaded(true);
    } catch (e) {
      if (s !== seq.current) return;
      if (reset) setError(errMsg(e)); else setMoreErr(true);
    } finally {
      if (s === seq.current) setLoading(false);
    }
  }, [filter]);

  // Mỗi lần mở tab / đổi bộ lọc → tải lại
  useEffect(() => { if (active) load(true); }, [active, load]);

  async function openDetail(id: number) {
    setDetail({ open: true, b: null });
    try {
      setDetail({ open: true, b: await bkApi<Booking>(`/api/users/bookings/my/${id}`) });
    } catch (e) {
      setDetail({ open: true, b: null, err: errMsg(e) });
    }
  }

  function openReview(bookingId: number, mode: 'write' | 'view' | 'edit') {
    const b = items.find(x => x.bookingId === bookingId);
    if (!b) return;
    setDetail(d => ({ ...d, open: false }));   // không mở chồng 2 modal
    const r = b.review || null;
    if (mode === 'view' && r) { setRv({ open: true, bookingId, mode: 'view', editing: true }); return; }
    showForm(bookingId, r);
  }
  function showForm(bookingId: number, r: Review | null) {
    setRv({ open: true, bookingId, mode: 'form', editing: !!r });
    setRating(r?.rating || 0);
    setComment(r?.comment || '');
    setRvErr(null);
  }

  async function submitReview() {
    if (sending || !rating || rv.bookingId == null) return;
    setSending(true);
    setRvErr(null);
    try {
      const review = await bkApi<Review>(`/api/users/bookings/my/${rv.bookingId}/review`, {
        method: rv.editing ? 'PUT' : 'POST', body: JSON.stringify({ rating, comment: comment.trim() || null }),
      });
      setItems(list => list.map(x => (x.bookingId === rv.bookingId ? { ...x, review } : x)));
      setRv(s => ({ ...s, open: false }));
    } catch (e) {
      setRvErr(errMsg(e));
    } finally {
      setSending(false);
    }
  }

  const rvBooking = items.find(x => x.bookingId === rv.bookingId);
  const label = filter ? FILTERS[filter].label : '';
  const shownStars = hover || rating;

  const reviewStrip = (b: Booking) => {
    if (b.bookingStatus !== 'COMPLETED') return null;
    return b.review ? (
      <div className="bk-review done">
        <span className="d-flex align-items-center gap-2 flex-wrap">Đánh giá của bạn: <RvStars rating={b.review.rating} /></span>
        <button type="button" className="btn btn-link p-0" onClick={() => openReview(b.bookingId, 'view')}>Xem đánh giá</button>
      </div>
    ) : (
      <div className="bk-review pending">
        <span><i className="bi bi-chat-heart" />Chuyến đi đã kết thúc, chia sẻ cảm nhận của bạn nhé!</span>
        <button type="button" className="btn btn-review" onClick={() => openReview(b.bookingId, 'write')}><i className="bi bi-star-fill me-1" />Đánh giá</button>
      </div>
    );
  };

  const d = detail.b;
  const priceLines = d ? ([
    [`Người lớn × ${d.totalAdults}`, d.adultPrice, d.totalAdults],
    [`Trẻ em × ${d.totalChildren}`, d.childPrice, d.totalChildren],
    [`Trẻ nhỏ × ${d.totalToddlers}`, d.toddlerPrice, d.totalToddlers],
    [`Phụ thu phòng đơn × ${d.singleRoomCount || 0}`, d.singleRoomSupplement, d.singleRoomCount],
  ] as [string, number | undefined, number | undefined][]).filter(([, , n]) => (n || 0) > 0).map(([l, unit, n]) => [l, (Number(unit) || 0) * (n || 0)] as const) : [];
  const dReview = d ? items.find(x => x.bookingId === d.bookingId)?.review ?? d.review : null;

  return (
    <div className="profile-card">
      <div className="fav-head">
        <h5 className="profile-card-title mb-0">Đơn đặt tour</h5>
        <span className="fav-count">{total ? `${total} đơn` : ''}</span>
      </div>
      <div className="bk-filter" role="group" aria-label="Lọc theo trạng thái">
        {FILTERS.map((f, i) => (
          <button key={f.label} type="button" className={cx(i === filter && 'active')} onClick={() => { if (i !== filter) setFilter(i); }}>{f.label}</button>
        ))}
      </div>

      <div>
        {error ? (
          <div className="fav-empty text-danger">{error}<div><button type="button" className="btn btn-sm btn-light" onClick={() => load(true)}>Thử lại</button></div></div>
        ) : !loaded ? (
          <div className="text-center py-4"><div className="spinner-border text-primary" /></div>
        ) : !items.length ? (
          label
            ? <div className="fav-empty"><i className="bi bi-inbox" style={{ color: '#6c757d' }} />Không có đơn nào &quot;{label}&quot;.</div>
            : <div className="fav-empty"><i className="bi bi-journal-text" style={{ color: '#6c757d' }} />Bạn chưa đặt tour nào.
                <div><Link href="/tours" className="btn btn-accent">Khám phá tour</Link></div></div>
        ) : (
          <div className="bk-list">
            {items.map(b => {
              const tourUrl = `/tour-details?id=${b.tourId}`;
              return (
                <div key={b.bookingId} className="bk-item">
                  <div className="bk-item-head">
                    <span>Mã đơn: <b>{b.bookingCode}</b> · Đặt lúc {vnDateTime(b.bookingDate)}</span>
                    <StatusBadge b={b} />
                  </div>
                  <div className="bk-item-body">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <a className="bk-thumb" href={tourUrl} target="_blank" rel="noopener" aria-label={b.tourName}>{b.thumbnailUrl && <img src={b.thumbnailUrl} alt="" loading="lazy" />}</a>
                    <div className="bk-info">
                      <div className="bk-tour"><a href={tourUrl} target="_blank" rel="noopener">{b.tourName}</a></div>
                      <div className="bk-meta">
                        <span><i className="bi bi-calendar3" />{vnDate(b.departureDate)} → {vnDate(b.returnDate)}</span>
                        <span><i className="bi bi-upc-scan" />{b.scheduleCode || ''}</span>
                        <span><i className="bi bi-people" />{paxText(b)}</span>
                      </div>
                    </div>
                  </div>
                  {reviewStrip(b)}
                  <div className="bk-item-foot">
                    <div className="bk-total">Tổng tiền:<b>{fmtMoney(b.totalAmount)}</b></div>
                    <div className="bk-actions">
                      {viewStatus(b).cls === 'UNPAID' && (
                        <Link className="btn btn-pay" href={`/payment?code=${encodeURIComponent(b.bookingCode)}`}><i className="bi bi-credit-card me-1" />Thanh toán ngay</Link>
                      )}
                      {['COMPLETED', 'CANCELLED'].includes(b.bookingStatus) && <a className="btn btn-light" href={tourUrl} target="_blank" rel="noopener">Đặt lại</a>}
                      <button type="button" className="btn btn-accent" onClick={() => openDetail(b.bookingId)}>Xem chi tiết</button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      {loaded && items.length < total && (
        <div className="text-center mt-4">
          <button type="button" className="fav-more" disabled={loading} onClick={() => load(false, items)}>
            {loading ? 'Đang tải...' : moreErr ? 'Tải lỗi, bấm để thử lại' : 'Xem thêm'}
          </button>
        </div>
      )}

      {/* ===== Chi tiết đơn ===== */}
      <Modal show={detail.open} onHide={() => setDetail(x => ({ ...x, open: false }))} className="bk-detail"
        dialogClassName="modal-lg modal-dialog-centered modal-dialog-scrollable" labelledBy="bkDetailTitle">
        <div className="modal-header">
          <h5 className="modal-title fw-semibold" id="bkDetailTitle">{d ? 'Chi tiết đơn ' + d.bookingCode : 'Chi tiết đơn'}</h5>
          <button type="button" className="btn-close" aria-label="Đóng" onClick={() => setDetail(x => ({ ...x, open: false }))} />
        </div>
        <div className="modal-body">
          {detail.err ? <div className="fav-empty text-danger">{detail.err}</div>
            : !d ? <div className="text-center py-5"><div className="spinner-border text-primary" /></div>
            : (
              <>
                <div className="bk-sec">
                  <div className="d-flex justify-content-between align-items-start gap-2 mb-2">
                    <div className="bk-tour mb-0">{d.tourName}</div><StatusBadge b={d} />
                  </div>
                  <dl className="bk-kv mb-0">
                    <dt>Mã đơn</dt><dd><b>{d.bookingCode}</b></dd>
                    <dt>Ngày đặt</dt><dd>{vnDateTime(d.createdAt)}</dd>
                    <dt>Mã khởi hành</dt><dd>{d.scheduleCode || '—'}</dd>
                    <dt>Thời gian</dt><dd>{vnDate(d.departureDate)} → {vnDate(d.returnDate)}</dd>
                    {d.transport && <><dt>Phương tiện</dt><dd>{d.transport}</dd></>}
                    <dt>Số khách</dt><dd>{paxText(d)}</dd>
                  </dl>
                </div>
                <div className="bk-sec">
                  <div className="bk-sec-title">Thông tin liên hệ</div>
                  <dl className="bk-kv mb-0">
                    <dt>Họ tên</dt><dd>{d.contactName}</dd>
                    <dt>Số điện thoại</dt><dd>{d.contactPhone}</dd>
                    <dt>Email</dt><dd>{d.contactEmail}</dd>
                    {d.contactAddress && <><dt>Địa chỉ</dt><dd>{d.contactAddress}</dd></>}
                    {d.note && <><dt>Ghi chú</dt><dd>{d.note}</dd></>}
                  </dl>
                </div>
                <div className="bk-sec">
                  <div className="bk-sec-title">Danh sách hành khách</div>
                  <div className="table-responsive">
                    <table className="table table-sm bk-pax">
                      <thead><tr><th>#</th><th>Họ tên</th><th>Loại khách</th><th>Giới tính</th><th>Ngày sinh</th><th>Điện thoại</th><th>Phòng đơn</th></tr></thead>
                      <tbody>
                        {(d.participants || []).map((p, i) => (
                          <tr key={i}>
                            <td>{i + 1}</td><td>{p.fullName}</td><td>{PAX_TYPE[p.participantType] || p.participantType}</td>
                            <td>{p.gender === 'MALE' ? 'Nam' : p.gender === 'FEMALE' ? 'Nữ' : 'Khác'}</td>
                            <td>{vnDate(p.dateOfBirth)}</td>
                            <td>{p.participantType === 'ADULT' && p.phoneNumber ? p.phoneNumber : '—'}</td>
                            <td>{p.singleRoom && <i className="bi bi-check2 text-success" />}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
                <div className="bk-sec bk-price">
                  <div className="bk-sec-title">Chi tiết giá</div>
                  {priceLines.map(([l, v]) => <div key={l} className="row-line"><span>{l}</span><span>{fmtMoney(v)}</span></div>)}
                  <div className="row-line"><span>Tạm tính</span><span>{fmtMoney(d.tempAmount ?? 0)}</span></div>
                  {Number(d.discountAmount) > 0 && <div className="row-line discount"><span>Mã giảm giá {d.promotionCode || ''}</span><span>− {fmtMoney(d.discountAmount)}</span></div>}
                  <div className="row-line grand"><span>Tổng tiền</span><span>{fmtMoney(d.totalAmount)}</span></div>
                </div>
                {d.bookingStatus === 'COMPLETED' && (
                  dReview ? (
                    <div className="bk-sec">
                      <div className="d-flex justify-content-between align-items-center mb-2">
                        <div className="bk-sec-title mb-0">Đánh giá của bạn</div>
                        <button type="button" className="btn btn-link p-0 rv-edit-link" onClick={() => openReview(d.bookingId, 'edit')}><i className="bi bi-pencil me-1" />Sửa đánh giá</button>
                      </div>
                      <ReviewView r={dReview} />
                    </div>
                  ) : (
                    <div className="bk-sec">
                      <div className="bk-sec-title">Đánh giá chuyến đi</div>
                      <div className="d-flex align-items-center justify-content-between gap-2 flex-wrap">
                        <span className="text-secondary small">Bạn chưa đánh giá chuyến đi này.</span>
                        <button type="button" className="btn btn-review" onClick={() => openReview(d.bookingId, 'write')}><i className="bi bi-star-fill me-1" />Đánh giá ngay</button>
                      </div>
                    </div>
                  )
                )}
              </>
            )}
        </div>
        <div className="modal-footer">
          {d && ['PENDING', 'CONFIRMED'].includes(d.bookingStatus) && (
            <div className="bk-cancel-note me-auto"><i className="bi bi-telephone" />Muốn huỷ đơn, vui lòng gọi hotline{' '}
              <a href={`tel:${HOTLINE.replace(/\s/g, '')}`}>{HOTLINE}</a></div>
          )}
          <button type="button" className="btn btn-light" onClick={() => setDetail(x => ({ ...x, open: false }))}>Đóng</button>
        </div>
      </Modal>

      {/* ===== Viết / xem / sửa đánh giá ===== */}
      <Modal show={rv.open} onHide={() => setRv(s => ({ ...s, open: false }))} dialogClassName="modal-dialog-centered"
        contentClassName="border-0" labelledBy="reviewTitle">
        <div className="modal-header">
          <h5 className="modal-title fw-semibold" id="reviewTitle">
            {rv.mode === 'view' ? 'Đánh giá của bạn' : rv.editing ? 'Sửa đánh giá' : 'Đánh giá chuyến đi'}
          </h5>
          <button type="button" className="btn-close" aria-label="Đóng" onClick={() => setRv(s => ({ ...s, open: false }))} />
        </div>
        <div className="modal-body">
          {rvBooking && (
            <>
              <div className="rv-tour">{rvBooking.tourName}</div>
              <div className="text-secondary small mb-3">Mã đơn {rvBooking.bookingCode} · {vnDate(rvBooking.departureDate)} → {vnDate(rvBooking.returnDate)}</div>
            </>
          )}
          {rv.mode === 'view' && rvBooking?.review ? <ReviewView r={rvBooking.review} /> : (
            <div>
              <div className="text-center mb-3">
                <div className="rv-pick" role="radiogroup" aria-label="Số sao" onMouseLeave={() => setHover(0)}
                  onKeyDown={e => {
                    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
                    e.preventDefault();
                    setRating(r => Math.min(5, Math.max(1, r + (e.key === 'ArrowRight' ? 1 : -1))));
                  }}>
                  {[1, 2, 3, 4, 5].map(n => (
                    <button key={n} type="button" role="radio" aria-checked={n === rating} aria-label={`${n} sao - ${RATING_TEXT[n]}`}
                      className={cx(n <= shownStars && 'on')} onMouseOver={() => setHover(n)} onClick={() => setRating(n)}>
                      <i className={`bi ${n <= shownStars ? 'bi-star-fill' : 'bi-star'}`} />
                    </button>
                  ))}
                </div>
                <div className={cx('rv-pick-text', !shownStars && 'text-secondary')}>{shownStars ? RATING_TEXT[shownStars] : 'Chọn số sao'}</div>
              </div>
              <label className="form-label fw-semibold" htmlFor="reviewComment">Bình luận</label>
              <textarea className="form-control rv-textarea" id="reviewComment" rows={4} maxLength={REVIEW_MAX} value={comment} onChange={e => setComment(e.target.value)} />
              <div className="text-end mt-1 small text-secondary"><span>{comment.length}/{REVIEW_MAX}</span></div>
              {rvErr && <div className="text-danger small mt-2">{rvErr}</div>}
            </div>
          )}
        </div>
        <div className="modal-footer">
          {rv.mode === 'view' ? (
            <>
              <button type="button" className="btn btn-outline-secondary me-auto" onClick={() => rvBooking && showForm(rvBooking.bookingId, rvBooking.review || null)}>
                <i className="bi bi-pencil me-1" />Sửa đánh giá</button>
              <button type="button" className="btn btn-light" onClick={() => setRv(s => ({ ...s, open: false }))}>Đóng</button>
            </>
          ) : (
            <>
              <button type="button" className="btn btn-light" onClick={() => setRv(s => ({ ...s, open: false }))}>{rv.editing ? 'Huỷ' : 'Để sau'}</button>
              <button type="button" className="btn btn-accent" disabled={!rating || sending} onClick={submitReview}>
                {sending ? <><span className="spinner-border spinner-border-sm me-1" />Đang gửi...</> : rv.editing ? 'Lưu thay đổi' : 'Gửi đánh giá'}
              </button>
            </>
          )}
        </div>
      </Modal>
    </div>
  );
}
