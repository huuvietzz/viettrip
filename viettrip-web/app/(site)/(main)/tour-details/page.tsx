import { Suspense } from 'react';
import TourDetailsView from './TourDetailsView';

export const metadata = { title: 'Chi tiết tour' };

export default function Page() {
  return <Suspense><TourDetailsView /></Suspense>;
}
