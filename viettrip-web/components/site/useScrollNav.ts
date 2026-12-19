'use client';
// Dãy cuộn ngang có nút ‹ ›: kịch mép nào thì ẩn nút mép đó
import { useCallback, useEffect, useRef, useState } from 'react';

export default function useScrollNav<T extends HTMLElement = HTMLDivElement>(deps: unknown[] = []) {
  const ref = useRef<T>(null);
  const [edge, setEdge] = useState({ atStart: true, atEnd: true });

  const update = useCallback(() => {
    const t = ref.current;
    if (!t) return;
    const atStart = t.scrollLeft <= 1;
    const atEnd = t.scrollLeft + t.clientWidth >= t.scrollWidth - 1;
    setEdge(e => (e.atStart === atStart && e.atEnd === atEnd ? e : { atStart, atEnd }));
  }, []);

  useEffect(() => {
    const t = ref.current;
    if (!t) return;
    update();
    t.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    ro?.observe(t);
    return () => { t.removeEventListener('scroll', update); window.removeEventListener('resize', update); ro?.disconnect(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [update, ...deps]);

  // nội dung đổi (vẽ lại thẻ) → tính lại sau khi DOM cập nhật
  useEffect(() => { const id = requestAnimationFrame(update); return () => cancelAnimationFrame(id); });

  const scroll = useCallback((dir: number, factor = 1, smooth = false) => {
    const t = ref.current;
    if (t) t.scrollBy({ left: dir * t.clientWidth * factor, behavior: smooth ? 'smooth' : 'auto' });
  }, []);

  return { ref, ...edge, scroll, update };
}
