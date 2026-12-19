'use client';
/**
 * BẢNG ĐIỀU KHIỂN — GET /api/admin/dashboard?period=WEEK|MONTH|YEAR
 *   Phần theo khoảng (KPI, biểu đồ, tour bán chạy, điểm đến) dùng chung service với trang Báo cáo.
 *   Phần "Cần xử lý", đơn gần đây, lịch sắp tới: tình trạng NGAY LÚC NÀY.
 * Tự tải lại mỗi 5 phút khi tab trình duyệt đang mở.
 */

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { ChartConfiguration } from 'chart.js';
import '@/styles/pages/admin-index.css';
import BodyClass from '@/components/common/BodyClass';
import { ChartBox, GRID, arcPercent, barInsideValue, centerText, fmtMoneyVN as fmtMoney, fmtNum, fmtPct, shortMoney } from '@/components/admin/charts';
import { adminGet } from '@/lib/adminAuth';
import { cx, errMsg } from '@/lib/format';

const AUTO_REFRESH_MS = 5 * 60 * 1000;
const PERIOD_TEXT: Record<string, string> = { WEEK: '7 ngày qua', MONTH: '30 ngày qua', YEAR: '12 tháng qua' };
const STATUS_TEXT: Record<string, string> = { PENDING: 'Chờ xác nhận', CONFIRMED: 'Đã xác nhận', COMPLETED: 'Hoàn thành', CANCELLED: 'Đã huỷ' };
const PAY_TEXT: Record<string, string> = { PENDING: 'Chưa thanh toán', PAID: 'Đã thanh toán', REFUNDED: 'Hoàn tiền' };

const pad = (n: number) => String(n).padStart(2, '0');
const fmtIsoDate = (s?: string) => (s ? String(s).slice(0, 10).split('-').reverse().join('/') : '—');
const fmtIsoDateTime = (s?: string) => (s ? `${fmtIsoDate(s)} ${String(s).slice(11, 16)}` : '—');
const fmtNow = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`; };

interface Summary { revenue: number; paidBookings: number; totalBookings: number; guests: number; pendingBookings: number; cancelledBookings: number; refundedBookings: number }
interface Dashboard {
  revenue: {
    summary: Summary; previous: Summary; groupBy: 'DAY' | 'MONTH';
    series: { date: string; revenue: number; paidBookings: number }[];
    topTours?: { tourId: number; tourName: string; tourCode: string; bookings: number; guests: number; revenue: number }[];
  };
  rating: { averageRating: number; totalReviews: number; previousAverageRating: number; previousTotalReviews: number };
  topDestinations?: { name: string; guests: number; bookings: number; revenue: number }[];
  recentBookings?: { bookingCode: string; createdAt: string; contactName: string; tourName: string; departureDate: string; totalAmount: number; bookingStatus: string; paymentStatus?: string }[];
  upcomingSchedules?: { tourName: string; departureDate: string; totalSlots: number; bookedSlots: number }[];
  todo: { awaitingPayment: number; toComplete: number; unrepliedReviews: number; lowUpcoming: number };
}

/** % so với kỳ trước; kỳ trước = 0 → "Mới" thay vì chia cho 0 */
function Delta({ cur, prev }: { cur: number; prev: number }) {
  cur = Number(cur) || 0; prev = Number(prev) || 0;
  const tail = <span className="muted">so với kỳ trước</span>;
  if (prev === 0) return cur === 0 ? <><span className="flat">0%</span> {tail}</> : <><span className="up"><i className="bi bi-arrow-up-short" />Mới</span> <span className="muted">kỳ trước chưa có</span></>;
  const pct = (cur - prev) / prev * 100;
  if (Math.abs(pct) < 0.05) return <><span className="flat">0%</span> {tail}</>;
  return <><span className={pct > 0 ? 'up' : 'down'}><i className={`bi bi-arrow-${pct > 0 ? 'up' : 'down'}-short`} />{fmtPct(Math.abs(pct))}</span> {tail}</>;
}

/** Nhãn trục X ngắn ("05/11", "T5") */
function axisLabels(pts: { date: string }[], byDay: boolean) {
  const multiYear = new Set(pts.map(p => p.date.slice(0, 4))).size > 1;
  return pts.map(p => {
    const [y, m, d] = p.date.split('-');
    return byDay ? `${d}/${m}` : `T${Number(m)}${multiYear ? '/' + y.slice(2) : ''}`;
  });
}

function Kpi({ label, icon, color, value, delta }: { label: string; icon: string; color: string; value: ReactNode; delta: ReactNode }) {
  return (
    <div className="col-xxl-3 col-md-6">
      <div className="card kpi-card">
        <div className="card-body">
          <div className="kpi-label">{label}</div>
          <div className="kpi-row">
            <div className={`kpi-icon ${color}`}><i className={`bi ${icon}`} /></div>
            <div>
              <div className={cx('kpi-value', value == null && 'skeleton')}>{value ?? '000.000'}</div>
              <div className="kpi-delta">{delta}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function DashboardView() {
  const [period, setPeriod] = useState('MONTH');
  const [d, setD] = useState<Dashboard | null>(null);
  const [updated, setUpdated] = useState<ReactNode>('');
  const seq = useRef(0);

  const refresh = useCallback(async () => {
    const s = ++seq.current;   // bấm đổi kỳ liên tục: chỉ lấy kết quả của lần bấm cuối
    try {
      const data = await adminGet<Dashboard>(`/api/admin/dashboard?period=${period}`);
      if (s !== seq.current) return;
      setD(data);
      setUpdated('Cập nhật lúc ' + fmtNow());
    } catch (e) {
      if (s !== seq.current) return;
      console.error(e);
      setUpdated(<span className="text-danger">{errMsg(e)}</span>);
    }
  }, [period]);

  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => {
    const id = setInterval(() => { if (!document.hidden) refresh(); }, AUTO_REFRESH_MS);
    return () => clearInterval(id);
  }, [refresh]);

  const sub = '| ' + PERIOD_TEXT[period];

  /* ----- Biểu đồ ----- */
  const revenueCfg = useMemo<ChartConfiguration | null>(() => {
    if (!d) return null;
    const rev = d.revenue, byDay = rev.groupBy === 'DAY', pts = rev.series;
    const titles = pts.map(p => (byDay ? fmtIsoDate(p.date) : `Tháng ${Number(p.date.slice(5, 7))}/${p.date.slice(0, 4)}`));
    return {
      type: 'bar',
      data: {
        labels: axisLabels(pts, byDay),
        datasets: [
          { type: 'bar', label: 'Doanh thu', data: pts.map(p => Number(p.revenue) || 0), yAxisID: 'y',
            backgroundColor: '#4154f1', borderRadius: 4, barPercentage: pts.length > 12 ? 0.7 : 0.5, order: 1 },
          { type: 'line', label: 'Đơn đã thanh toán', data: pts.map(p => p.paidBookings), yAxisID: 'y1',
            borderColor: '#ff771d', backgroundColor: '#ff771d', borderWidth: 3, tension: 0,
            pointRadius: pts.length > 40 ? 0 : 4, pointHoverRadius: 5, order: 0 },
        ],
      },
      options: {
        interaction: { mode: 'index', intersect: false },
        scales: {
          x: { grid: { display: false }, ticks: { autoSkip: true, autoSkipPadding: 10, maxRotation: 0, font: { size: 11 } } },
          y: { min: 0, title: { display: true, text: 'Doanh thu' }, grid: { color: GRID }, ticks: { callback: v => shortMoney(v) } },
          y1: { min: 0, position: 'right', title: { display: true, text: 'Số đơn' }, grid: { drawOnChartArea: false }, ticks: { precision: 0, callback: v => fmtNum(v) } },
        },
        plugins: {
          legend: { position: 'top', align: 'end', labels: { usePointStyle: true, boxWidth: 8, boxHeight: 8 } },
          tooltip: { callbacks: {
            title: items => titles[items[0].dataIndex],
            label: c => (c.datasetIndex === 0 ? ` Doanh thu: ${fmtMoney(c.raw)}` : ` Đơn đã thanh toán: ${fmtNum(c.raw)} đơn`),
          } },
        },
      },
    } as ChartConfiguration;
  }, [d]);

  // Cùng 4 nhóm với trang Báo cáo. Chú thích vẽ bằng HTML: cột hẹp không bị cắt
  const statusItems = d ? [
    { name: 'Đã thanh toán', count: d.revenue.summary.paidBookings, color: '#2eca6a' },
    { name: 'Chờ thanh toán', count: d.revenue.summary.pendingBookings, color: '#ffbb2c' },
    { name: 'Huỷ (chưa thanh toán)', count: Math.max(d.revenue.summary.cancelledBookings - d.revenue.summary.refundedBookings, 0), color: '#adb5bd' },
    { name: 'Huỷ – đã hoàn tiền', count: d.revenue.summary.refundedBookings, color: '#dc3545' },
  ] : [];
  const statusCfg = useMemo<ChartConfiguration | null>(() => {
    if (!d) return null;
    const total = statusItems.reduce((a, i) => a + i.count, 0);
    return {
      type: 'doughnut',
      data: {
        labels: total ? statusItems.map(i => i.name) : ['Chưa có đơn'],
        datasets: [{ data: total ? statusItems.map(i => i.count) : [1], backgroundColor: total ? statusItems.map(i => i.color) : ['#eef0f6'], borderColor: '#fff', borderWidth: 2 }],
      },
      options: {
        cutout: '66%',
        plugins: { legend: { display: false }, tooltip: { enabled: total > 0, callbacks: { label: c => ` ${c.label}: ${fmtNum(c.raw)} đơn` } } },
      },
      plugins: [centerText(fmtNum(total), 'Tổng đơn'), ...(total ? [arcPercent] : [])],
    } as ChartConfiguration;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d]);

  const dest = d?.topDestinations || [];
  const destCfg = useMemo<ChartConfiguration | null>(() => {
    if (!dest.length) return null;
    return {
      type: 'bar',
      data: { labels: dest.map(x => x.name), datasets: [{ label: 'Lượt khách', data: dest.map(x => x.guests), backgroundColor: '#2eca6a', borderRadius: 4, barPercentage: 0.55 }] },
      options: {
        indexAxis: 'y',
        scales: { x: { min: 0, grid: { color: GRID }, ticks: { precision: 0 } }, y: { grid: { display: false }, ticks: { color: '#444' } } },
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: {
            title: items => dest[items[0].dataIndex].name,
            label: c => { const x = dest[c.dataIndex]; return [` ${fmtNum(x.guests)} khách · ${fmtNum(x.bookings)} đơn`, ` Doanh thu: ${fmtMoney(x.revenue)}`]; },
          } },
        },
      },
      plugins: [barInsideValue],
    } as ChartConfiguration;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d]);

  const s = d?.revenue.summary, p = d?.revenue.previous, r = d?.rating;
  const avg = (v: number) => Number(v).toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  let ratingDelta: ReactNode = null;
  if (r) {
    ratingDelta = <span className="muted">{fmtNum(r.totalReviews)} đánh giá</span>;
    if (r.totalReviews && r.previousTotalReviews) {
      const diff = Math.round((r.averageRating - r.previousAverageRating) * 10) / 10;
      ratingDelta = <>
        {diff === 0 ? <span className="flat">±0</span>
          : <span className={diff > 0 ? 'up' : 'down'}><i className={`bi bi-arrow-${diff > 0 ? 'up' : 'down'}-short`} />{avg(Math.abs(diff))} điểm</span>}
        {' '}<span className="muted">· {fmtNum(r.totalReviews)} đánh giá</span>
      </>;
    }
  }

  const todo = d?.todo;
  const TodoItem = ({ href, icon, n, label, title }: { href: string; icon: string; n?: number; label: string; title: string }) => (
    <Link className={cx('todo-item', (n || 0) > 0 && 'hot')} href={href} title={title}>
      <i className={`bi ${icon}`} /><div className="num">{n == null ? '–' : fmtNum(n)}</div><div className="lbl">{label}</div>
    </Link>
  );

  return (
    <main id="main" className="main">
      <BodyClass name="pg-admin-index" />
      <div className="dash-head">
        <div className="pagetitle">
          <h1>Bảng điều khiển</h1>
          <nav><ol className="breadcrumb mb-0"><li className="breadcrumb-item"><Link href="/admin">Trang chủ</Link></li><li className="breadcrumb-item active">Bảng điều khiển</li></ol></nav>
        </div>
        <div className="text-end">
          <div className="btn-group period-switch" role="group" aria-label="Khoảng thời gian">
            {([['WEEK', '7 ngày'], ['MONTH', '30 ngày'], ['YEAR', '12 tháng']] as const).map(([v, l]) => (
              <span key={v} style={{ display: 'contents' }}>
                <input type="radio" className="btn-check" name="period" id={'p' + v} value={v} checked={period === v} onChange={() => setPeriod(v)} />
                <label className="btn btn-outline-secondary" htmlFor={'p' + v}>{l}</label>
              </span>
            ))}
          </div>
          <div className="updated-at mt-1">{updated}</div>
        </div>
      </div>

      <section className="section dashboard">
        <div className="row">
          <Kpi label="Doanh thu" icon="bi-cash-stack" color="ic-green" value={s ? fmtMoney(s.revenue) : null} delta={s && p && <Delta cur={s.revenue} prev={p.revenue} />} />
          <Kpi label="Đơn đã thanh toán" icon="bi-cart-check" color="ic-blue"
            value={s ? <>{fmtNum(s.paidBookings)} <small className="text-muted fw-semibold fs-6">/ {fmtNum(s.totalBookings)}</small></> : null}
            delta={s && p && <Delta cur={s.paidBookings} prev={p.paidBookings} />} />
          <Kpi label="Lượt khách" icon="bi-person-walking" color="ic-orange" value={s ? fmtNum(s.guests) : null} delta={s && p && <Delta cur={s.guests} prev={p.guests} />} />
          <Kpi label="Điểm đánh giá" icon="bi-star-fill" color="ic-purple"
            value={r ? (r.totalReviews ? <>{avg(r.averageRating)} <small className="text-muted fw-semibold fs-6">/ 5</small></> : '—') : null} delta={ratingDelta} />
        </div>

        <div className="row">
          <div className="col-lg-8">
            <div className="card"><div className="card-body">
              <h5 className="card-title">Doanh thu &amp; đơn đặt <span className="sub">{sub}</span></h5>
              <div className="chart-box"><ChartBox config={revenueCfg} height={330} /></div>
            </div></div>
          </div>
          <div className="col-lg-4">
            <div className="card"><div className="card-body">
              <h5 className="card-title">Tình trạng đơn đặt <span className="sub">{sub}</span></h5>
              <ChartBox config={statusCfg} height={230} />
              <ul className="status-list">
                {statusItems.map(i => (
                  <li key={i.name}><span className="status-dot" style={{ background: i.color }} /><span className="s-name">{i.name}</span><span className="s-count">{fmtNum(i.count)}</span></li>
                ))}
              </ul>
            </div></div>
          </div>
        </div>

        <div className="row">
          <div className="col-lg-8">
            <div className="card"><div className="card-body">
              <div className="d-flex justify-content-between align-items-center">
                <h5 className="card-title">Đơn đặt tour gần đây</h5>
                <Link href="/admin/bookings" className="card-head-link">Xem tất cả <i className="bi bi-arrow-right" /></Link>
              </div>
              <div className="table-responsive">
                <table className="table dash-table">
                  <thead><tr><th>Mã đơn</th><th>Khách hàng</th><th>Tour</th><th>Khởi hành</th><th className="text-end">Tổng tiền</th><th className="text-center">Trạng thái</th></tr></thead>
                  <tbody>
                    {!d ? <tr className="empty-row"><td colSpan={6}>Đang tải...</td></tr>
                      : !(d.recentBookings || []).length ? <tr className="empty-row"><td colSpan={6}>Chưa có đơn đặt tour nào.</td></tr>
                      : d.recentBookings!.map(b => (
                        <tr key={b.bookingCode}>
                          <td><span className="code">{b.bookingCode}</span><div className="text-muted small">{fmtIsoDateTime(b.createdAt)}</div></td>
                          <td className="nowrap">{b.contactName}</td>
                          <td><div className="tour-name" title={b.tourName}>{b.tourName}</div></td>
                          <td className="nowrap">{fmtIsoDate(b.departureDate)}</td>
                          <td className={cx('text-end money', b.bookingStatus === 'CANCELLED' && 'text-muted text-decoration-line-through')}>{fmtMoney(b.totalAmount)}</td>
                          <td className="text-center">
                            <span className={`bk-badge bk-${b.bookingStatus}`}>{STATUS_TEXT[b.bookingStatus] || b.bookingStatus}</span>
                            {b.paymentStatus && <div className={`pay-sub pay-${b.paymentStatus}`}>{PAY_TEXT[b.paymentStatus] || b.paymentStatus}</div>}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div></div>

            <div className="card"><div className="card-body">
              <div className="d-flex justify-content-between align-items-center">
                <h5 className="card-title">Tour bán chạy <span className="sub">{sub}</span></h5>
                <Link href="/admin/reports" className="card-head-link">Báo cáo <i className="bi bi-arrow-right" /></Link>
              </div>
              <div className="table-responsive">
                <table className="table dash-table">
                  <thead><tr><th style={{ width: 50 }}>#</th><th>Tour</th><th className="text-center">Số đơn</th><th className="text-center">Lượt khách</th><th className="text-end">Doanh thu</th></tr></thead>
                  <tbody>
                    {!d ? <tr className="empty-row"><td colSpan={5}>Đang tải...</td></tr>
                      : !(d.revenue.topTours || []).length ? <tr className="empty-row"><td colSpan={5}>Chưa có đơn đã thanh toán trong khoảng này.</td></tr>
                      : d.revenue.topTours!.slice(0, 5).map((t, i) => (
                        <tr key={t.tourId}>
                          <td><span className={cx('rank', i < 3 && 'r' + (i + 1))}>{i + 1}</span></td>
                          <td><Link className="tour-name fw-semibold d-block text-dark text-decoration-none" href={`/admin/tour-form?id=${encodeURIComponent(t.tourId)}&view=true`} title={t.tourName}>{t.tourName}</Link>
                            <div className="text-muted small">{t.tourCode}</div></td>
                          <td className="text-center">{fmtNum(t.bookings)}</td>
                          <td className="text-center">{fmtNum(t.guests)}</td>
                          <td className="text-end money">{fmtMoney(t.revenue)}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div></div>
          </div>

          <div className="col-lg-4">
            <div className="card"><div className="card-body">
              <h5 className="card-title">Cần xử lý</h5>
              <div className="todo-grid">
                <TodoItem href="/admin/bookings" icon="bi-hourglass-split text-warning" n={todo?.awaitingPayment} label="Đơn chờ thanh toán" title="Đơn đang giữ chỗ, sẽ tự huỷ nếu quá hạn thanh toán" />
                <TodoItem href="/admin/bookings" icon="bi-flag text-primary" n={todo?.toComplete} label="Đơn cần hoàn thành" title="Đã thanh toán, tour đã về: bấm Hoàn thành để gửi mail mời đánh giá" />
                <TodoItem href="/admin/reviews" icon="bi-chat-left-text text-success" n={todo?.unrepliedReviews} label="Đánh giá chưa phản hồi" title="Đánh giá đang hiển thị chưa có phản hồi của VietTrip" />
                <TodoItem href="/admin/reports?tab=tours" icon="bi-exclamation-triangle text-danger" n={todo?.lowUpcoming} label="Lịch 7 ngày tới < 50% chỗ" title="Lịch khởi hành 7 ngày tới đã bán dưới 50% chỗ" />
              </div>
            </div></div>

            <div className="card"><div className="card-body">
              <div className="d-flex justify-content-between align-items-center">
                <h5 className="card-title">Lịch khởi hành sắp tới</h5>
                <Link href="/admin/tour-schedules" className="card-head-link">Xem tất cả <i className="bi bi-arrow-right" /></Link>
              </div>
              <div>
                {!d ? <div className="text-center text-muted small py-3">Đang tải...</div>
                  : !(d.upcomingSchedules || []).length ? <div className="text-center text-muted small py-3">Không có lịch khởi hành sắp tới.</div>
                  : d.upcomingSchedules!.map((sc, i) => {
                    const pct = sc.totalSlots ? Math.round(sc.bookedSlots * 100 / sc.totalSlots) : 0;
                    const color = pct >= 80 ? 'bg-success' : pct >= 50 ? 'bg-warning' : 'bg-danger';
                    const left = sc.totalSlots - sc.bookedSlots;
                    return (
                      <div key={i} className="sched-item">
                        <div className="sched-top">
                          <div className="sched-name" title={sc.tourName}>{sc.tourName}</div>
                          <div className="sched-date"><i className="bi bi-calendar3 me-1" />{fmtIsoDate(sc.departureDate)}</div>
                        </div>
                        <div className="sched-seat">
                          <div className="progress"><div className={`progress-bar ${color}`} style={{ width: `${Math.min(pct, 100)}%` }} /></div>
                          <b>{sc.bookedSlots}/{sc.totalSlots}</b>
                          <span className={left <= 0 ? 'text-success fw-semibold' : ''}>{left <= 0 ? 'Hết chỗ' : 'còn ' + left}</span>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div></div>

            <div className="card"><div className="card-body">
              <h5 className="card-title">Điểm đến được đặt nhiều <span className="sub">{sub}</span></h5>
              {d && !dest.length ? <div className="text-center text-muted small py-4">Chưa có đơn đã thanh toán.</div>
                : <ChartBox config={destCfg} height={Math.max(180, dest.length * 38 + 40)} />}
            </div></div>
          </div>
        </div>
      </section>
    </main>
  );
}
