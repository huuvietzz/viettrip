import { notFound } from 'next/navigation';

// Đường dẫn /admin/... không có trang → 404 của trang quản trị
export default function Missing() {
  notFound();
}
