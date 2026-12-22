import type { Metadata, Viewport } from 'next';
import Script from 'next/script';
import Chatbot from '@/components/site/Chatbot';
import { FavoritesHost } from '@/components/site/TourCard';

export const metadata: Metadata = {
  title: { default: 'VietTrip - Đặt Tour Du Lịch Trong Nước', template: '%s - VietTrip' },
  description: 'VietTrip – đặt tour du lịch trong nước: biển đảo, núi rừng, di sản. Giá rõ ràng, lịch khởi hành cụ thể.',
  keywords: ['tour du lịch', 'du lịch Việt Nam', 'đặt tour', 'VietTrip'],
  icons: { icon: '/assets/img/favicon.png', apple: '/assets/img/apple-touch-icon.png' },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

const CSS = [
  '/assets/vendor/bootstrap/css/bootstrap.min.css',
  '/assets/vendor/bootstrap-icons/bootstrap-icons.css',
  '/assets/css/main.css',
  '/assets/css/auth-ui.css',
  '/assets/css/header-white.css',
  '/assets/css/tour-card.css',
  '/assets/css/search-controls.css',
  '/assets/css/chatbot.css',
  '/assets/css/bottom-nav.css',
  '/assets/css/mobile.css',
];

export default function SiteRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link href="https://fonts.googleapis.com/css2?family=Roboto:wght@300;400;500;700&family=Poppins:wght@300;400;500;600;700;800&family=Raleway:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
        {CSS.map(h => <link key={h} rel="stylesheet" href={h} />)}
      </head>
      <body>
        {children}
        <Chatbot />
        <FavoritesHost />
        {/* Bootstrap JS cho các thành phần data-bs-* (accordion, collapse, tooltip) */}
        <Script src="/assets/vendor/bootstrap/js/bootstrap.bundle.min.js" strategy="afterInteractive" />
      </body>
    </html>
  );
}
