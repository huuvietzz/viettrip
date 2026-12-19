'use client';
/**
 * Ô chọn của thanh tìm kiếm — dùng chung cho /tours và trang chủ (thay assets/js/search-controls.js)
 *   <BarSelect>    combobox bo tròn xổ xuống (có ô tìm không dấu, ảnh tròn từng lựa chọn)
 *   <DatePickerDD> lịch chọn "Ngày đi" (chỉ từ ngày mai), giá trị "yyyy-mm-dd"
 * Mở ô này thì các ô khác đóng; bấm ra ngoài / Esc → đóng.
 */

import { forwardRef, useEffect, useId, useImperativeHandle, useRef, useState, type ReactNode } from 'react';
import { cx, parseIso, removeAccents, toIso } from '@/lib/format';

export interface DDHandle { open: () => void; close: () => void }
export interface BarOption { value: string; label: string; img?: string | null }

const OPEN_EVENT = 'tl-dd:open';

/** Trạng thái mở/đóng dùng chung: chỉ 1 ô mở tại 1 thời điểm */
export function useDD(onOpen?: () => void) {
  const id = useId();
  const [open, setOpenState] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const onOpenRef = useRef(onOpen);
  onOpenRef.current = onOpen;

  const setOpen = (v: boolean) => {
    if (v) { document.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: id })); onOpenRef.current?.(); }
    setOpenState(v);
  };

  useEffect(() => {
    const other = (e: Event) => { if ((e as CustomEvent).detail !== id) setOpenState(false); };
    document.addEventListener(OPEN_EVENT, other);
    return () => document.removeEventListener(OPEN_EVENT, other);
  }, [id]);

  useEffect(() => {
    if (!open) return;
    // composedPath: phần tử vừa bấm có thể đã bị vẽ lại (đổi tháng) và rời khỏi trang
    const outside = (e: MouseEvent) => { if (!e.composedPath().includes(rootRef.current as EventTarget)) setOpenState(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpenState(false); };
    document.addEventListener('click', outside);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('click', outside); document.removeEventListener('keydown', esc); };
  }, [open]);

  return { id, open, setOpen, rootRef };
}

function OptionThumb({ o }: { o: BarOption }) {
  const [broken, setBroken] = useState(false);
  if (o.value === '' || o.value === '__multi') return <span className="tl-dd-thumb"><i className="bi bi-globe-asia-australia" /></span>;
  // eslint-disable-next-line @next/next/no-img-element
  if (o.img && !broken) return <img className="tl-dd-thumb" src={o.img} alt="" loading="lazy" onError={() => setBroken(true)} />;
  return <span className="tl-dd-thumb"><i className="bi bi-geo-alt" /></span>;
}

interface BarSelectProps {
  id: string;
  value: string;
  options: BarOption[];
  onChange: (v: string) => void;
  search?: boolean;
  images?: boolean;
  heading?: string;
  /** Nhãn hiển thị khi value không khớp lựa chọn nào (vd "Nhiều điểm đến") */
  fallbackLabel?: string;
}

export const BarSelect = forwardRef<DDHandle, BarSelectProps>(function BarSelect(
  { id, value, options, onChange, search, images, heading, fallbackLabel = '' }, ref) {
  const [q, setQ] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const dd = useDD(() => setQ(''));
  useImperativeHandle(ref, () => ({ open: () => dd.setOpen(true), close: () => dd.setOpen(false) }));

  useEffect(() => {
    if (!dd.open) return;
    const t = setTimeout(() => (searchRef.current || listRef.current?.querySelector<HTMLElement>('li.active'))?.focus(), 0);
    return () => clearTimeout(t);
  }, [dd.open]);

  const nq = removeAccents(q.trim());
  const shown = options.filter(o => !nq || removeAccents(o.label).includes(nq));
  const label = options.find(o => o.value === value)?.label ?? fallbackLabel;

  function pick(v: string) {
    onChange(v);
    dd.setOpen(false);
    toggleRef.current?.focus();
  }

  return (
    <div ref={dd.rootRef} className={cx('tl-dd tl-dd--bar', images && 'tl-dd--images', dd.open && 'open')}>
      <button ref={toggleRef} type="button" className="tl-dd-toggle" id={`${id}Btn`} aria-haspopup="listbox" aria-expanded={dd.open}
        onClick={() => dd.setOpen(!dd.open)}>
        <span className="tl-dd-label">{label}</span><i className="bi bi-chevron-down" />
      </button>
      <div className="tl-dd-menu">
        {search && (
          <label className="tl-dd-search">
            <i className="bi bi-search" />
            <input ref={searchRef} type="text" placeholder="Tìm kiếm" autoComplete="off" value={q} onChange={e => setQ(e.target.value)}
              onKeyDown={e => { if (e.key === 'ArrowDown') { e.preventDefault(); listRef.current?.querySelector<HTMLElement>('li')?.focus(); } }} />
          </label>
        )}
        {heading && <div className="tl-dd-heading">{heading}</div>}
        {dd.open && (
          <ul role="listbox" ref={listRef}>
            {shown.length ? shown.map(o => (
              <li key={o.value} role="option" tabIndex={0} className={o.value === value ? 'active' : ''} aria-selected={o.value === value}
                onClick={() => pick(o.value)}
                onKeyDown={e => {
                  const li = e.currentTarget;
                  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(o.value); }
                  if (e.key === 'ArrowDown') { e.preventDefault(); (li.nextElementSibling as HTMLElement)?.focus(); }
                  if (e.key === 'ArrowUp') { e.preventDefault(); ((li.previousElementSibling as HTMLElement) || searchRef.current)?.focus(); }
                }}>
                {images && <OptionThumb o={o} />}<span>{o.label}</span>
              </li>
            )) : <div className="tl-dd-empty">Không tìm thấy</div>}
          </ul>
        )}
      </div>
    </div>
  );
});

interface DateProps {
  value: string;
  onChange: (v: string) => void;
  /** class thêm cho khung (vd tl-dd--bar) */
  className?: string;
  /** Nội dung nút mở; mặc định nhãn dd/mm/yyyy */
  renderToggle?: (label: ReactNode, placeholder: boolean) => ReactNode;
  toggleClassName?: string;
  id?: string;
}

const WEEKDAYS = ['Th 2', 'Th 3', 'Th 4', 'Th 5', 'Th 6', 'Th 7', 'CN'];

export const DatePickerDD = forwardRef<DDHandle, DateProps>(function DatePickerDD(
  { value, onChange, className = 'tl-dd--bar', renderToggle, toggleClassName = 'tl-dd-toggle', id }, ref) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const todayIso = toIso(today);
  const tomorrow = new Date(today); tomorrow.setDate(tomorrow.getDate() + 1);
  const minIso = toIso(tomorrow);   // chỉ chọn từ ngày mai (BE yêu cầu ngày đi sau hôm nay)
  const [month, setMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));

  // Mở lịch → nhảy tới tháng của ngày đang chọn (chưa chọn thì tháng hiện tại)
  const dd = useDD(() => {
    const base = value ? parseIso(value) : today;
    setMonth(new Date(base.getFullYear(), base.getMonth(), 1));
  });
  useImperativeHandle(ref, () => ({ open: () => dd.setOpen(true), close: () => dd.setOpen(false) }));

  const y = month.getFullYear(), m = month.getMonth();
  const label = value ? parseIso(value).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }) : 'dd/mm/yyyy';
  const lead = (new Date(y, m, 1).getDay() + 6) % 7;   // ô trống trước ngày 1 (T2 là cột đầu)
  const days = new Date(y, m + 1, 0).getDate();

  function pick(v: string) { onChange(v); dd.setOpen(false); }

  return (
    <div ref={dd.rootRef} className={cx('tl-dd tl-dd--date', className, dd.open && 'open')}>
      <button type="button" className={toggleClassName} id={id} aria-haspopup="dialog" aria-expanded={dd.open} onClick={() => dd.setOpen(!dd.open)}>
        {renderToggle
          ? renderToggle(label, !value)
          : <span className={cx('tl-dd-label', !value && 'is-placeholder')}>{label}</span>}
      </button>
      <div className="tl-dd-menu tl-dp" role="dialog" aria-label="Chọn ngày đi">
        <div className="tl-dp-head">
          <button type="button" className="tl-dp-nav" aria-label="Tháng trước" disabled={y === today.getFullYear() && m === today.getMonth()}
            onClick={() => setMonth(new Date(y, m - 1, 1))}><i className="bi bi-chevron-left" /></button>
          <div className="tl-dp-title">Tháng {m + 1} - {y}</div>
          <button type="button" className="tl-dp-nav" aria-label="Tháng sau" onClick={() => setMonth(new Date(y, m + 1, 1))}>
            <i className="bi bi-chevron-right" /></button>
        </div>
        <div className="tl-dp-grid">
          {WEEKDAYS.map((w, i) => <div key={w} className={cx('tl-dp-wd', i === 6 && 'sun')}>{w}</div>)}
          {Array.from({ length: lead }, (_, i) => <div key={'e' + i} />)}
          {Array.from({ length: days }, (_, i) => {
            const d = i + 1;
            const iso = toIso(new Date(y, m, d));
            return (
              <button key={iso} type="button" disabled={iso < minIso} aria-label={`${d}/${m + 1}/${y}`} aria-pressed={iso === value || undefined}
                className={cx('tl-dp-day', new Date(y, m, d).getDay() === 0 && 'sun', iso === todayIso && 'today', iso === value && 'selected')}
                onClick={() => pick(iso)}>{d}</button>
            );
          })}
        </div>
        <div className="tl-dp-foot"><button type="button" className="tl-link-btn" onClick={() => pick('')}>Xoá ngày đã chọn</button></div>
      </div>
    </div>
  );
});
