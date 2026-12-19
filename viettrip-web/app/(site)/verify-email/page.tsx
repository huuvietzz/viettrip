import { Suspense } from 'react';
import VerifyEmailView from './VerifyEmailView';

export const metadata = { title: 'Xác thực email' };

export default function Page() {
  return <Suspense><VerifyEmailView /></Suspense>;
}
