'use client';
/**
 * Ô chọn ngày giờ 24h (flatpickr). Giá trị dạng "2026-11-10T08:30", hiển thị "10/11/2026 08:30".
 * static: lịch nằm ngay trong modal → không bị modal chặn thao tác.
 */
import { useEffect, useRef } from 'react';
import flatpickr from 'flatpickr';
import { Vietnamese } from 'flatpickr/dist/l10n/vn';
import 'flatpickr/dist/flatpickr.min.css';
import { cx } from '@/lib/format';

import type { Instance } from 'flatpickr/dist/types/instance';

export default function DateTimePicker({ id, value, onChange, disabled, invalid, placeholder = 'dd/mm/yyyy hh:mm' }: {
  id?: string; value: string; onChange: (v: string) => void; disabled?: boolean; invalid?: boolean; placeholder?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const fp = useRef<Instance | null>(null);
  const cb = useRef(onChange);
  cb.current = onChange;

  useEffect(() => {
    if (!ref.current) return;
    const inst = flatpickr(ref.current, {
      enableTime: true, time_24hr: true, minuteIncrement: 1,
      dateFormat: 'Y-m-d\\TH:i', altInput: true, altFormat: 'd/m/Y H:i',
      locale: Vietnamese, static: true,
      onChange: (_d, str) => cb.current(str),
      onOpen: (_d, _s, f) => {   // chừa chỗ cho lịch ở cuối modal
        const body = f.input.closest('.modal-body') as HTMLElement | null;
        if (!body) return;
        body.style.paddingBottom = (f.calendarContainer.offsetHeight + 16) + 'px';
        body.scrollTo({ top: body.scrollHeight, behavior: 'smooth' });
      },
      onClose: (_d, _s, f) => { const body = f.input.closest('.modal-body') as HTMLElement | null; if (body) body.style.paddingBottom = ''; },
    });
    fp.current = inst;
    return () => { inst.destroy(); fp.current = null; };
  }, []);

  useEffect(() => {
    const f = fp.current;
    if (!f) return;
    const cur = f.selectedDates[0] ? f.formatDate(f.selectedDates[0], 'Y-m-d\\TH:i') : '';
    if (cur !== value) { if (value) f.setDate(value, false); else f.clear(false); }
  }, [value]);

  useEffect(() => {
    const alt = fp.current?.altInput;
    if (!alt) return;
    alt.disabled = !!disabled;
    alt.classList.toggle('is-invalid', !!invalid);
  }, [disabled, invalid]);

  return <input ref={ref} type="text" id={id} className={cx('form-control', invalid && 'is-invalid')} placeholder={placeholder} defaultValue={value} />;
}
