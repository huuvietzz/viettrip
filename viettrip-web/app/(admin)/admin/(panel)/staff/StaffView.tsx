'use client';
// Chỉ ADMIN vào được; STAFF bị đẩy về bảng điều khiển (BE cũng chặn 403)
import UserManager from '@/components/admin/UserManager';
import useAdminOnly from '@/components/admin/useAdminOnly';

export default function StaffView() {
  const ok = useAdminOnly();
  return ok ? <UserManager kind="staff" /> : null;
}
