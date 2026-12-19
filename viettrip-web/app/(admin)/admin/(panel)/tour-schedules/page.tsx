import { Suspense } from 'react';
import SchedulesView from './SchedulesView';

export const metadata = { title: 'Quản lý lịch khởi hành' };

export default function Page() {
  return <Suspense><SchedulesView /></Suspense>;
}
