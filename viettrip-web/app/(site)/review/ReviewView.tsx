'use client';
/**
 * ĐÁNH GIÁ QUA LINK EMAIL — /review?code=BK...&token=...[&rating=5]
 *   GET /api/public/bookings/{code}/review?token=  → chuyến đi + đánh giá đã có
 *   PUT /api/public/bookings/{code}/review?token=  {rating, comment} → tạo / sửa
 * Token bí mật của đơn nằm trong link → khách vãng lai không cần đăng nhập.
 */

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import '@/styles/pages/user-review.css';
import BodyClass from '@/components/common/BodyClass';
import CheckoutHeader from '@/components/site/CheckoutHeader';
import { cx } from '@/lib/format';

const RATING_TEXT = ['', 'Rất tệ', 'Tệ', 'Bình thường', 'Tốt', 'Tuyệt vời'];
const vnDate = (s?: string) => (s ? String(s).slice(0, 10).split('-').reverse().join('/') : '—');
const reviewTime = (s?: string) => (s ? String(s).slice(0, 16).replace('T', ' ') : '');
const Stars = ({ n }: { n: number }) => <>{[1, 2, 3, 4, 5].map(i => <i key={i} className={cx('bi bi-star-fill', i > n && 'off')} />)}</>;

interface Review { rating: number; comment?: string; createdAt?: string; updatedAt?: string; hidden?: boolean; hiddenReason?: string; adminResponse?: string }
interface Ctx {
  bookingStatus: string; tourId: number; tourName: string; thumbnailUrl?: string; reviewerName: string;
  departureDate?: string; returnDate?: string; bookingCode: string; review?: Review | null;
}

class ReqError extends Error { status: number; constructor(m: string, s: number) { super(m); this.status = s; } }

export default function ReviewView() {
  const sp = useSearchParams();
  const code = (sp.get('code') || '').trim();
  const token = (sp.get('token') || '').trim();
  const presetRating = Number(sp.get('rating')) || 0;   // bấm sao trong email → chọn sẵn
  const API = `/api/public/bookings/${encodeURIComponent(code)}/review?token=${encodeURIComponent(token)}`;

  const [ctx, setCtx] = useState<Ctx | null>(null);
  const [state, setState] = useState<{ icon: string; color: string; title: string; body: ReactNode; buttons: ReactNode } | null>(null);
  const [mode, setMode] = useState<'done' | 'form'>('form');
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  async function call<T>(init: RequestInit = {}): Promise<T> {
    const res = await fetch(API, { ...init, headers: { 'Content-Type': 'application/json' } });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json || !json.success) throw new ReqError((json && (json.errors?.join(' • ') || json.message)) || 'Có lỗi xảy ra, vui lòng thử lại.', res.status);
    return json.data as T;
  }

  const homeBtn = <Link href="/" className="rv-btn rv-btn-ghost">Về trang chủ</Link>;

  function showForm(existing?: Review | null, preset = 0) {
    setMode('form');
    setComment(existing?.comment || '');
    setError('');
    setRating(preset || existing?.rating || 0);
  }

  useEffect(() => {
    if (!code || !token) {
      setState({ icon: 'bi-link-45deg', color: '#e0252b', title: 'Đường dẫn không hợp lệ', body: 'Vui lòng mở lại đường dẫn trong email mời đánh giá của VietTrip.', buttons: homeBtn });
      return;
    }
    (async () => {
      let c: Ctx;
      try {
        c = await call<Ctx>();
      } catch (e) {
        setState({
          icon: 'bi-x-circle', color: '#e0252b', title: 'Không tìm thấy chuyến đi', buttons: homeBtn,
          body: e instanceof ReqError && e.status === 404 ? 'Đường dẫn không đúng hoặc đã hết hiệu lực. Vui lòng mở lại đường dẫn trong email.' : (e as Error).message,
        });
        return;
      }
      if (c.bookingStatus !== 'COMPLETED') {
        setState({ icon: 'bi-hourglass-split', color: '#f59e0b', title: 'Chưa thể đánh giá', buttons: homeBtn,
          body: <>Chuyến đi <b>{c.tourName}</b> chưa kết thúc. Quý khách có thể đánh giá sau khi hoàn thành chuyến đi.</> });
        return;
      }
      document.title = `Đánh giá ${c.tourName} - VietTrip`;
      setCtx(c);
      if (c.review && !presetRating) setMode('done');
      else showForm(c.review, presetRating);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, token]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!ctx) return;
    if (!rating) { setError('Vui lòng chọn số sao.'); return; }
    setSending(true);
    try {
      const review = await call<Review>({ method: 'PUT', body: JSON.stringify({ rating, comment: comment.trim() }) });
      setCtx({ ...ctx, review });
      const q = new URLSearchParams(sp.toString());
      q.delete('rating');
      history.replaceState(null, '', location.pathname + '?' + q.toString());
      setState({
        icon: 'bi-check-circle-fill', color: '#16a34a', title: 'Cảm ơn Quý khách đã đánh giá!',
        body: 'Đánh giá của Quý khách giúp VietTrip phục vụ tốt hơn và giúp du khách khác chọn tour phù hợp.',
        buttons: <>
          <Link href={`/tour-details?id=${encodeURIComponent(ctx.tourId)}#sec-reviews`} className="rv-btn">Xem đánh giá trên trang tour</Link>
          <button type="button" className="rv-btn rv-btn-ghost" onClick={() => { setState(null); setMode('done'); }}>Xem lại đánh giá</button>
        </>,
      });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSending(false);
    }
  }

  const r = ctx?.review;
  const shown = hover || rating;

  return (
    <>
      <BodyClass name="review-page pg-user-review" />
      <CheckoutHeader step={3} wrapClass="rv-wrap" showSteps={false} />
      <main className="rv-main">
        <div className="rv-wrap">
          {!ctx && !state && <div className="rv-skel" />}
          {state && (
            <div className="rv-state">
              <i className={`bi ${state.icon}`} style={{ color: state.color }} />
              <h1>{state.title}</h1>
              {state.body && <p>{state.body}</p>}
              <div>{state.buttons}</div>
            </div>
          )}
          {ctx && !state && (
            <div>
              <h1 className="rv-title">Đánh giá chuyến đi</h1>
              <p className="rv-sub">Xin chào <b>{ctx.reviewerName}</b>, cảm ơn Quý khách đã đồng hành cùng VietTrip.</p>
              <section className="rv-card">
                <div className="rv-trip">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <div className="rv-trip-img">{ctx.thumbnailUrl && <img src={ctx.thumbnailUrl} alt="" />}</div>
                  <div className="min-w-0">
                    <Link className="rv-trip-name d-block" href={`/tour-details?id=${encodeURIComponent(ctx.tourId)}`}>{ctx.tourName}</Link>
                    <div className="rv-trip-meta"><i className="bi bi-calendar3 me-1" />{vnDate(ctx.departureDate)} → {vnDate(ctx.returnDate)} · Mã đặt chỗ <b>{ctx.bookingCode}</b></div>
                  </div>
                </div>
              </section>

              {mode === 'done' && r && (
                <section className="rv-card">
                  {r.hidden && (
                    <div className="rv-hidden-note"><i className="bi bi-eye-slash me-1" />Đánh giá đang bị ẩn khỏi trang tour{r.hiddenReason ? ` · Lý do: ${r.hiddenReason}` : ''}</div>
                  )}
                  <div className="d-flex justify-content-between align-items-start gap-3 flex-wrap">
                    <div>
                      <div className="fw-semibold mb-1">Đánh giá của Quý khách</div>
                      <div className="rv-done-stars"><Stars n={r.rating} /></div>
                      <div className="rv-trip-meta">{reviewTime(r.updatedAt || r.createdAt)}{r.updatedAt ? ' (đã sửa)' : ''}</div>
                    </div>
                    <button type="button" className="rv-btn rv-btn-ghost" onClick={() => showForm(r)}><i className="bi bi-pencil me-1" />Sửa đánh giá</button>
                  </div>
                  {r.comment && <p className="rv-done-text">{r.comment}</p>}
                  {r.adminResponse && <div className="rv-reply"><b>Phản Hồi Của VietTrip</b>{r.adminResponse}</div>}
                  <div className="mt-3"><Link href={`/tour-details?id=${encodeURIComponent(ctx.tourId)}#sec-reviews`}>Xem các đánh giá khác của tour <i className="bi bi-arrow-right" /></Link></div>
                </section>
              )}

              {mode === 'form' && (
                <section className="rv-card">
                  <form noValidate onSubmit={onSubmit}>
                    <div className="rv-pick">
                      <div className="fw-semibold mb-2">Quý khách đánh giá chuyến đi này thế nào?</div>
                      <div className="rv-pick-stars" role="radiogroup" aria-label="Số sao" onMouseLeave={() => setHover(0)}>
                        {[1, 2, 3, 4, 5].map(i => (
                          <button key={i} type="button" className={cx('rv-star', i <= shown && 'on')} role="radio" aria-checked={i === rating}
                            aria-label={`${i} sao - ${RATING_TEXT[i]}`} onMouseOver={() => setHover(i)}
                            onClick={() => { setRating(i); setError(''); }}><i className="bi bi-star-fill" /></button>
                        ))}
                      </div>
                      <div className="rv-pick-label">{RATING_TEXT[shown] || ''}</div>
                    </div>
                    <label className="form-label mt-3" htmlFor="rvComment">Nhận xét <span className="text-muted small">(không bắt buộc)</span></label>
                    <textarea className="form-control rv-textarea" id="rvComment" maxLength={1000} value={comment} onChange={e => setComment(e.target.value)} />
                    <div className="d-flex justify-content-between mt-1">
                      <span className="small text-danger">{error}</span>{' '}
                      <span className="rv-count">{comment.length}/1000</span>
                    </div>
                    <div className="d-flex justify-content-end gap-2 mt-3">
                      {r && <button type="button" className="rv-btn rv-btn-ghost" onClick={() => setMode('done')}>Huỷ</button>}
                      <button type="submit" className="rv-btn" disabled={sending}>
                        {sending ? <><span className="spinner-border spinner-border-sm me-2" />Đang gửi...</> : r ? 'Cập nhật đánh giá' : 'Gửi đánh giá'}
                      </button>
                    </div>
                  </form>
                </section>
              )}
            </div>
          )}
        </div>
      </main>
    </>
  );
}
