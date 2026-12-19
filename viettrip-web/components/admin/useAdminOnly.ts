'use client';
// Trang chỉ ADMIN được vào (vd: quản lý nhân viên) — STAFF bị đẩy về bảng điều khiển
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { isAdmin } from '@/lib/adminAuth';

export default function useAdminOnly(): boolean {
  const router = useRouter();
  const [ok, setOk] = useState(false);
  useEffect(() => {
    if (!isAdmin()) router.replace('/admin');
    else setOk(true);
  }, [router]);
  return ok;
}
