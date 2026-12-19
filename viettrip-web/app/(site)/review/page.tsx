import { Suspense } from 'react';
import ReviewView from './ReviewView';

export const metadata = { title: 'Đánh giá chuyến đi' };

export default function Page() {
  return <Suspense><ReviewView /></Suspense>;
}
