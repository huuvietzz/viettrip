import '@/styles/pages/admin-customers.css';
import UserManager from '@/components/admin/UserManager';

export const metadata = { title: 'Quản lý khách hàng' };

export default function Page() {
  return <UserManager kind="customer" />;
}
