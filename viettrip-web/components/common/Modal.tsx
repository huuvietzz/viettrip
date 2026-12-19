'use client';
// Modal Bootstrap điều khiển bằng state React (thay bootstrap.Modal + data-bs-toggle="modal")

import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cx } from '@/lib/format';

interface Props {
  show: boolean;
  onHide: () => void;
  children: ReactNode;
  /** class thêm cho .modal-dialog: "modal-lg modal-dialog-centered modal-dialog-scrollable"... */
  dialogClassName?: string;
  /** class thêm cho .modal (vd tl-login-modal) */
  className?: string;
  contentClassName?: string;
  /** true: bấm nền / Esc không đóng (data-bs-backdrop="static") */
  staticBackdrop?: boolean;
  style?: React.CSSProperties;
  dialogStyle?: React.CSSProperties;
  labelledBy?: string;
  /** id cho .modal (CSS cũ có thể nhắm #formModal...) */
  id?: string;
}

let openCount = 0;

export default function Modal({ show, onHide, children, dialogClassName, className, contentClassName, staticBackdrop, dialogStyle, labelledBy, id }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const hideRef = useRef(onHide);
  hideRef.current = onHide;

  useEffect(() => {
    if (!show) return;
    openCount++;
    document.body.classList.add('modal-open');
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !staticBackdrop) hideRef.current(); };
    document.addEventListener('keydown', onKey);
    ref.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      if (--openCount <= 0) {
        openCount = 0;
        document.body.classList.remove('modal-open');
        document.body.style.overflow = '';
      }
    };
  }, [show, staticBackdrop]);

  if (!show || typeof document === 'undefined') return null;
  return createPortal(
    <>
      <div
        ref={ref}
        id={id}
        className={cx('modal fade show', className)}
        style={{ display: 'block' }}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        onMouseDown={e => { if (e.target === e.currentTarget && !staticBackdrop) hideRef.current(); }}
      >
        <div className={cx('modal-dialog', dialogClassName)} style={dialogStyle}>
          <div className={cx('modal-content', contentClassName)}>{children}</div>
        </div>
      </div>
      <div className="modal-backdrop fade show" />
    </>,
    document.body,
  );
}
