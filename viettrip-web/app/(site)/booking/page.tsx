import { Suspense } from 'react';
import BookingView from './BookingView';

export const metadata = { title: 'Đặt tour' };

export default function Page() {
  return <Suspense><BookingView /></Suspense>;
}
