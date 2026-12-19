import Link from 'next/link';
import BodyClass from '@/components/common/BodyClass';

export default function NotFound() {
  return (
    <main className="main">
      <BodyClass name="page-404" />
      <section className="section" style={{ paddingTop: 160, paddingBottom: 100 }}>
        <div className="container text-center">
          <i className="bi bi-compass" style={{ fontSize: 72, color: 'var(--accent-color)' }} />
          <h1 className="mt-3" style={{ fontSize: 72, fontWeight: 800 }}>404</h1>
          <h2 className="h4 mb-3">Không tìm thấy trang</h2>
          <p className="text-muted mb-4">Trang bạn tìm không tồn tại hoặc đã được chuyển đi.</p>
          <Link href="/" className="btn btn-primary me-2">Về trang chủ</Link>
          <Link href="/tours" className="btn btn-outline-secondary">Xem tour</Link>
        </div>
      </section>
    </main>
  );
}
