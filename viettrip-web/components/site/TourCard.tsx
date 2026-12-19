'use client';
/**
 * Thẻ tour phía khách — dùng chung cho /tours, trang chủ (Tour trọn gói), hồ sơ (yêu thích), chi tiết (tour tương tự).
 * tour = TourCardResponse { tourId, tourCode, thumbnailUrl, tourClass, tourName, departureLocation, duration, basePrice, departureDates[] }
 * Xem chi tiết mở TAB MỚI: trang đang xem giữ nguyên bộ lọc + các tour đã tải + vị trí cuộn.
 */

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Modal from '@/components/common/Modal';
import { TOUR_CLASS_LABELS, removeAccents, durationShort, durationText, fmtMoney, parseIso, shortDate, cx, errMsg } from '@/lib/format';
import { getCurrentUser, useCurrentUser } from '@/lib/userAuth';
import { FavError, loadFavoriteIds, showLoginRequired, toggleFavorite, useFavorites, useLoginModal } from './favorites';
import useScrollNav from './useScrollNav';

export interface DepartureDate { scheduleId: number; departureDate: string; status?: string }
export interface TourCardData {
  tourId: number;
  tourCode?: string;
  thumbnailUrl?: string | null;
  tourClass?: string;
  tourName: string;
  departureLocation?: string;
  duration?: string;
  basePrice?: number;
  departureDates?: DepartureDate[];
}

const NEW_TAB = { target: '_blank', rel: 'noopener' } as const;

/*
 * PHƯƠNG TIỆN (chỉ thẻ ngang): nằm ở từng lịch khởi hành (schedules.transport), TourCardResponse không có
 * → mượn GET /api/public/tours/{tourId}/schedules, mỗi tour gọi 1 lần rồi nhớ lại.
 */
const transportCache = new Map<number, Promise<string[]>>();
function getTransports(tourId: number): Promise<string[]> {
  if (!transportCache.has(tourId)) {
    const p = fetch(`/api/public/tours/${tourId}/schedules`).then(r => r.json()).then(json => {
      if (!json?.success) throw new Error(json?.message || 'Lỗi tải dữ liệu');
      // Các lịch có thể khác phương tiện → gom, bỏ trùng, giữ thứ tự ngày
      const seen = new Map<string, string>();
      (json.data || []).forEach((sc: { transport?: string }) => {
        const v = (sc.transport || '').trim();
        if (v && !seen.has(v.toLowerCase())) seen.set(v.toLowerCase(), v);
      });
      return [...seen.values()];
    }).catch(e => { transportCache.delete(tourId); throw e; });
    transportCache.set(tourId, p);
  }
  return transportCache.get(tourId)!;
}

/** Icon theo chữ admin nhập (ô phương tiện là chữ tự do) */
function transportIcon(text: string) {
  const v = removeAccents(text);
  if (v.includes('bay')) return 'bi-airplane';
  if (v.includes('tau hoa') || v.includes('tau lua')) return 'bi-train-front';
  if (v.includes('thuyen') || v.includes('tau')) return 'bi-water';
  return 'bi-bus-front';
}

function TransportRow({ tourId }: { tourId: number }) {
  const [list, setList] = useState<string[] | null | 'error'>(null);
  useEffect(() => {
    let alive = true;
    getTransports(tourId).then(l => alive && setList(l)).catch(() => alive && setList('error'));
    return () => { alive = false; };
  }, [tourId]);
  const ok = Array.isArray(list) && list.length > 0;
  return (
    <div title={ok ? `Phương tiện: ${(list as string[]).join(', ')}` : ''}>
      <i className={`bi ${ok ? transportIcon((list as string[])[0]) : 'bi-signpost-2'}`} />Phương tiện:{' '}
      {list === null ? <b className="tl-muted-val">Đang tải…</b>
        : list === 'error' ? <b>—</b>
        : ok ? <b>{list.join(', ')}</b> : <b className="tl-muted-val">Đang cập nhật</b>}
    </div>
  );
}

function DateStrip({ url, dates, selectedDate }: { url: string; dates: DepartureDate[]; selectedDate?: string }) {
  const nav = useScrollNav([dates.length]);
  return (
    <div className="tl-dates">
      <button type="button" className={cx('tl-dates-nav prev', nav.atStart && 'is-hidden')} aria-label="Ngày trước" onClick={() => nav.scroll(-1, 0.66)}>
        <i className="bi bi-chevron-left" /></button>
      <div className="tl-dates-track" ref={nav.ref}>
        {dates.map(d => (
          <a key={d.scheduleId ?? d.departureDate} href={`${url}&date=${d.departureDate}`} {...NEW_TAB}
            className={cx('tl-date', d.departureDate === selectedDate && 'active')}
            title={d.status === 'FULL' ? 'Hết chỗ' : 'Khởi hành ' + parseIso(d.departureDate).toLocaleDateString('vi-VN')}>
            {shortDate(d.departureDate)}
          </a>
        ))}
      </div>
      <button type="button" className={cx('tl-dates-nav next', nav.atEnd && 'is-hidden')} aria-label="Ngày sau" onClick={() => nav.scroll(1, 0.66)}>
        <i className="bi bi-chevron-right" /></button>
    </div>
  );
}

const FAV_POP_MS = 4000;

export function FavButton({ tourId }: { tourId: number }) {
  const favs = useFavorites();
  const on = favs.has(tourId);
  const [pop, setPop] = useState<{ error?: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const wrapRef = useRef<HTMLSpanElement>(null);

  const startTimer = () => { clearTimeout(timer.current); timer.current = setTimeout(() => setPop(null), FAV_POP_MS); };
  useEffect(() => {
    if (!pop) return;
    startTimer();
    const outside = (e: MouseEvent) => { if (!wrapRef.current?.contains(e.target as Node)) setPop(null); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setPop(null); };
    document.addEventListener('click', outside);
    document.addEventListener('keydown', esc);
    return () => { clearTimeout(timer.current); document.removeEventListener('click', outside); document.removeEventListener('keydown', esc); };
  }, [pop]);

  async function click() {
    if (!getCurrentUser()) { showLoginRequired(); return; }
    setPop(null);
    try {
      const res = await toggleFavorite(tourId);
      if (res === true) setPop({});   // chỉ báo khi THÊM; bỏ thích thì tim trắng lại là đủ rõ
    } catch (err) {
      const status = err instanceof FavError ? err.status : 0;
      if (status === 401) showLoginRequired();
      else setPop({ error: status === 403 ? 'Tài khoản nhân viên không dùng được chức năng này' : errMsg(err) });
    }
  }

  return (
    <span ref={wrapRef} style={{ display: 'contents' }}>
      <button type="button" className={cx('tl-fav', on && 'is-active')} aria-pressed={on}
        aria-label={`${on ? 'Bỏ khỏi' : 'Thêm vào'} tour yêu thích`} title={on ? 'Bỏ yêu thích' : 'Yêu thích'} onClick={click}>
        <i className={`bi ${on ? 'bi-heart-fill' : 'bi-heart'}`} />
      </button>
      {pop && (
        <div className={cx('tl-fav-pop', pop.error && 'is-error')} role="status"
          onMouseEnter={() => clearTimeout(timer.current)} onMouseLeave={startTimer}>
          {pop.error || <>Đã lưu vào:<Link href="/profile#favorites">Tour yêu thích</Link></>}
        </div>
      )}
    </span>
  );
}

export default function TourCard({ t, view = 'grid', selectedDate = '' }: {
  t: TourCardData; view?: 'grid' | 'list'; selectedDate?: string;
}) {
  const asList = view === 'list';
  const url = `/tour-details?id=${t.tourId}`;
  const dates = t.departureDates || [];
  const datesEl = dates.length
    ? <DateStrip url={url} dates={dates} selectedDate={selectedDate} />
    : <div className="tl-no-date">Liên hệ để nhận lịch khởi hành</div>;
  const classLabel = t.tourClass ? TOUR_CLASS_LABELS[t.tourClass] : '';

  return (
    <article className={cx('tl-card', asList && 'tl-card--list')}>
      <div className="tl-card-img">
        <a href={url} {...NEW_TAB} className="tl-card-img-link" aria-label={t.tourName}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {t.thumbnailUrl && <img src={t.thumbnailUrl} alt={t.tourName} loading="lazy" />}
        </a>
        {classLabel && <span className={`tl-badge ${t.tourClass}`}>{classLabel}</span>}
        <FavButton tourId={t.tourId} />
      </div>
      <div className="tl-card-body">
        <div className="tl-tip tl-tip-wide" data-tip={t.tourName}>
          <h3 className="tl-card-title"><a href={url} {...NEW_TAB}>{t.tourName}</a></h3>
        </div>
        {asList ? (
          <>
            <div className="tl-info">
              <div><i className="bi bi-upc-scan" />Mã tour: <b>{t.tourCode}</b></div>
              <div><i className="bi bi-geo-alt" />Điểm khởi hành: <b>{t.departureLocation}</b></div>
              <div><i className="bi bi-clock" />Thời gian: <b>{durationText(t.duration)}</b></div>
              <TransportRow tourId={t.tourId} />
            </div>
            <div className="tl-info-dates">
              <span className="lbl"><i className="bi bi-calendar3" />Ngày khởi hành:</span>
              {datesEl}
            </div>
          </>
        ) : (
          <>
            <div className="tl-meta">
              <span className="tl-tip" data-tip="Điểm khởi hành">
                <i className="bi bi-geo-alt" /><span className="tl-ellipsis">{t.departureLocation}</span></span>
              <span className="tl-tip tl-tip-right" data-tip={durationText(t.duration)}>
                <i className="bi bi-clock" />{durationShort(t.duration)}</span>
            </div>
            <div className="tl-dates-label">Ngày khởi hành</div>
            {datesEl}
          </>
        )}
        <div className="tl-card-foot">
          <div className="tl-price">
            <small>Giá từ</small>
            <strong>{fmtMoney(t.basePrice)}</strong>
          </div>
          <a href={url} {...NEW_TAB} className="tl-detail-btn">Chi tiết</a>
        </div>
      </div>
    </article>
  );
}

/** Hộp nhắc đăng nhập + tự tải id đã thích. Đặt 1 lần ở layout phía khách. */
export function FavoritesHost() {
  const user = useCurrentUser();
  const [open, setOpen] = useLoginModal();
  useEffect(() => { loadFavoriteIds(); }, [user?.token]);
  return (
    <Modal show={open} onHide={() => setOpen(false)} className="tl-login-modal" dialogClassName="modal-dialog-centered"
      dialogStyle={{ maxWidth: 380 }} labelledBy="loginRequiredTitle">
      <div className="tl-login-icon"><i className="bi bi-heart-fill" /></div>
      <h5 id="loginRequiredTitle">Bạn chưa đăng nhập</h5>
      <p>Vui lòng đăng nhập để lưu tour yêu thích.</p>
      <div className="d-flex justify-content-center gap-2">
        <button type="button" className="btn btn-light" onClick={() => setOpen(false)}>Để sau</button>
        <a href={'/login?redirect=' + encodeURIComponent(typeof window !== 'undefined' ? location.pathname + location.search : '/')}
          className="btn btn-login" onClick={() => setOpen(false)}>Đăng nhập</a>
      </div>
    </Modal>
  );
}
