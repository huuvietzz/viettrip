import { Suspense } from 'react';
import PaymentView from './PaymentView';

export const metadata = { title: 'Thanh toán' };

export default function Page() {
  return <Suspense><PaymentView /></Suspense>;
}
