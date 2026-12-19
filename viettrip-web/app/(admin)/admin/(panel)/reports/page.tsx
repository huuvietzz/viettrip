import { Suspense } from 'react';
import ReportsView from './ReportsView';

export const metadata = { title: 'Báo cáo thống kê' };

export default function Page() {
  return <Suspense><ReportsView /></Suspense>;
}
