import { Suspense } from 'react';
import TourFormKeyed from './TourFormKeyed';

export const metadata = { title: 'Tour' };

export default function Page() {
  // key theo query: chuyển từ "Xem" sang "Chỉnh sửa" → dựng lại form (trình soạn thảo đổi chế độ)
  return <Suspense><TourFormKeyed /></Suspense>;
}
