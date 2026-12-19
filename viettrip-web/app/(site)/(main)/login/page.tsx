import { Suspense } from 'react';
import LoginView from './LoginView';

export const metadata = { title: 'Đăng nhập' };

export default function Page() {
  return <Suspense><LoginView /></Suspense>;
}
