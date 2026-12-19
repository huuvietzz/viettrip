'use client';
// Trình soạn thảo HTML (Quill 2) — nạp phía trình duyệt, giá trị đọc qua ref khi lưu

import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import 'quill/dist/quill.snow.css';
import type Quill from 'quill';

export interface QuillHandle {
  /** HTML để lưu; trống (chỉ xuống dòng / khoảng trắng) → null */
  getHtml: () => string | null;
}

interface Props {
  toolbar: unknown[];
  placeholder?: string;
  initialHtml?: string | null;
  readOnly?: boolean;
}

const QuillEditor = forwardRef<QuillHandle, Props>(function QuillEditor({ toolbar, placeholder, initialHtml, readOnly }, ref) {
  const host = useRef<HTMLDivElement>(null);
  const editor = useRef<Quill | null>(null);
  const initial = useRef(initialHtml);
  const ro = useRef(readOnly);
  ro.current = readOnly;

  useImperativeHandle(ref, () => ({
    getHtml: () => {
      const q = editor.current;
      if (!q || q.getText().trim() === '') return null;
      return q.getSemanticHTML();
    },
  }));

  useEffect(() => {
    let cancelled = false;
    const el = host.current;
    if (!el) return;
    (async () => {
      const { default: QuillCtor } = await import('quill');
      if (cancelled || !host.current) return;
      const div = document.createElement('div');
      el.appendChild(div);
      const q = new QuillCtor(div, { theme: 'snow', placeholder, modules: { toolbar } });
      // Dữ liệu cũ dạng chữ thường (có xuống dòng) cũng hiển thị đúng
      const html = initial.current;
      if (html) {
        if (/<\/?[a-z][\s\S]*>/i.test(html)) q.clipboard.dangerouslyPasteHTML(html, 'silent');
        else q.setText(html, 'silent');
        q.history.clear();
      }
      if (ro.current) q.enable(false);
      editor.current = q;
    })();
    return () => {
      cancelled = true;
      editor.current = null;
      el.innerHTML = '';   // StrictMode chạy effect 2 lần → bỏ editor cũ
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { editor.current?.enable(!readOnly); });

  return <div ref={host} />;
});

export default QuillEditor;
