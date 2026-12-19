import type { Metadata, Viewport } from 'next';
import Script from 'next/script';

export const metadata: Metadata = {
  title: { default: 'VietTrip Admin', template: '%s - VietTrip Admin' },
  robots: { index: false, follow: false },
  icons: { icon: '/admin-assets/img/favicon.png', apple: '/admin-assets/img/apple-touch-icon.png' },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

const CSS = [
  '/admin-assets/vendor/bootstrap/css/bootstrap.min.css',
  '/admin-assets/vendor/bootstrap-icons/bootstrap-icons.css',
  '/admin-assets/vendor/boxicons/css/boxicons.min.css',
  '/admin-assets/vendor/remixicon/remixicon.css',
  '/admin-assets/css/style.css',
  '/admin-assets/css/sidebar-mini.css',
];

// Gắn html.sb-mini TRƯỚC khi vẽ trang → menu thu gọn không bị nháy (như sidebar-mini.js cũ)
const SB_MINI = `try{if(localStorage.getItem('admin.sidebar.mini')==='1')document.documentElement.classList.add('sb-mini')}catch(e){}`;

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: SB_MINI }} />
        <link href="https://fonts.gstatic.com" rel="preconnect" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link href="https://fonts.googleapis.com/css?family=Open+Sans:300,400,600,700|Nunito:300,400,600,700|Poppins:300,400,500,600,700&display=swap" rel="stylesheet" />
        {CSS.map(h => <link key={h} rel="stylesheet" href={h} />)}
      </head>
      <body>
        {children}
        <Script src="/admin-assets/vendor/bootstrap/js/bootstrap.bundle.min.js" strategy="afterInteractive" />
      </body>
    </html>
  );
}
