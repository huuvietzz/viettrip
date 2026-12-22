import SiteHeader from '@/components/site/SiteHeader';
import SiteFooter from '@/components/site/SiteFooter';
import ScrollTop from '@/components/site/ScrollTop';
import MobileBottomNav from '@/components/site/MobileBottomNav';

export default function MainLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      {children}
      <SiteFooter />
      <ScrollTop />
      <MobileBottomNav />
    </>
  );
}
