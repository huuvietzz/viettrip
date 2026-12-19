'use client';
import { useState } from 'react';

/** Avatar mặc định kiểu Facebook: đầu + vai xám */
export function DefaultAvatarSvg() {
  return (
    <svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" style={{ width: '100%', height: '100%', display: 'block' }} aria-hidden="true">
      <rect width="100" height="100" fill="#e4e6eb" />
      <circle cx="50" cy="38" r="18" fill="#bcc0c4" />
      <ellipse cx="50" cy="94" rx="33" ry="27" fill="#bcc0c4" />
    </svg>
  );
}

/** Ảnh thật nếu có; không có / ảnh hỏng → hình người rỗng */
export default function UserAvatar({ url }: { url?: string | null }) {
  const [broken, setBroken] = useState<string | null>(null);
  if (!url || broken === url) return <DefaultAvatarSvg />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt="" onError={() => setBroken(url)}
    style={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover', display: 'block' }} />;
}
