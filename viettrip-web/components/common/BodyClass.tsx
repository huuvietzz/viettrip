'use client';
// Gắn class lên <body> theo trang (CSS template + CSS riêng từng trang đã scope theo body.pg-xxx)

import { useLayoutEffect } from 'react';

export default function BodyClass({ name }: { name: string }) {
  useLayoutEffect(() => {
    const list = name.split(/\s+/).filter(Boolean);
    document.body.classList.add(...list);
    return () => document.body.classList.remove(...list);
  }, [name]);
  return null;
}
