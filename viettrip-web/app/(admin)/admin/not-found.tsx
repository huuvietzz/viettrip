import Link from 'next/link';

export const metadata = { title: 'Không tìm thấy trang' };

export default function AdminNotFound() {
  return (
    <main>
      <div className="container">
        <section className="section error-404 min-vh-100 d-flex flex-column align-items-center justify-content-center">
          <h1>404</h1>
          <h2>Trang bạn đang tìm kiếm không tồn tại.</h2>
          <Link className="btn" href="/admin">Quay lại trang chủ</Link>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/admin-assets/img/not-found.svg" className="img-fluid py-5" alt="Không tìm thấy trang" />
        </section>
      </div>
    </main>
  );
}
