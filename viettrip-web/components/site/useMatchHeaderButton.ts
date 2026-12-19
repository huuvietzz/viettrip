'use client';
// Nút chính của form lấy đúng màu nút "Đăng nhập" trên menu ngang (đọc màu đang hiển thị thật)
import { useEffect } from 'react';

export default function useMatchHeaderButton(selector: string, varPrefix: string) {
  useEffect(() => {
    const hb = document.querySelector('#header .btn-getstarted');
    if (!hb) return;
    const cs = getComputedStyle(hb);
    const transparent = cs.backgroundColor === 'rgba(0, 0, 0, 0)' || cs.backgroundColor === 'transparent';
    document.querySelectorAll<HTMLElement>(selector).forEach(b => {
      if (!transparent) b.style.setProperty(`--${varPrefix}-bg`, cs.backgroundColor);
      if (cs.backgroundImage !== 'none') b.style.setProperty(`--${varPrefix}-img`, cs.backgroundImage);
      b.style.setProperty(`--${varPrefix}-fg`, cs.color);
    });
  });
}
