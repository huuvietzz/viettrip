'use client';
/**
 * Hộp nhập thông tin TẤT CẢ hành khách.
 * Ô ngày sinh tự làm: gõ dd / mm / yyyy hoặc bấm lịch → bảng 3 cột (ngày | tháng | năm).
 */

import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import Modal from '@/components/common/Modal';
import { cx, fmtMoney, toIso } from '@/lib/format';
import { PHONE_RE, TYPES, ageAt, dobRange, typeOf, vnDate, type Pax, type PaxKey, type Schedule } from './shared';

interface Draft { key: PaxKey; index: number; fullName: string; d: string; m: string; y: string; gender: 'MALE' | 'FEMALE'; phone: string; singleRoom: boolean }
type Errors = Record<string, { name?: boolean; dob?: string; phone?: boolean }>;

const pad2 = (n: number | string) => String(n).padStart(2, '0');
const daysIn = (y: number, m: number) => new Date(y || 2000, m || 1, 0).getDate();   // chưa chọn năm → năm nhuận
const idOf = (d: { key: string; index: number }) => `${d.key}-${d.index}`;

/** Ghép 3 ô → yyyy-mm-dd; ngày không tồn tại (31/02...) → rỗng */
function dobIso(d: Draft) {
  const dd = Number(d.d), mm = Number(d.m), yy = Number(d.y);
  const ok = d.y.length === 4 && mm >= 1 && mm <= 12 && dd >= 1 && dd <= daysIn(yy, mm);
  return ok ? `${yy}-${pad2(mm)}-${pad2(dd)}` : '';
}

function DobField({ id, draft, range, invalid, open, setOpen, update }: {
  id: string; draft: Draft; range: { min: string; max: string }; invalid: boolean;
  open: boolean; setOpen: (v: boolean) => void; update: (p: Partial<Draft>) => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const segRefs = { d: useRef<HTMLInputElement>(null), m: useRef<HTMLInputElement>(null), y: useRef<HTMLInputElement>(null) };
  const colRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [pos, setPos] = useState<{ top: number; left: number; h: number } | null>(null);

  // Lịch (position: fixed) sát dưới ô; thấp hơn đáy màn hình thì rút ngắn cột cho vừa
  const place = () => {
    const r = boxRef.current?.getBoundingClientRect();
    if (!r) return;
    const top = r.bottom + 6;
    setPos({ top, left: r.left, h: Math.max(160, Math.min(280, window.innerHeight - top - 12)) });
  };
  useLayoutEffect(() => {
    if (!open) return;
    place();
    // cuộn từng cột tới giá trị đang chọn
    requestAnimationFrame(() => colRefs.current.forEach(col => {
      const on = col?.querySelector<HTMLElement>('.on');
      if (col) col.scrollTop = on ? on.offsetTop - col.clientHeight / 2 + on.offsetHeight / 2 : 0;
    }));
    const body = boxRef.current?.closest('.modal-body');
    body?.addEventListener('scroll', place);
    window.addEventListener('resize', place);
    return () => { body?.removeEventListener('scroll', place); window.removeEventListener('resize', place); };
  }, [open]);

  const dd = Number(draft.d), mm = Number(draft.m), yy = Number(draft.y);
  const minY = Number(range.min.slice(0, 4)), maxY = Number(range.max.slice(0, 4));
  const days = daysIn(draft.y.length === 4 ? yy : 0, mm);

  function pick(col: 'd' | 'm' | 'y', v: number) {
    const next = { d: draft.d, m: draft.m, y: draft.y, [col]: col === 'y' ? String(v) : pad2(v) };
    if (next.d && next.m) {
      const max = daysIn(next.y.length === 4 ? Number(next.y) : 0, Number(next.m));
      if (Number(next.d) > max) next.d = pad2(max);
    }
    update(next);
    if (next.d && next.m && next.y.length === 4) setOpen(false);   // chọn đủ → đóng
  }

  const seg = (k: 'd' | 'm' | 'y', max: number, ph: string, label: string, next?: 'm' | 'y', prev?: 'd' | 'm') => (
    <input ref={segRefs[k]} className={`bk-dob-seg ${k}`} id={k === 'd' ? `${id}-dd` : undefined} inputMode="numeric" maxLength={max}
      placeholder={ph} aria-label={label} autoComplete="off" value={draft[k]}
      onClick={() => setOpen(true)}
      onChange={e => {
        const v = e.target.value.replace(/\D/g, '');
        update({ [k]: v });
        if (v.length === max && next) segRefs[next].current?.focus();
      }}
      onKeyDown={e => {
        if (e.key === '/') { e.preventDefault(); if (next) segRefs[next].current?.focus(); }
        else if (e.key === 'Backspace' && !draft[k] && prev) { e.preventDefault(); segRefs[prev].current?.focus(); }
        else if (e.key === 'Tab') setOpen(false);
      }}
      onBlur={() => { if (k !== 'y' && draft[k].length === 1 && draft[k] !== '0') update({ [k]: pad2(draft[k]) }); }} />
  );

  return (
    <div className={cx('bk-dob', open && 'open', invalid && 'is-invalid')} onClick={e => e.stopPropagation()}>
      <div className="bk-dob-box" ref={boxRef}>
        {seg('d', 2, 'dd', 'Ngày sinh', 'm')}
        <span className="bk-dob-sep">/</span>
        {seg('m', 2, 'mm', 'Tháng sinh', 'y', 'd')}
        <span className="bk-dob-sep">/</span>
        {seg('y', 4, 'yyyy', 'Năm sinh', undefined, 'm')}
        <button type="button" className="bk-dob-btn" aria-label="Mở lịch chọn ngày sinh" onClick={() => setOpen(!open)}><i className="bi bi-calendar3" /></button>
      </div>
      {open && (
        <div className="bk-dpick" style={pos ? { top: pos.top, left: pos.left, ['--dpick-h' as string]: pos.h + 'px' } : undefined}>
          <div className="bk-dcol d" ref={el => { colRefs.current[0] = el; }}>
            {Array.from({ length: days }, (_, i) => <button key={i} type="button" className={dd === i + 1 ? 'on' : ''} onClick={() => pick('d', i + 1)}>{pad2(i + 1)}</button>)}
          </div>
          <div className="bk-dcol m" ref={el => { colRefs.current[1] = el; }}>
            {Array.from({ length: 12 }, (_, i) => <button key={i} type="button" className={mm === i + 1 ? 'on' : ''} onClick={() => pick('m', i + 1)}>Thg {i + 1}</button>)}
          </div>
          <div className="bk-dcol y" ref={el => { colRefs.current[2] = el; }}>
            {Array.from({ length: Math.max(0, maxY - minY + 1) }, (_, i) => {
              const v = maxY - i;
              return <button key={v} type="button" className={yy === v ? 'on' : ''} onClick={() => pick('y', v)}>{v}</button>;
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function GenderField({ id, value, open, setOpen, onChange }: {
  id: string; value: 'MALE' | 'FEMALE'; open: boolean; setOpen: (v: boolean) => void; onChange: (v: 'MALE' | 'FEMALE') => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [up, setUp] = useState(false);
  useLayoutEffect(() => {
    if (!open || !ref.current) return;
    // mở lên trên nếu phía dưới không đủ chỗ trong thân hộp (có thanh cuộn sẽ cắt mất)
    const body = ref.current.closest('.modal-body')?.getBoundingClientRect(), r = ref.current.getBoundingClientRect();
    if (body) { const below = body.bottom - r.bottom, above = r.top - body.top; setUp(below < 120 && above > below); }
  }, [open]);
  return (
    <div ref={ref} className={cx('bk-gsel', open && 'open', open && up && 'up')} onClick={e => e.stopPropagation()}>
      <button type="button" className="bk-gsel-btn" id={`${id}-gender`} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>{value === 'MALE' ? 'Nam' : 'Nữ'}</span><i className="bi bi-chevron-down" />
      </button>
      <div className="bk-gsel-menu" role="listbox">
        {([['MALE', 'Nam'], ['FEMALE', 'Nữ']] as const).map(([k, label]) => (
          <button key={k} type="button" role="option" className={k === value ? 'on' : ''} onClick={() => { onChange(k); setOpen(false); }}>{label}</button>
        ))}
      </div>
    </div>
  );
}

export default function PaxModal({ show, onHide, schedule, counts, pax, alone, onSave }: {
  show: boolean; onHide: () => void; schedule: Schedule; counts: Record<PaxKey, number>;
  pax: Record<PaxKey, Pax[]>; alone: boolean; onSave: (next: Record<PaxKey, Pax[]>) => void;
}) {
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [errors, setErrors] = useState<Errors>({});
  const [openPicker, setOpenPicker] = useState<string | null>(null);   // "dob:ADULT-0" | "g:ADULT-0"
  const bodyRef = useRef<HTMLDivElement>(null);
  const single = Number(schedule.singleRoomSupplement) || 0;

  // Mỗi lần mở: dựng lại form từ dữ liệu đã lưu
  useEffect(() => {
    if (!show) return;
    setErrors({});
    setOpenPicker(null);
    setDrafts(TYPES.filter(t => counts[t.key] > 0).flatMap(t => pax[t.key].map((p, i) => {
      const [y, m, d] = p.dateOfBirth ? p.dateOfBirth.split('-') : ['', '', ''];
      return { key: t.key, index: i, fullName: p.fullName || '', d, m, y, gender: p.gender === 'FEMALE' ? 'FEMALE' : 'MALE', phone: p.phoneNumber || '', singleRoom: !!p.singleRoom };
    })));
  }, [show, counts, pax]);

  const update = (id: string, patch: Partial<Draft>) => {
    setDrafts(ds => ds.map(d => (idOf(d) === id ? { ...d, ...patch } : d)));
    setErrors(es => {
      if (!es[id]) return es;
      const e = { ...es[id] };
      if ('fullName' in patch) e.name = false;
      if ('d' in patch || 'm' in patch || 'y' in patch) e.dob = undefined;
      if ('phone' in patch) e.phone = false;
      return { ...es, [id]: e };
    });
  };

  function rangeText(key: PaxKey) {
    const t = typeOf(key), r = dobRange(t, schedule.departureDate);
    return key === 'ADULT' ? `Người lớn sinh từ ngày ${vnDate(r.max)} trở về trước` : `${t.label} sinh từ ${vnDate(r.min)} đến ${vnDate(r.max)}`;
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const errs: Errors = {};
    const out: Record<PaxKey, Pax[]> = { ADULT: [...pax.ADULT], CHILD: [...pax.CHILD], TODDLER: [...pax.TODDLER] };
    for (const d of drafts) {
      const t = typeOf(d.key);
      const iso = dobIso(d);
      const typed = !!(d.d || d.m || d.y);
      let dob = '';
      if (!iso) dob = typed ? 'Ngày sinh không hợp lệ' : 'Vui lòng nhập ngày sinh';
      else if (iso > toIso(new Date())) dob = 'Ngày sinh không được ở tương lai';
      else {
        const age = ageAt(iso, schedule.departureDate);
        if (age < t.minAge || age > t.maxAge) dob = `Tại ngày khởi hành, ${t.label.toLowerCase()} phải ${t.age.toLowerCase()} (hiện ${age} tuổi)`;
      }
      const phone = d.phone.replace(/\s/g, '');
      const e = { name: !d.fullName.trim(), dob: dob || undefined, phone: d.key === 'ADULT' && !!phone && !PHONE_RE.test(phone) };
      if (e.name || e.dob || e.phone) { errs[idOf(d)] = e; continue; }
      const old = out[d.key][d.index] || {};
      const singleRoom = d.key === 'ADULT' && single > 0 ? d.singleRoom : !!old.singleRoom;
      out[d.key][d.index] = {
        ...old,
        fullName: d.fullName.trim(), dateOfBirth: iso, gender: d.gender, phoneNumber: phone || null, singleRoom,
        autoSingle: old.singleRoom !== singleRoom ? false : old.autoSingle,   // khách tự đổi trong hộp
      };
    }
    setErrors(errs);
    if (Object.keys(errs).length) {
      requestAnimationFrame(() => {
        const bad = bodyRef.current?.querySelector<HTMLElement>('.is-invalid');
        bad?.scrollIntoView({ block: 'center', behavior: 'smooth' });
        (bad?.matches('input') ? bad : bad?.querySelector('input'))?.focus({ preventScroll: true });
      });
      return;
    }
    onSave(out);
  }

  function reset() {
    setOpenPicker(null);
    setErrors({});
    setDrafts(ds => ds.map(d => {
      const locked = d.key === 'ADULT' && d.index === 0 && alone;
      return { ...d, fullName: '', d: '', m: '', y: '', phone: '', gender: 'MALE', singleRoom: locked ? d.singleRoom : false };
    }));
    setTimeout(() => bodyRef.current?.querySelector<HTMLInputElement>('.f-name')?.focus(), 0);
  }

  return (
    <Modal show={show} onHide={() => { setOpenPicker(null); onHide(); }} className="bk-modal"
      dialogClassName="modal-dialog-centered modal-dialog-scrollable modal-lg" labelledBy="paxModalTitle">
      <form noValidate onSubmit={onSubmit} style={{ display: 'contents' }} onClick={() => setOpenPicker(null)}>
        <div className="modal-header">
          <h5 className="modal-title" id="paxModalTitle">Thông tin hành khách</h5>
          <button type="button" className="btn-close" aria-label="Đóng" onClick={onHide} />
        </div>
        <div className="modal-body" ref={bodyRef}>
          {single > 0 && <div className="bk-mnote">Phòng đơn dành cho khách hàng từ 12 tuổi trở lên, giá phòng đơn là: <b>{fmtMoney(single)} / phòng</b></div>}
          {TYPES.filter(t => counts[t.key] > 0).map(t => (
            <div key={t.key} className="bk-mgroup">
              <div className="bk-mgroup-title"><i className={`bi ${t.icon}`} /><b>{t.label}</b>({rangeText(t.key)})</div>
              {drafts.filter(d => d.key === t.key).map(d => {
                const id = idOf(d), er = errors[id] || {};
                const locked = t.key === 'ADULT' && d.index === 0 && alone;
                return (
                  <div key={id} className="bk-mpax">
                    <div className="bk-mpax-no">#{d.index + 1}</div>
                    <div className="row g-3">
                      <div className="col-12">
                        <label className="bk-label" htmlFor={`${id}-name`}>Họ tên <span className="req">(*)</span></label>
                        <input className={cx('bk-input f-name', er.name && 'is-invalid')} id={`${id}-name`} maxLength={100} placeholder="Ví dụ: Nguyễn Văn A"
                          value={d.fullName} onChange={e => update(id, { fullName: e.target.value })} />
                        <div className="bk-error">Vui lòng nhập họ tên</div>
                      </div>
                      <div className="col-md-6">
                        <label className="bk-label" htmlFor={`${id}-dd`}>Ngày sinh <span className="req">(*)</span></label>
                        <DobField id={id} draft={d} range={dobRange(t, schedule.departureDate)} invalid={!!er.dob}
                          open={openPicker === 'dob:' + id} setOpen={v => setOpenPicker(v ? 'dob:' + id : null)} update={p => update(id, p)} />
                        <div className="bk-error">{er.dob || 'Vui lòng nhập ngày sinh'}</div>
                      </div>
                      <div className="col-md-6">
                        <label className="bk-label" htmlFor={`${id}-gender`}>Giới tính <span className="req">(*)</span></label>
                        <GenderField id={id} value={d.gender} open={openPicker === 'g:' + id}
                          setOpen={v => setOpenPicker(v ? 'g:' + id : null)} onChange={g => update(id, { gender: g })} />
                      </div>
                      {t.key === 'ADULT' && (
                        <>
                          <div className="col">
                            <label className="bk-label" htmlFor={`${id}-phone`}>Số điện thoại</label>
                            <input className={cx('bk-input f-phone', er.phone && 'is-invalid')} id={`${id}-phone`} type="tel" maxLength={12}
                              placeholder="Ví dụ: 0901234567 / +84901234567" value={d.phone} onChange={e => update(id, { phone: e.target.value })} />
                            <div className="bk-error">Số điện thoại gồm 10 số, bắt đầu bằng 0 hoặc +84</div>
                          </div>
                          {single > 0 && (
                            <div className="col-auto bk-single-field">
                              <label className="bk-label" htmlFor={`${id}-single`}>Phòng đơn</label>
                              <div className="form-check form-switch">
                                <input className="form-check-input f-single" type="checkbox" role="switch" id={`${id}-single`}
                                  checked={d.singleRoom} disabled={locked} onChange={e => update(id, { singleRoom: e.target.checked })} />
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        <div className="modal-footer justify-content-end">
          <button type="button" className="bk-btn bk-btn-outline" onClick={reset}>Đặt lại</button>
          <button type="submit" className="bk-btn">Xác nhận</button>
        </div>
      </form>
    </Modal>
  );
}
