'use client';
// Xem ảnh toàn màn hình, bấm ‹ › / phím mũi tên để chuyển (thay GLightbox)

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

export default function Lightbox({ urls, start = 0, onClose }: { urls: string[]; start?: number; onClose: () => void }) {
  const [i, setI] = useState(start);
  const n = urls.length;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') setI(x => (x - 1 + n) % n);
      if (e.key === 'ArrowRight') setI(x => (x + 1) % n);
    };
    document.addEventListener('keydown', key);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = prev; };
  }, [n, onClose]);

  const btn: React.CSSProperties = {
    position: 'absolute', top: '50%', transform: 'translateY(-50%)', width: 48, height: 48, borderRadius: '50%', border: 0,
    background: 'rgba(255,255,255,.15)', color: '#fff', fontSize: 22, display: 'flex', alignItems: 'center', justifyContent: 'center',
  };
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Xem ảnh" onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 2000, background: 'rgba(0,0,0,.92)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={urls[i]} alt="" onClick={e => e.stopPropagation()} style={{ maxWidth: '92vw', maxHeight: '86vh', objectFit: 'contain', borderRadius: 6 }} />
      <button type="button" aria-label="Đóng" onClick={onClose}
        style={{ ...btn, top: 20, right: 20, transform: 'none', width: 42, height: 42 }}><i className="bi bi-x-lg" /></button>
      {n > 1 && (
        <>
          <button type="button" aria-label="Ảnh trước" style={{ ...btn, left: 20 }} onClick={e => { e.stopPropagation(); setI(x => (x - 1 + n) % n); }}>
            <i className="bi bi-chevron-left" /></button>
          <button type="button" aria-label="Ảnh sau" style={{ ...btn, right: 20 }} onClick={e => { e.stopPropagation(); setI(x => (x + 1) % n); }}>
            <i className="bi bi-chevron-right" /></button>
          <div style={{ position: 'absolute', bottom: 18, color: '#fff', fontSize: 14, opacity: .8 }}>{i + 1} / {n}</div>
        </>
      )}
    </div>,
    document.body,
  );
}
