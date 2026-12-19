import { notFound } from 'next/navigation';

// Mọi đường dẫn không có trang → 404 có header/footer của site
export default function Missing() {
  notFound();
}
