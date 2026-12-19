'use client';
// Thành phần dùng chung các trang quản trị (phân trang, tiêu đề cột sắp xếp, tiêu đề trang, chọn ảnh...)

import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cx } from '@/lib/format';

/* ---------- Tiêu đề trang + breadcrumb ---------- */
export function PageTitle({ title, crumbs }: { title: string; crumbs: (string | { label: string; href: string })[] }) {
  return (
    <div className="pagetitle">
      <h1>{title}</h1>
      <nav>
        <ol className="breadcrumb">
          <li className="breadcrumb-item"><Link href="/admin">Trang chủ</Link></li>
          {crumbs.map((c, i) => {
            const last = i === crumbs.length - 1;
            return (
              <li key={i} className={cx('breadcrumb-item', last && 'active')}>
                {typeof c === 'string' ? c : <Link href={c.href}>{c.label}</Link>}
              </li>
            );
          })}
        </ol>
      </nav>
    </div>
  );
}

/* ---------- Phân trang (custom-pagination) ---------- */
function pageNumbers(current: number, total: number): (number | '...')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages: (number | '...')[] = [1];
  if (current > 4) pages.push('...');
  for (let i = Math.max(2, current - 1); i <= Math.min(total - 1, current + 1); i++) pages.push(i);
  if (current < total - 3) pages.push('...');
  pages.push(total);
  return pages;
}

export interface PageInfo { totalElements: number; totalPages: number; number: number; size: number }

/** Spring Page: { content, page: {...} } (VIA_DTO) hoặc { content, totalElements, ... } */
export function readPageInfo(data: { page?: PageInfo; totalElements?: number; totalPages?: number; number?: number; size?: number }): PageInfo {
  if (data.page) return data.page;
  return { totalElements: data.totalElements || 0, totalPages: data.totalPages || 0, number: data.number || 0, size: data.size || 10 };
}

export function Pagination({ info, unit, onPage, error }: { info: PageInfo | null; unit: string; onPage: (p: number) => void; error?: boolean }) {
  if (!info || error) {
    return <div className="custom-pagination-wrapper"><div className="pagination-info">—</div><ul className="custom-pagination" /></div>;
  }
  const { totalElements: total, totalPages, number: idx, size } = info;
  const start = total === 0 ? 0 : idx * size + 1;
  const end = Math.min((idx + 1) * size, total);
  const btn = (key: string, label: ReactNode, page: number, extra = '') => (
    <li key={key} className="page-item">
      <button type="button" className={cx('page-btn', extra)} onClick={extra ? undefined : () => onPage(page)}>{label}</button>
    </li>
  );
  return (
    <div className="custom-pagination-wrapper">
      <div className="pagination-info">
        {total === 0 ? 'Không có mục nào' : <>Hiển thị <span>{start}–{end}</span> trong tổng số <span>{total}</span> {unit}</>}
      </div>
      <ul className="custom-pagination">
        {totalPages > 1 && <>
          {btn('prev', <i className="bi bi-chevron-left" />, idx - 1, idx === 0 ? 'disabled' : '')}
          {pageNumbers(idx + 1, totalPages).map((p, i) => (p === '...'
            ? btn('e' + i, '…', -1, 'ellipsis')
            : btn('p' + p, String(p), p - 1, p === idx + 1 ? 'active' : '')))}
          {btn('next', <i className="bi bi-chevron-right" />, idx + 1, idx === totalPages - 1 ? 'disabled' : '')}
        </>}
      </ul>
    </div>
  );
}

/* ---------- Sắp xếp theo cột ---------- */
export interface SortState { col: string; asc: boolean; user: boolean }

/** Bấm cùng cột → đổi chiều; bấm cột khác (hoặc lần đầu) → chuyển sang cột đó, tăng dần */
export function nextSort(s: SortState, col: string): SortState {
  if (s.user && s.col === col) return { ...s, asc: !s.asc };
  return { col, asc: true, user: true };
}

export function SortTh({ col, sort, onSort, children, className, style }: {
  col: string; sort: SortState; onSort: (col: string) => void; children: ReactNode; className?: string; style?: React.CSSProperties;
}) {
  const active = sort.user && sort.col === col;
  return (
    <th className={className} style={style} aria-sort={active ? (sort.asc ? 'ascending' : 'descending') : 'none'}>
      <button type="button" className={cx('sort-btn', active && 'sort-active')} data-sort={col} onClick={() => onSort(col)}>
        {children}{' '}
        <i className={cx('bi sort-icon', active ? (sort.asc ? 'bi-arrow-up-short' : 'bi-arrow-down-short') : 'bi-arrow-down-up')} />
      </button>
    </th>
  );
}

/* ---------- Khung chờ đè lên bảng ---------- */
export function TableLoading({ show }: { show: boolean }) {
  return (
    <div id="tableLoadingOverlay" className={cx(show && 'show')}>
      <div className="spinner-border text-primary" role="status"><span className="visually-hidden">Đang tải...</span></div>
    </div>
  );
}

/* ---------- Ô tìm kiếm có debounce ---------- */
export function useDebounced<T>(value: T, ms = 400): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/* ---------- Chọn 1 ảnh (danh mục, điểm đến) ---------- */
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export interface ImageState { file: File | null; removed: boolean; original: string | null }

export function ImagePicker({ state, onChange, maxMB = 5, error, setError, alt = 'Ảnh' }: {
  state: ImageState; onChange: (s: ImageState) => void; maxMB?: number; error: string | null; setError: (e: string | null) => void; alt?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => {
    if (!state.file) { setPreview(null); return; }
    const u = URL.createObjectURL(state.file);
    setPreview(u);
    return () => URL.revokeObjectURL(u);
  }, [state.file]);
  const url = preview || (state.removed ? null : state.original);
  const pick = () => inputRef.current?.click();

  return (
    <>
      <div className="image-picker" id="imagePicker" role="button" tabIndex={0} title="Chọn ảnh" onClick={pick}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {url ? <img id="imagePreview" src={url} alt={alt} /> : (
          <div className="placeholder-text" id="imagePlaceholder">
            <i className="bi bi-image" />Bấm để chọn ảnh<br /><small>JPG, PNG, WEBP · tối đa {maxMB}MB</small>
          </div>
        )}
      </div>
      <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" hidden
        onChange={e => {
          const f = e.target.files?.[0];
          e.target.value = '';
          setError(null);
          if (!f) return;
          if (!IMAGE_TYPES.includes(f.type)) return setError('Chỉ chấp nhận ảnh JPG, PNG hoặc WEBP.');
          if (f.size > maxMB * 1024 * 1024) return setError(`Ảnh không được vượt quá ${maxMB}MB.`);
          onChange({ ...state, file: f, removed: false });   // chọn ảnh mới thì không còn là "bỏ ảnh"
        }} />
      <div className="d-flex gap-2 mt-2">
        <button type="button" className="btn btn-sm btn-outline-primary" onClick={pick}><i className="bi bi-upload me-1" />Chọn ảnh</button>
        {url && (
          <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => onChange({ ...state, file: null, removed: !!state.original })}>
            <i className="bi bi-trash me-1" />Xóa ảnh
          </button>
        )}
      </div>
      {error && <div className="small text-danger mt-1">{error}</div>}
    </>
  );
}

/** Giống SlugUtils.toSlug ở backend: "Tour Hạ Long" → "tour-ha-long" */
export function toSlug(text: string) {
  return (text || '').trim()
    .replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .normalize('NFD').replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Danh sách lỗi của ApiResponse → 1 câu */
export function apiErrorText(e: unknown, fallback: string) {
  const err = e as { body?: { errors?: string[] }; message?: string };
  if (err?.body?.errors && Array.isArray(err.body.errors) && err.body.errors.length) return err.body.errors.join(' • ');
  const m = err?.message;
  if (!m) return fallback;
  return m === 'Failed to fetch' ? 'Không kết nối được tới máy chủ.' : m;
}

/* ---------- Menu 3 chấm của từng dòng (đặt position: fixed → không bị bảng cuộn ngang cắt mất) ---------- */
export interface MenuItem { icon: string; label: ReactNode; onClick: () => void; className?: string; divider?: false; hidden?: boolean; disabled?: boolean }
export type MenuEntry = MenuItem | { divider: true; hidden?: boolean };

export function ActionMenu({ items, label = 'Hành động', btnClassName = 'btn btn-action-menu', icon = 'bi-three-dots-vertical' }: {
  items: MenuEntry[]; label?: string; btnClassName?: string; icon?: string;
}) {
  const [pos, setPos] = useState<{ top: number; right: number; up: boolean } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (!pos) return;
    const close = (e: Event) => {
      if (e.type === 'mousedown' && (btnRef.current?.contains(e.target as Node) || menuRef.current?.contains(e.target as Node))) return;
      setPos(null);
    };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setPos(null); };
    document.addEventListener('mousedown', close);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
      document.removeEventListener('keydown', esc);
    };
  }, [pos]);

  // Không đủ chỗ phía dưới → mở lên trên
  useEffect(() => {
    if (!pos || pos.up || !menuRef.current || !btnRef.current) return;
    const m = menuRef.current.getBoundingClientRect();
    if (m.bottom > window.innerHeight - 8) {
      const r = btnRef.current.getBoundingClientRect();
      setPos({ ...pos, top: r.top - m.height - 4, up: true });
    }
  }, [pos]);

  function toggle() {
    if (pos) { setPos(null); return; }
    const r = btnRef.current!.getBoundingClientRect();
    setPos({ top: r.bottom + 4, right: window.innerWidth - r.right, up: false });
  }

  const shown = items.filter(i => !i.hidden);
  return (
    <div className="dropdown">
      <button ref={btnRef} type="button" className={cx(btnClassName, pos && 'show')} aria-expanded={!!pos} title={label} aria-label={label} onClick={toggle}>
        <i className={`bi ${icon}`} />
      </button>
      {pos && typeof document !== 'undefined' && createPortal(
        <ul ref={menuRef} className="dropdown-menu dropdown-menu-end action-menu show"
          style={{ position: 'fixed', top: pos.top, right: pos.right, left: 'auto', zIndex: 1060, margin: 0 }}>
          {shown.map((it, i) => ('divider' in it && it.divider
            ? <li key={i}><hr className="dropdown-divider" /></li>
            : (
              <li key={i}>
                <button type="button" className={cx('dropdown-item', (it as MenuItem).className)} disabled={(it as MenuItem).disabled}
                  onClick={() => { setPos(null); (it as MenuItem).onClick(); }}>
                  <i className={`bi ${(it as MenuItem).icon}`} />{(it as MenuItem).label}
                </button>
              </li>
            )))}
        </ul>,
        document.body,
      )}
    </div>
  );
}

/* ---------- Thanh "Bộ lọc đang kích hoạt" + nút phễu ---------- */
export interface Chip { key: string; label: string; text: string }

export function FilterButton({ count, onClick }: { count: number; onClick: () => void }) {
  return (
    <button type="button" className="btn btn-sm btn-outline-secondary btn-filter" title="Bộ lọc" aria-label="Mở bộ lọc" onClick={onClick}>
      <i className="bi bi-funnel" />{' '}
      {count > 0 && <span className="badge bg-primary filter-count">{count}</span>}
    </button>
  );
}

export function ActiveFilterBar({ chips, onRemove, onClear }: { chips: Chip[]; onRemove: (key: string) => void; onClear: () => void }) {
  if (!chips.length) return null;
  return (
    <div className="active-filter-bar">
      <span>Bộ lọc đang kích hoạt</span>{' '}
      <span className="d-flex flex-wrap gap-2">
        {chips.map(c => (
          <span key={c.key} className="filter-chip">{c.label}: {c.text}
            <button type="button" title="Bỏ bộ lọc này" aria-label={`Bỏ bộ lọc ${c.label}`} onClick={() => onRemove(c.key)}><i className="bi bi-x" /></button>
          </span>
        ))}
      </span>
      <button type="button" className="btn-clear-all" title="Xoá tất cả bộ lọc" onClick={onClear}><i className="bi bi-x-lg" /></button>
    </div>
  );
}

/* ---------- Ô chọn có tìm kiếm không dấu (thay Choices.js) ---------- */
export interface Opt { value: string; label: string }

function noAccent(s: string) {
  return String(s || '').replace(/đ/g, 'd').replace(/Đ/g, 'D').normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase();
}

export function SearchSelect({ id, value, options, onChange, placeholder = 'Tất cả', allowClear = true, disabled, invalid, multiple }: {
  id?: string; value: string | string[]; options: Opt[]; onChange: (v: string | string[]) => void;
  placeholder?: string; allowClear?: boolean; disabled?: boolean; invalid?: boolean; multiple?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [hi, setHi] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const values = Array.isArray(value) ? value : value ? [value] : [];

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    setTimeout(() => inputRef.current?.focus(), 0);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const nq = noAccent(q.trim());
  const shown = options.filter(o => o.value !== '' && (!nq || noAccent(o.label).includes(nq)) && !(multiple && values.includes(o.value)));

  function pick(v: string) {
    if (multiple) { onChange([...values, v]); setQ(''); }
    else { onChange(v); setOpen(false); setQ(''); }
  }
  const labelOf = (v: string) => options.find(o => o.value === v)?.label ?? v;

  return (
    <div ref={ref} className={cx('ss-wrap position-relative', disabled && 'opacity-75')}>
      <div id={id} role="combobox" aria-expanded={open} tabIndex={disabled ? -1 : 0}
        className={cx('form-select d-flex flex-wrap align-items-center gap-1', invalid && 'is-invalid')}
        style={{ minHeight: 38, cursor: disabled ? 'default' : 'pointer', background: disabled ? '#e9ecef' : undefined }}
        onClick={() => { if (!disabled) setOpen(o => !o); }}
        onKeyDown={e => { if (!disabled && (e.key === 'Enter' || e.key === 'ArrowDown')) { e.preventDefault(); setOpen(true); } }}>
        {multiple ? (
          values.length ? values.map(v => (
            <span key={v} className="badge rounded-pill text-bg-primary d-inline-flex align-items-center" style={{ fontWeight: 500 }}>
              {labelOf(v)}
              {!disabled && (
                <button type="button" className="btn btn-sm p-0 ms-1 text-white lh-1" aria-label="Bỏ"
                  onClick={e => { e.stopPropagation(); onChange(values.filter(x => x !== v)); }}>×</button>
              )}
            </span>
          )) : <span className="text-muted">{placeholder}</span>
        ) : (
          <span className={cx('text-truncate', !values.length && 'text-muted')} style={{ flex: 1, minWidth: 0 }}>{values.length ? labelOf(values[0]) : placeholder}</span>
        )}
        {!multiple && allowClear && values.length > 0 && !disabled && (
          <button type="button" className="btn btn-sm p-0 ms-auto me-2 text-muted lh-1" aria-label="Bỏ lựa chọn"
            onClick={e => { e.stopPropagation(); onChange(''); }}>×</button>
        )}
      </div>
      {open && (
        <div className="dropdown-menu show w-100 p-2 shadow-sm" style={{ maxHeight: 300, overflow: 'hidden', display: 'flex', flexDirection: 'column', zIndex: 1070 }}>
          <input ref={inputRef} type="text" className="form-control form-control-sm mb-2" placeholder="Bắt đầu gõ để tìm kiếm..."
            value={q} onChange={e => { setQ(e.target.value); setHi(0); }}
            onKeyDown={e => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setHi(h => Math.min(h + 1, shown.length - 1)); }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setHi(h => Math.max(h - 1, 0)); }
              else if (e.key === 'Enter') { e.preventDefault(); if (shown[hi]) pick(shown[hi].value); }
              else if (e.key === 'Escape') setOpen(false);
            }} />
          <div style={{ overflowY: 'auto' }}>
            {shown.length ? shown.slice(0, 200).map((o, i) => (
              <button key={o.value} type="button" className={cx('dropdown-item rounded', i === hi && 'active', values.includes(o.value) && 'fw-semibold')}
                onMouseEnter={() => setHi(i)} onClick={() => pick(o.value)}>{o.label}</button>
            )) : <div className="text-muted small px-2 py-1">{options.length ? 'Không tìm thấy kết quả' : 'Không có lựa chọn'}</div>}
          </div>
        </div>
      )}
    </div>
  );
}

/** Ô tiền: hiển thị "1.500.000", giá trị là chuỗi chữ số */
export function MoneyInput({ value, onChange, className = 'form-control', ...rest }: {
  value: string; onChange: (digits: string) => void; className?: string;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  return (
    <input {...rest} type="text" inputMode="numeric" autoComplete="off" className={className}
      value={value ? String(value).replace(/\B(?=(\d{3})+(?!\d))/g, '.') : ''}
      onChange={e => onChange(e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 15))} />
  );
}
