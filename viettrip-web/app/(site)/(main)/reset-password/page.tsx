import { Suspense } from 'react';
import ResetPasswordView from './ResetPasswordView';

export const metadata = { title: 'Đặt lại mật khẩu' };

export default function Page() {
  return <Suspense><ResetPasswordView /></Suspense>;
}
