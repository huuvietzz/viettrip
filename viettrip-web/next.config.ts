import type { NextConfig } from 'next';

/** Địa chỉ Spring Boot. Đổi trong .env.local: BACKEND_URL=http://localhost:8080 */
const BACKEND = process.env.BACKEND_URL || 'http://localhost:8080';

/** Trang HTML cũ → route Next (link trong email xác thực / đặt lại mật khẩu, VNPay return, chatbot... vẫn chạy) */
const USER_PAGES: Record<string, string> = {
  index: '/', 'pages-login': '/login', 'pages-register': '/register', 404: '/404',
};
const ADMIN_PAGES: Record<string, string> = {
  index: '/admin', 'pages-login': '/admin/login', 'pages-error-404': '/admin/404',
};

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // FE gọi /api/... cùng origin như trước → Next chuyển tiếp sang BE, khỏi cấu hình CORS
  async rewrites() {
    return [
      { source: '/api/:path*', destination: `${BACKEND}/api/:path*` },
      { source: '/uploads/:path*', destination: `${BACKEND}/uploads/:path*` },
      { source: '/avatars/:path*', destination: `${BACKEND}/avatars/:path*` },
    ];
  },
  async redirects() {
    const r = [];
    for (const [k, v] of Object.entries(USER_PAGES)) {
      r.push({ source: `/user/${k}.html`, destination: v, permanent: false });
      r.push({ source: `/${k}.html`, destination: v, permanent: false });
    }
    for (const [k, v] of Object.entries(ADMIN_PAGES)) r.push({ source: `/admin/${k}.html`, destination: v, permanent: false });
    r.push({ source: '/user', destination: '/', permanent: false });
    r.push({ source: '/user/:page.html', destination: '/:page', permanent: false });
    r.push({ source: '/admin/:page.html', destination: '/admin/:page', permanent: false });
    r.push({ source: '/:page.html', destination: '/:page', permanent: false });
    return r;
  },
};

export default nextConfig;
