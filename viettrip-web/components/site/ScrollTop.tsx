'use client';
import { useEffect, useState } from 'react';

export default function ScrollTop() {
  const [active, setActive] = useState(false);
  useEffect(() => {
    const on = () => setActive(window.scrollY > 100);
    on();
    document.addEventListener('scroll', on);
    return () => document.removeEventListener('scroll', on);
  }, []);
  return (
    <a href="#" id="scroll-top" className={`scroll-top d-flex align-items-center justify-content-center ${active ? 'active' : ''}`}
      onClick={e => { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
      <i className="bi bi-arrow-up-short" />
    </a>
  );
}
