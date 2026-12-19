import { Suspense } from 'react';
import ToursView from './ToursView';

export const metadata = { title: 'Danh sách tour' };

export default function Page() {
  return <Suspense><ToursView /></Suspense>;
}
