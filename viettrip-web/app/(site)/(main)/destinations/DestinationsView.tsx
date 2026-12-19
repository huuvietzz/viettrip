'use client';
/**
 * ĐIỂM ĐẾN = "địa điểm" (Location) ở BE
 * GET /api/public/locations → List<LocationResponse> (chỉ địa điểm đang hiển thị, sắp theo tên A → Z)
 */

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import '@/styles/pages/user-destinations.css';
import BodyClass from '@/components/common/BodyClass';
import { getData } from '@/lib/api';
import { removeAccents } from '@/lib/format';

interface Location { locationId: number; locationName: string; description?: string; imageUrl?: string }

function TileImage({ l }: { l: Location }) {
  const [broken, setBroken] = useState(false);
  if (!l.imageUrl || broken) return <div className="ds-noimg"><i className="bi bi-image" /></div>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={l.imageUrl} alt={l.locationName} className="img-fluid" loading="lazy" onError={() => setBroken(true)} />;
}

export default function DestinationsView() {
  const [locations, setLocations] = useState<Location[] | null>(null);
  const [error, setError] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [q, setQ] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  async function load() {
    setError(false);
    setLocations(null);
    try {
      setLocations(await getData<Location[]>('/api/public/locations') || []);
    } catch (e) {
      console.error(e);
      setError(true);
    }
  }
  useEffect(() => { load(); }, []);

  // gõ xong 200ms mới lọc
  useEffect(() => {
    const t = setTimeout(() => setQ(removeAccents(keyword.trim())), 200);
    return () => clearTimeout(t);
  }, [keyword]);

  const list = (locations || []).filter(l => !q || removeAccents(l.locationName).includes(q));

  return (
    <main className="main">
      <BodyClass name="destinations-page pg-user-destinations" />
      <div className="page-title dark-background" style={{ backgroundImage: 'url(/assets/img/travel/hero-ha-long.webp)' }}>
        <div className="container position-relative">
          <h1>Điểm Đến</h1>
          <nav className="breadcrumbs">
            <ol>
              <li><Link href="/">Trang chủ</Link></li>
              <li className="current">Điểm đến</li>
            </ol>
          </nav>
        </div>
      </div>
      <section id="travel-destinations" className="travel-destinations section">
        <div className="container">
          <div className="row">
            <div className="col-lg-8 mx-auto text-center">
              <h2>Việt Nam Có Gì Đẹp?</h2>
              <p className="mb-5">Từ biển đảo, núi rừng đến những vùng đất di sản – chọn một điểm đến để xem các tour đang mở bán.</p>
            </div>
          </div>
          <div className="ds-toolbar">
            <p className="ds-count">
              {error ? '' : !locations ? 'Đang tải điểm đến…'
                : q ? <>Tìm thấy <b>{list.length}</b> điểm đến</> : <><b>{locations.length}</b> điểm đến đang có tour</>}
            </p>
            <label className="ds-search">
              <i className="bi bi-search" />
              <input ref={inputRef} type="text" placeholder="Tìm điểm đến…" autoComplete="off" aria-label="Tìm điểm đến"
                value={keyword} onChange={e => setKeyword(e.target.value)} />
              <button type="button" aria-label="Xoá từ khoá" style={{ display: q ? 'inline-flex' : 'none' }}
                onClick={() => { setKeyword(''); setQ(''); inputRef.current?.focus(); }}>
                <i className="bi bi-x-circle-fill" />
              </button>
            </label>
          </div>
          <div className="row gy-4">
            {error ? (
              <div className="col-12 ds-state">
                <i className="bi bi-wifi-off" />
                Không tải được danh sách điểm đến. Vui lòng thử lại sau.
                <div className="mt-3"><button type="button" className="btn btn-outline-primary btn-sm" onClick={load}>Thử lại</button></div>
              </div>
            ) : !locations ? (
              [0, 1, 2].map(i => <div key={i} className="col-lg-4 col-md-6"><div className="ds-skeleton" /></div>)
            ) : !list.length ? (
              <div className="col-12 ds-state">
                <i className="bi bi-compass" />
                {locations.length ? 'Không tìm thấy điểm đến phù hợp.' : 'Chưa có điểm đến nào.'}
              </div>
            ) : list.map(l => (
              <div key={l.locationId} className="col-lg-4 col-md-6">
                {/* Bấm điểm đến → trang Tours lọc sẵn theo điểm đến này */}
                <Link href={`/tours?locationId=${l.locationId}`} className="destination-tile">
                  <div className="tile-image">
                    <TileImage l={l} />
                    <div className="overlay-content">
                      <div className="destination-info">
                        <h4>{l.locationName}</h4>
                        <p>{l.description?.trim() ? l.description : `Khám phá các tour du lịch đến ${l.locationName}.`}</p>
                        <div className="destination-stats">
                          <span className="ds-explore">Xem tour <i className="bi bi-arrow-right" /></span>
                        </div>
                      </div>
                    </div>
                  </div>
                </Link>
              </div>
            ))}
          </div>
          <div className="row mt-5">
            <div className="col-lg-10 mx-auto text-center">
              <div className="planning-assistance">
                <div className="assistance-content">
                  <h3>Chưa Biết Nên Đi Đâu?</h3>
                  <p>Cho chúng tôi biết thời gian và ngân sách của bạn, VietTrip sẽ gợi ý tour phù hợp nhất.</p>
                  <div className="assistance-actions">
                    <Link href="/contact" className="btn btn-primary">Nhận Tư Vấn Miễn Phí</Link>{' '}
                    <Link href="/tours" className="btn btn-outline">Xem Tất Cả Tour</Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
