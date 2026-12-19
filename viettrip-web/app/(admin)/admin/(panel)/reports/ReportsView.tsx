'use client';
/**
 * Báo cáo thống kê — 4 tab dùng chung bộ lọc thời gian, tab nào mở mới gọi API của tab đó
 *   Tổng quan        GET /api/admin/reports/revenue?from=&to=   (+ /revenue/export → .xlsx)
 *   Tour & điểm đến  GET /api/admin/reports/tours?from=&to=
 *   Thanh toán       GET /api/admin/reports/payments?from=&to=
 *   Đánh giá         GET /api/admin/reports/reviews?from=&to=
 * Khoảng + tab lưu trên URL (?preset=&tab= hoặc ?from=&to=&tab=) → F5 / gửi link vẫn đúng
 */

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import type { ChartConfiguration, Plugin } from 'chart.js';
import '@/styles/pages/admin-reports.css';
import BodyClass from '@/components/common/BodyClass';
import Swal from '@/components/common/swal';
import { ChartBox, GRID, arcPercent } from '@/components/admin/charts';
import { apiErrorText } from '@/components/admin/ui';
import { adminGet, getToken } from '@/lib/adminAuth';
import { downloadFile } from '@/lib/api';
import { cx, parseIso, toIso } from '@/lib/format';

const REPORT_API = '/api/admin/reports';
const COLORS = { paid: '#2eca6a', pending: '#ffbb2c', cancelled: '#adb5bd', refunded: '#dc3545' };

/* ---------- Định dạng ---------- */
const nf = new Intl.NumberFormat('vi-VN');
const money = (v: unknown) => nf.format(Math.round(Number(v) || 0)) + ' đ';
const num = (v: unknown) => nf.format(Number(v) || 0);
const pct = (v: unknown) => `${nf.format(Number(v) || 0)}%`;
/** Gọn cho trục biểu đồ: 1.250.000.000 → "1,25 tỷ"; 45.000.000 → "45 tr" */
function moneyShort(v: number | string) {
  const n = Number(v) || 0;
  const f = (x: number, d: number) => new Intl.NumberFormat('vi-VN', { maximumFractionDigits: d }).format(x);
  if (Math.abs(n) >= 1e9) return f(n / 1e9, 2) + ' tỷ';
  if (Math.abs(n) >= 1e6) return f(n / 1e6, 1) + ' tr';
  if (Math.abs(n) >= 1e3) return f(n / 1e3, 0) + 'k';
  return f(n, 0);
}
const vnDate = (s?: string) => (s ? s.split('-').reverse().join('/') : '');
const avgTxt = (v: number) => new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(v);

/* ---------- Khoảng thời gian có sẵn ---------- */
const PRESETS: [string, ReactNode][] = [
  ['7d', '7 ngày qua'], ['30d', '30 ngày qua'], ['this_month', 'Tháng này'], ['last_month', 'Tháng trước'],
  ['this_quarter', 'Quý này'], ['this_year', 'Năm nay'], ['last_year', 'Năm trước'],
  ['custom', <><i className="bi bi-calendar3 me-1" />Tuỳ chỉnh</>],
];
function presetRange(p: string): [string, string] {
  const t = new Date(); t.setHours(0, 0, 0, 0);
  const y = t.getFullYear(), m = t.getMonth();
  const ago = (n: number) => { const d = new Date(t); d.setDate(d.getDate() - n); return d; };
  const r: Record<string, [Date, Date]> = {
    '7d': [ago(6), t], '30d': [ago(29), t], last_month: [new Date(y, m - 1, 1), new Date(y, m, 0)],
    this_quarter: [new Date(y, Math.floor(m / 3) * 3, 1), t], this_year: [new Date(y, 0, 1), t],
    last_year: [new Date(y - 1, 0, 1), new Date(y - 1, 11, 31)],
  };
  const [a, b] = r[p] || [new Date(y, m, 1), t];   // this_month
  return [toIso(a), toIso(b)];
}

const TABS = ['overview', 'tours', 'payments', 'reviews'] as const;
type Tab = typeof TABS[number];
const TAB_PATH: Record<Tab, string> = { overview: 'revenue', tours: 'tours', payments: 'payments', reviews: 'reviews' };

/* ---------- Chart.js: plugin riêng của trang ---------- */
const centerText = (value: string, label: string, size = 22): Plugin => ({
  id: 'centerText',
  afterDraw(chart) {
    const { ctx, chartArea: a } = chart;
    const x = (a.left + a.right) / 2, y = (a.top + a.bottom) / 2;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${size}px Nunito, sans-serif`;
    ctx.fillStyle = '#012970';
    ctx.fillText(value, x, y - 9);
    ctx.font = '12px Open Sans, sans-serif';
    ctx.fillStyle = '#8a93b5';
    ctx.fillText(label, x, y + 14);
    ctx.restore();
  },
});
/** Ghi giá trị ở đầu mỗi cột ngang */
const barValue = (format: (v: number) => string): Plugin => ({
  id: 'barValue',
  afterDatasetsDraw(chart) {
    const { ctx } = chart, data = chart.data.datasets[0].data as number[];
    ctx.save();
    ctx.font = '11px Open Sans, sans-serif';
    ctx.fillStyle = '#333';
    ctx.textBaseline = 'middle';
    chart.getDatasetMeta(0).data.forEach((bar, i) => ctx.fillText(format(data[i]), bar.x + 6, bar.y));
    ctx.restore();
  },
});
const X_TICKS = { autoSkip: true, autoSkipPadding: 10, maxRotation: 0, font: { size: 11 } };
const LEGEND_TOP = { position: 'top' as const, align: 'end' as const, labels: { usePointStyle: true, boxWidth: 8, boxHeight: 8 } };

/** Nhãn trục X ngắn: theo ngày "05/11"; theo tháng "T5" (cùng năm) hoặc "T5/25" (nhiều năm) */
function axisLabels(pts: { date: string }[], byDay: boolean) {
  const multiYear = new Set(pts.map(p => p.date.slice(0, 4))).size > 1;
  return pts.map(p => {
    const [y, m, d] = p.date.split('-');
    return byDay ? `${d}/${m}` : `T${Number(m)}${multiYear ? '/' + y.slice(2) : ''}`;
  });
}
function tooltipTitle(dateStr: string, byDay: boolean) {
  const [y, m] = dateStr.split('-');
  return byDay ? vnDate(dateStr) : `Tháng ${Number(m)}/${y}`;
}

/** "↑ 12,5% so với kỳ trước". inverse = true: tăng là XẤU (hoàn tiền) → đỏ */
function Delta({ cur, prev, inverse = false }: { cur: unknown; prev: unknown; inverse?: boolean }) {
  const c = Number(cur) || 0, p = Number(prev) || 0;
  const tail = <span>so với kỳ trước</span>;
  if (p === 0) {
    return c === 0 ? <><span className="delta flat">0%</span>{tail}</>
      : <><span className={`delta ${inverse ? 'down' : 'up'}`}><i className="bi bi-arrow-up-short" />Mới</span><span>kỳ trước chưa có</span></>;
  }
  const d = (c - p) / p * 100;
  if (Math.abs(d) < 0.05) return <><span className="delta flat">0%</span>{tail}</>;
  const good = inverse ? d < 0 : d > 0;
  const txt = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(Math.abs(d));
  return <><span className={`delta ${good ? 'up' : 'down'}`}><i className={`bi bi-arrow-${d > 0 ? 'up' : 'down'}-short`} />{txt}%</span>{tail}</>;
}

function Kpi({ label, help, icon, bg, color, value, foot, sub, valueStyle }: {
  label: string; help?: string; icon: string; bg: string; color: string; value: ReactNode; foot?: ReactNode; sub?: ReactNode; valueStyle?: CSSProperties;
}) {
  return (
    <div className="col-xl-3 col-md-6">
      <div className="card kpi-card mb-0">
        <div className="card-body">
          <div className="kpi-head">
            <span className="kpi-label">{label}{help && <>{' '}<i className="bi bi-info-circle help-icon ms-1" title={help} /></>}</span>{' '}
            <span className="kpi-icon" style={{ background: bg, color }}><i className={`bi ${icon}`} /></span>
          </div>
          <div className="kpi-value" style={valueStyle}>{value}</div>
          {foot !== undefined && <div className="kpi-foot">{foot}</div>}
          {sub !== undefined && <div className="kpi-sub">{sub}</div>}
        </div>
      </div>
    </div>
  );
}

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

export default function ReportsView() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();

  // Đọc URL một lần khi mở trang
  const init = useMemo(() => {
    const from = sp.get('from'), to = sp.get('to'), t = sp.get('tab') as Tab;
    const tab: Tab = TABS.includes(t) ? t : 'overview';
    const ok = (s: string | null) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);
    if (ok(from) && ok(to)) return { preset: 'custom', from: from!, to: to!, tab };
    const p = sp.get('preset') || '';
    const preset = PRESETS.some(([k]) => k === p) && p !== 'custom' ? p : 'this_month';
    const [f, tt] = presetRange(preset);
    return { preset, from: f, to: tt, tab };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [preset, setPreset] = useState(init.preset);
  const [range, setRange] = useState({ from: init.from, to: init.to });
  const [draft, setDraft] = useState({ from: init.from, to: init.to });
  const [tab, setTab] = useState<Tab>(init.tab);
  const [data, setData] = useState<Partial<Record<Tab, { key: string; d: Any }>>>({});
  const [loadingTab, setLoadingTab] = useState<Partial<Record<Tab, boolean>>>({});
  const [exporting, setExporting] = useState(false);
  const [group, setGroup] = useState<'byLocation' | 'byCategory' | 'byTourClass'>('byLocation');
  const seq = useRef<Record<string, number>>({});
  const key = `${range.from}|${range.to}`;

  // Ghi URL
  useEffect(() => {
    const q = (preset === 'custom' ? `?from=${range.from}&to=${range.to}` : `?preset=${preset}`) + (tab === 'overview' ? '' : `&tab=${tab}`);
    router.replace(pathname + q, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range, tab, preset === 'custom']);

  // Tải tab đang mở nếu chưa có dữ liệu đúng khoảng
  useEffect(() => {
    if (data[tab]?.key === key) return;
    const t = tab, k = key, n = (seq.current[t] = (seq.current[t] || 0) + 1);
    setLoadingTab(x => ({ ...x, [t]: true }));
    adminGet<Any>(`${REPORT_API}/${TAB_PATH[t]}?from=${range.from}&to=${range.to}`)
      .then(d => { if (n === seq.current[t]) setData(x => ({ ...x, [t]: { key: k, d } })); })
      .catch(e => { if (n === seq.current[t]) Swal.fire({ icon: 'error', title: 'Không tải được báo cáo', text: apiErrorText(e, 'Không tải được báo cáo.') }); })
      .finally(() => { if (n === seq.current[t]) setLoadingTab(x => ({ ...x, [t]: false })); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, key]);

  function choosePreset(p: string) {
    setPreset(p);
    if (p === 'custom') { setDraft(range); setTimeout(() => document.getElementById('fromDate')?.focus()); return; }   // chờ bấm Áp dụng
    const [from, to] = presetRange(p);
    setRange({ from, to });
  }
  function applyCustom(e: FormEvent) {
    e.preventDefault();
    const { from, to } = draft;
    if (!from || !to) { Swal.fire({ icon: 'warning', title: 'Chọn đủ từ ngày và đến ngày' }); return; }
    if (from > to) { Swal.fire({ icon: 'warning', title: 'Từ ngày phải trước đến ngày' }); return; }
    if ((parseIso(to).getTime() - parseIso(from).getTime()) / 864e5 + 1 > 366 * 3) { Swal.fire({ icon: 'warning', title: 'Chỉ xem tối đa 3 năm mỗi lần' }); return; }
    setRange({ from, to });
  }
  async function exportExcel() {
    setExporting(true);
    try {
      await downloadFile(`${REPORT_API}/revenue/export?from=${range.from}&to=${range.to}`, getToken(), `bao-cao-doanh-thu_${range.from}_${range.to}.xlsx`);
    } catch (e) {
      Swal.fire({ icon: 'error', title: 'Không xuất được file', text: apiErrorText(e, 'Xuất file thất bại.') });
    } finally {
      setExporting(false);
    }
  }

  // Dữ liệu đang hiển thị của từng tab (giữ bản cũ trong lúc tải bản mới)
  const ov = data.overview?.d, tr = data.tours?.d, pay = data.payments?.d, rv = data.reviews?.d;
  const today = toIso(new Date());

  const caption = (() => {
    if (tab === 'overview' && ov) return <>Đang xem <b>{vnDate(ov.from)} – {vnDate(ov.to)}</b> · so với kỳ trước <b>{vnDate(ov.previousFrom)} – {vnDate(ov.previousTo)}</b></>;
    if (tab === 'reviews' && rv) return <>Đang xem <b>{vnDate(rv.from)} – {vnDate(rv.to)}</b> · so với kỳ trước <b>{vnDate(rv.previousFrom)} – {vnDate(rv.previousTo)}</b></>;
    if ((tab === 'tours' && tr) || (tab === 'payments' && pay)) return <>Đang xem <b>{vnDate(range.from)} – {vnDate(range.to)}</b></>;
    return null;
  })();

  return (
    <main id="main" className="main">
      <BodyClass name="pg-admin-reports" />
      <div className="pagetitle">
        <h1>Báo cáo thống kê</h1>
        <nav>
          <ol className="breadcrumb">
            <li className="breadcrumb-item"><Link href="/admin">Trang chủ</Link></li>
            <li className="breadcrumb-item active">Báo cáo thống kê</li>
          </ol>
        </nav>
      </div>

      <section className={cx('section dashboard', loadingTab.overview && 'is-loading')} id="reportSection">
        <div className="card mb-3">
          <div className="card-body pt-3 pb-3">
            <div className="period-bar">
              <div className="d-flex flex-wrap align-items-center gap-2">
                <div className="preset-group">
                  {PRESETS.map(([k, l]) => (
                    <button key={k} type="button" className={cx('preset-btn', preset === k && 'active')} onClick={() => choosePreset(k)}>{l}</button>
                  ))}
                </div>
                {preset === 'custom' && (
                  <form className="custom-range" noValidate onSubmit={applyCustom}>
                    <input type="date" className="form-control form-control-sm" id="fromDate" aria-label="Từ ngày" max={today} value={draft.from} onChange={e => { const v = e.target.value; setDraft(x => ({ ...x, from: v })); }} />
                    <span className="text-muted">→</span>
                    <input type="date" className="form-control form-control-sm" id="toDate" aria-label="Đến ngày" max={today} value={draft.to} onChange={e => { const v = e.target.value; setDraft(x => ({ ...x, to: v })); }} />
                    <button type="submit" className="btn btn-sm btn-primary">Áp dụng</button>
                  </form>
                )}
              </div>
              {tab === 'overview' && (   // file Excel = số liệu tab Tổng quan
                <button type="button" className="btn btn-sm btn-success" disabled={exporting} onClick={exportExcel}>
                  {exporting ? <span className="spinner-border spinner-border-sm me-1" /> : <i className="bi bi-file-earmark-excel me-1" />}
                  Xuất Excel
                </button>
              )}
            </div>
            <div className="period-caption">{caption}</div>
          </div>
        </div>

        <ul className="nav report-tabs" role="tablist">
          {([['overview', 'bi-graph-up', 'Tổng quan'], ['tours', 'bi-map', 'Tour & điểm đến'], ['payments', 'bi-credit-card', 'Thanh toán'], ['reviews', 'bi-star', 'Đánh giá']] as const).map(([k, icon, l]) => (
            <li key={k} className="nav-item">
              <button type="button" className={cx('nav-link', tab === k && 'active')} onClick={() => setTab(k)}><i className={`bi ${icon} me-1`} />{l}</button>
            </li>
          ))}
        </ul>

        {tab === 'overview' && <Overview r={ov} />}
        {tab === 'tours' && <ToursTab r={tr} loading={!!loadingTab.tours} group={group} setGroup={setGroup} />}
        {tab === 'payments' && <PaymentsTab r={pay} loading={!!loadingTab.payments} />}
        {tab === 'reviews' && <ReviewsTab r={rv} loading={!!loadingTab.reviews} />}
      </section>
    </main>
  );
}

/* ============================================================ TỔNG QUAN */
function Overview({ r }: { r: Any }) {
  const s = r?.summary, p = r?.previous;
  const byDay = r?.groupBy === 'DAY';

  const revenueCfg = useMemo<ChartConfiguration | null>(() => {
    if (!r) return null;
    const pts: Any[] = r.series || [];
    const titles = pts.map(x => tooltipTitle(x.date, byDay));
    return {
      type: 'bar',
      data: {
        labels: axisLabels(pts, byDay),
        datasets: [
          { type: 'bar', label: 'Doanh thu', data: pts.map(x => Number(x.revenue) || 0), yAxisID: 'y', backgroundColor: '#4154f1', borderRadius: 4, barPercentage: pts.length > 12 ? 0.7 : 0.5, order: 1 },
          { type: 'line', label: 'Đơn đã thanh toán', data: pts.map(x => x.paidBookings), yAxisID: 'y1', borderColor: '#ff771d', backgroundColor: '#ff771d', borderWidth: 3, tension: 0,
            pointRadius: pts.length > 40 ? 0 : 4, pointHoverRadius: 5, order: 0 },
        ],
      },
      options: {
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        scales: {
          x: { grid: { display: false }, ticks: X_TICKS },
          y: { min: 0, title: { display: true, text: 'Doanh thu' }, grid: { color: GRID }, ticks: { callback: v => moneyShort(v) } },
          y1: { min: 0, position: 'right', title: { display: true, text: 'Số đơn' }, grid: { drawOnChartArea: false }, ticks: { precision: 0, callback: v => num(v) } },
        },
        plugins: {
          legend: LEGEND_TOP,
          tooltip: { callbacks: {
            title: items => titles[items[0].dataIndex],
            label: c => (c.datasetIndex === 0 ? ` Doanh thu: ${money(c.raw)}` : ` Đơn đã thanh toán: ${num(c.raw)} đơn`),
          } },
        },
      },
    } as ChartConfiguration;
  }, [r, byDay]);

  const items = s ? [
    { name: 'Đã thanh toán', count: s.paidBookings, amount: s.revenue, color: COLORS.paid },
    { name: 'Chờ thanh toán', count: s.pendingBookings, amount: s.pendingAmount, color: COLORS.pending },
    { name: 'Huỷ (chưa thanh toán)', count: Math.max(s.cancelledBookings - s.refundedBookings, 0), amount: null, color: COLORS.cancelled },
    { name: 'Huỷ – đã hoàn tiền', count: s.refundedBookings, amount: s.refundAmount, color: COLORS.refunded },
  ] : [];
  const statusCfg = useMemo<ChartConfiguration | null>(() => {
    if (!s) return null;
    const total = items.reduce((a, i) => a + i.count, 0);
    return {
      type: 'doughnut',
      data: {
        labels: total ? items.map(i => i.name) : ['Chưa có đơn'],
        datasets: [{ data: total ? items.map(i => i.count) : [1], backgroundColor: total ? items.map(i => i.color) : ['#eef0f6'], borderColor: '#fff', borderWidth: 2 }],
      },
      options: {
        maintainAspectRatio: false, cutout: '72%',
        plugins: { legend: { display: false }, tooltip: { enabled: total > 0, callbacks: { label: c => ` ${c.label}: ${num(c.raw)} đơn` } } },
      },
      plugins: [centerText(num(total), 'Tổng đơn')],
    } as ChartConfiguration;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s]);

  const top: Any[] = r?.topTours || [];
  const empty = r && !(r.series || []).some((x: Any) => x.paidBookings > 0);

  return (
    <div className="report-pane">
      <div className="row g-3 mb-3">
        <Kpi label="Doanh thu" help="Tổng tiền các đơn đã thanh toán, tính theo ngày đặt. Không gồm đơn đã hoàn tiền." icon="bi-currency-dollar" bg="#e6f7ee" color="#2eca6a"
          value={s ? money(s.revenue) : '—'} foot={s ? <Delta cur={s.revenue} prev={p.revenue} /> : null}
          sub={s ? (s.paidBookings ? `Trung bình ${money(s.averageOrderValue)} / đơn` : 'Chưa có đơn đã thanh toán') : null} />
        <Kpi label="Đơn đã thanh toán" icon="bi-cart-check" bg="#eef0fd" color="#4154f1"
          value={s ? <>{num(s.paidBookings)} <small>/ {num(s.totalBookings)} đơn</small></> : '—'} foot={s ? <Delta cur={s.paidBookings} prev={p.paidBookings} /> : null}
          sub={s ? (s.totalBookings ? `Tỷ lệ thanh toán ${nf.format(Math.round(s.paidBookings * 1000 / s.totalBookings) / 10)}%` : 'Chưa có đơn nào') : null} />
        <Kpi label="Số khách" icon="bi-people" bg="#fff4e5" color="#ff771d"
          value={s ? num(s.guests) : '—'} foot={s ? <Delta cur={s.guests} prev={p.guests} /> : null} sub="Khách của các đơn đã thanh toán" />
        <Kpi label="Hoàn tiền" help="Đơn bị huỷ sau khi khách đã thanh toán." icon="bi-arrow-counterclockwise" bg="#fdecee" color="#dc3545"
          value={s ? money(s.refundAmount) : '—'} foot={s ? <Delta cur={s.refundAmount} prev={p.refundAmount} inverse /> : null}
          sub={s ? `${num(s.refundedBookings)} đơn hoàn · tỷ lệ huỷ ${nf.format(s.cancelRate)}%` : null} />
      </div>

      <div className="row g-3 mb-3">
        <div className="col-lg-8">
          <div className="card h-100 mb-0">
            <div className="card-body">
              <div className="card-head"><h5 className="card-title">Doanh thu &amp; đơn đặt theo {byDay || !r ? 'ngày' : 'tháng'}</h5></div>
              <div className="chart-box">
                <ChartBox config={revenueCfg} height={340} />
                {empty && <div className="chart-empty"><i className="bi bi-bar-chart" />Chưa có đơn đã thanh toán trong khoảng này</div>}
              </div>
            </div>
          </div>
        </div>
        <div className="col-lg-4">
          <div className="card h-100 mb-0">
            <div className="card-body">
              <h5 className="card-title">Tình trạng đơn đặt {s && <span><span>| {num(s.totalBookings)} đơn</span></span>}</h5>
              <ChartBox config={statusCfg} height={210} />
              <ul className="status-list">
                {items.map(i => (
                  <li key={i.name}><span className="status-dot" style={{ background: i.color }} />
                    <span className="s-name">{i.name}</span><span className="s-count">{num(i.count)}</span>
                    <span className="s-amount">{i.amount != null && i.count ? money(i.amount) : '—'}</span></li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-body">
          <div className="card-head">
            <h5 className="card-title">Top tour doanh thu cao nhất</h5>
            <span className="small text-muted">Tối đa 10 tour · chỉ tính đơn đã thanh toán</span>
          </div>
          <div className="table-responsive">
            <table className="table table-hover top-table mb-0">
              <thead>
                <tr>
                  <th className="text-center" style={{ width: 56 }}>#</th><th>Tour</th><th className="text-end">Lượt đặt</th>
                  <th className="text-end">Số khách</th><th className="text-end">Doanh thu</th><th>Tỷ trọng</th>
                </tr>
              </thead>
              <tbody>
                {r && !top.length && (
                  <tr><td colSpan={6} className="text-center text-muted py-4"><i className="bi bi-inbox fs-3 d-block mb-1 opacity-50" />Chưa có tour nào có đơn đã thanh toán trong khoảng này</td></tr>
                )}
                {top.map((t, i) => (
                  <tr key={t.tourId}>
                    <td className="text-center"><span className={cx('rank', i < 3 && 'r' + (i + 1))}>{i + 1}</span></td>
                    <td>
                      <div className="tour-cell">
                        {t.thumbnailUrl
                          ? <img className="tour-thumb" src={t.thumbnailUrl} alt="" /> // eslint-disable-line @next/next/no-img-element
                          : <span className="tour-thumb"><i className="bi bi-image" /></span>}
                        <div className="min-w-0">
                          <Link className="tour-name" href={`/admin/tour-form?id=${encodeURIComponent(t.tourId)}&view=true`}>{t.tourName}</Link>
                          <span className="code-text">{t.tourCode}</span>
                        </div>
                      </div>
                    </td>
                    <td className="text-end">{num(t.bookings)}</td>
                    <td className="text-end">{num(t.guests)}</td>
                    <td className="text-end fw-bold text-success text-nowrap">{money(t.revenue)}</td>
                    <td className="share-cell">
                      <div className="d-flex align-items-center gap-2">
                        <div className="share-bar"><div style={{ width: `${Math.min(t.share, 100)}%` }} /></div>
                        <span className="small fw-semibold" style={{ minWidth: 44 }}>{nf.format(t.share)}%</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <p className="small text-muted mb-0">
        <i className="bi bi-info-circle me-1" />Mọi số liệu tính theo <b>ngày đặt</b> của đơn. “% so với kỳ trước” so sánh với khoảng thời gian tương ứng ngay trước đó.
      </p>
    </div>
  );
}

/* ============================================================ TOUR & ĐIỂM ĐẾN */
const TOUR_CLASS_TEXT: Record<string, string> = { STANDARD: 'Tiêu chuẩn', BUDGET: 'Tiết kiệm', PREMIUM: 'Cao cấp', GOOD_PRICE: 'Giá tốt' };
const GROUPS = {
  byLocation: { title: 'điểm đến', col: 'Điểm đến', btn: 'Điểm đến' },
  byCategory: { title: 'danh mục', col: 'Danh mục', btn: 'Danh mục' },
  byTourClass: { title: 'dòng tour', col: 'Dòng tour', btn: 'Dòng tour' },
} as const;
const OCC_MAX_TOURS = 12;
/** < 50% đỏ, < 80% vàng, còn lại xanh */
const occColor = (r: number) => (r < 50 ? '#dc3545' : r < 80 ? '#ffbb2c' : '#2eca6a');
const shortName = (s: string, n = 34) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

function EmptyBox({ icon, children }: { icon: string; children: ReactNode }) {
  return <div className="empty-box"><i className={`bi ${icon}`} />{children}</div>;
}

function ToursTab({ r, loading, group, setGroup }: { r: Any; loading: boolean; group: keyof typeof GROUPS; setGroup: (g: keyof typeof GROUPS) => void }) {
  const o = r?.occupancy;
  const occList: Any[] = (r?.tourOccupancy || []).slice(0, OCC_MAX_TOURS);
  const gList: Any[] = r?.[group] || [];
  const gLabel = (i: Any) => (group === 'byTourClass' ? TOUR_CLASS_TEXT[i.label] || i.label : i.label);

  const occCfg = useMemo<ChartConfiguration | null>(() => (!occList.length ? null : {
    type: 'bar',
    data: { labels: occList.map(t => shortName(t.tourName)), datasets: [{ label: 'Lấp đầy', data: occList.map(t => t.occupancyRate), backgroundColor: occList.map(t => occColor(t.occupancyRate)), borderRadius: 4, barPercentage: 0.6 }] },
    options: {
      maintainAspectRatio: false, indexAxis: 'y', layout: { padding: { right: 44 } },   // chừa chỗ cho số % ở đầu cột 100%
      scales: {
        x: { min: 0, max: 100, ticks: { stepSize: 20, callback: v => `${v}%`, color: '#8a93b5' }, grid: { color: GRID } },
        y: { grid: { display: false }, ticks: { color: '#444' } },
      },
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: {
          title: items => occList[items[0].dataIndex].tourName,
          label: c => { const t = occList[c.dataIndex]; return [` Lấp đầy: ${pct(t.occupancyRate)}`, ` ${num(t.bookedSlots)} / ${num(t.totalSlots)} chỗ · ${num(t.schedules)} lịch khởi hành`]; },
        } },
      },
    },
    plugins: [barValue(v => pct(v))],
  } as ChartConfiguration), [r]);   // eslint-disable-line react-hooks/exhaustive-deps

  const groupCfg = useMemo<ChartConfiguration | null>(() => (!gList.length ? null : {
    type: 'bar',
    data: { labels: gList.map(i => shortName(gLabel(i), 24)), datasets: [{ label: 'Doanh thu', data: gList.map(i => Number(i.revenue) || 0), backgroundColor: '#4154f1', borderRadius: 4, barPercentage: 0.6 }] },
    options: {
      maintainAspectRatio: false, indexAxis: 'y',
      scales: {
        x: { min: 0, ticks: { callback: v => moneyShort(v), color: '#8a93b5' }, grid: { color: GRID } },
        y: { grid: { display: false }, ticks: { color: '#444' } },
      },
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: {
          title: items => gLabel(gList[items[0].dataIndex]),
          label: c => { const i = gList[c.dataIndex]; return [` Doanh thu: ${money(i.revenue)} (${pct(i.share)})`, ` ${num(i.bookings)} đơn · ${num(i.guests)} khách`]; },
        } },
      },
    },
  } as ChartConfiguration), [r, group]);   // eslint-disable-line react-hooks/exhaustive-deps

  const low: Any[] = r?.lowUpcomingSchedules || [];
  return (
    <div className={cx('report-pane', loading && 'tab-loading')}>
      <p className="tab-note"><i className="bi bi-info-circle me-1" />Tỷ lệ lấp đầy tính theo <b>ngày khởi hành</b> (không gồm lịch đã huỷ). Doanh thu theo nhóm tính theo <b>ngày đặt</b>, chỉ đơn đã thanh toán — khớp tab Tổng quan.</p>
      <div className="row g-3 mb-3">
        <Kpi label="Tỷ lệ lấp đầy" help="Số chỗ đã có khách / tổng số chỗ của các lịch khởi hành trong khoảng." icon="bi-pie-chart" bg="#eef0fd" color="#4154f1"
          value={o?.schedules ? pct(o.occupancyRate) : '—'} valueStyle={o?.schedules ? { color: occColor(o.occupancyRate) } : undefined}
          sub={o ? (o.schedules ? `${num(o.bookedSlots)} / ${num(o.totalSlots)} chỗ đã có khách` : 'Không có lịch khởi hành') : null} />
        <Kpi label="Lịch khởi hành" icon="bi-calendar-event" bg="#fff4e5" color="#ff771d" value={o ? num(o.schedules) : '—'} sub="Trong khoảng đang xem" />
        <Kpi label="Kín chỗ" icon="bi-check2-circle" bg="#e6f7ee" color="#2eca6a" value={o ? num(o.fullSchedules) : '—'} sub="Lịch đã bán hết 100% chỗ" />
        <Kpi label="Lấp đầy dưới 50%" icon="bi-exclamation-triangle" bg="#fdecee" color="#dc3545" value={o ? num(o.lowSchedules) : '—'} sub="Lịch cần đẩy bán / khuyến mãi" />
      </div>

      <div className="row g-3 mb-3">
        <div className="col-lg-7">
          <div className="card h-100 mb-0">
            <div className="card-body">
              <div className="card-head"><h5 className="card-title">Tỷ lệ lấp đầy theo tour</h5><span className="small text-muted">Thấp nhất ở trên</span></div>
              {r && !occList.length ? <EmptyBox icon="bi-calendar-x">Không có lịch khởi hành trong khoảng này</EmptyBox>
                : <ChartBox config={occCfg} height={Math.max(220, occList.length * 36 + 50)} />}
            </div>
          </div>
        </div>
        <div className="col-lg-5">
          <div className="card h-100 mb-0">
            <div className="card-body">
              <div className="card-head">
                <h5 className="card-title">Lịch sắp khởi hành ít khách</h5>
                <Link href="/admin/tour-schedules" className="small">Lịch khởi hành <i className="bi bi-arrow-right" /></Link>
              </div>
              {r && !low.length && <EmptyBox icon="bi-calendar-check">Không có lịch sắp khởi hành trong khoảng này</EmptyBox>}
              {low.map((s, i) => (
                <div key={s.scheduleId ?? i} className="sched-item">
                  <div className="sched-top">
                    <span className="sched-name" title={s.tourName}>{s.tourName}</span>
                    <span className="sched-date"><i className="bi bi-calendar3 me-1" />{vnDate(s.departureDate)}</span>
                  </div>
                  <div className="sched-bar">
                    <div className="progress"><div className="progress-bar" style={{ width: `${Math.min(s.occupancyRate, 100)}%`, background: occColor(s.occupancyRate) }} /></div>
                    <b>{num(s.bookedSlots)}/{num(s.totalSlots)}</b><span>{pct(s.occupancyRate)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-body">
          <div className="card-head">
            <h5 className="card-title">Doanh thu theo <span>{GROUPS[group].title}</span></h5>
            <div className="seg" role="group" aria-label="Nhóm theo">
              {(Object.keys(GROUPS) as (keyof typeof GROUPS)[]).map(g => (
                <button key={g} type="button" className={cx(group === g && 'active')} onClick={() => setGroup(g)}>{GROUPS[g].btn}</button>
              ))}
            </div>
          </div>
          <div className="row g-3 align-items-start">
            <div className="col-lg-6">
              {r && !gList.length ? <EmptyBox icon="bi-bar-chart">Chưa có đơn đã thanh toán trong khoảng này</EmptyBox>
                : <ChartBox config={groupCfg} height={Math.max(220, gList.length * 36 + 50)} />}
            </div>
            <div className="col-lg-6">
              <div className="table-responsive">
                <table className="table table-hover mini-table mb-0">
                  <thead><tr><th>{GROUPS[group].col}</th><th className="text-end">Đơn</th><th className="text-end">Khách</th><th className="text-end">Doanh thu</th><th className="text-end">Tỷ trọng</th></tr></thead>
                  <tbody>
                    {r && !gList.length && <tr><td colSpan={5} className="text-center text-muted py-4">Chưa có dữ liệu</td></tr>}
                    {gList.map((i, k) => (
                      <tr key={k}>
                        <td className="fw-semibold">{gLabel(i)}</td>
                        <td className="text-end">{num(i.bookings)}</td>
                        <td className="text-end">{num(i.guests)}</td>
                        <td className="text-end fw-semibold text-success text-nowrap">{money(i.revenue)}</td>
                        <td className="text-end">{pct(i.share)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================ THANH TOÁN */
const METHOD_INFO: Record<string, { text: string; color: string }> = {
  BANK_TRANSFER: { text: 'Chuyển khoản', color: '#0f9d8a' },
  VNPAY: { text: 'VNPAY', color: '#005baa' },
};
const methodInfo = (m: string) => METHOD_INFO[m] || { text: m, color: '#adb5bd' };

function PaymentsTab({ r, loading }: { r: Any; loading: boolean }) {
  const m = (k: string) => r?.methods?.find((x: Any) => x.method === k) || { transactions: 0, amount: 0, share: 0 };
  const bank = m('BANK_TRANSFER'), vnpay = m('VNPAY');
  const byDay = r?.groupBy === 'DAY';

  const barCfg = useMemo<ChartConfiguration | null>(() => {
    if (!r) return null;
    const pts: Any[] = r.series || [];
    const titles = pts.map(x => tooltipTitle(x.date, byDay));
    const bp = pts.length > 12 ? 0.7 : 0.5;
    return {
      type: 'bar',
      data: {
        labels: axisLabels(pts, byDay),
        datasets: [
          { label: METHOD_INFO.BANK_TRANSFER.text, data: pts.map(x => Number(x.bankTransfer) || 0), backgroundColor: METHOD_INFO.BANK_TRANSFER.color, barPercentage: bp },
          { label: METHOD_INFO.VNPAY.text, data: pts.map(x => Number(x.vnpay) || 0), backgroundColor: METHOD_INFO.VNPAY.color, barPercentage: bp },
        ],
      },
      options: {
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        scales: {
          x: { stacked: true, grid: { display: false }, ticks: X_TICKS },
          y: { stacked: true, min: 0, grid: { color: GRID }, ticks: { callback: v => moneyShort(v) } },
        },
        plugins: {
          legend: LEGEND_TOP,
          tooltip: { callbacks: { title: items => titles[items[0].dataIndex], label: c => ` ${c.dataset.label}: ${money(c.raw)}` } },
        },
      },
    } as ChartConfiguration;
  }, [r, byDay]);

  const list: Any[] = r?.methods || [];
  const donutCfg = useMemo<ChartConfiguration | null>(() => {
    if (!r) return null;
    const total = list.reduce((a, x) => a + (Number(x.amount) || 0), 0);
    return {
      type: 'doughnut',
      data: {
        labels: total ? list.map(x => methodInfo(x.method).text) : ['Chưa có giao dịch'],
        datasets: [{ data: total ? list.map(x => Number(x.amount) || 0) : [1], backgroundColor: total ? list.map(x => methodInfo(x.method).color) : ['#eef0f6'], borderColor: '#fff', borderWidth: 2 }],
      },
      options: {
        maintainAspectRatio: false, cutout: '68%',
        plugins: { legend: { display: false }, tooltip: { enabled: total > 0, callbacks: { label: c => ` ${c.label}: ${money(c.raw)}` } } },
      },
      plugins: [centerText(total ? moneyShort(total) : '0', 'Tổng tiền', 18), ...(total ? [arcPercent] : [])],
    } as ChartConfiguration;
  }, [r]);   // eslint-disable-line react-hooks/exhaustive-deps

  const decided = r ? r.vnpaySuccess + r.vnpayFailed : 0;
  const gateways: Any[] = r?.gateways || [];
  const totalAmount = Number(r?.totalAmount) || 0;
  const empty = r && !(r.series || []).some((x: Any) => x.transactions > 0);

  return (
    <div className={cx('report-pane', loading && 'tab-loading')}>
      <p className="tab-note"><i className="bi bi-info-circle me-1" />Tính theo <b>thời điểm tiền về</b>, chỉ giao dịch thành công — gồm cả đơn sau đó bị huỷ, hoàn tiền (tiền đã về tài khoản).</p>
      <div className="row g-3 mb-3">
        <Kpi label="Tiền đã nhận" icon="bi-cash-stack" bg="#e6f7ee" color="#2eca6a" value={r ? money(r.totalAmount) : '—'} sub={r ? `${num(r.totalTransactions)} giao dịch thành công` : null} />
        <Kpi label="Chuyển khoản" icon="bi-bank" bg="#e0f2f1" color="#0f9d8a" value={r ? money(bank.amount) : '—'} sub={r ? `${pct(bank.share)} · ${num(bank.transactions)} giao dịch` : null} />
        <Kpi label="VNPAY" icon="bi-wallet2" bg="#e7effa" color="#005baa" value={r ? money(vnpay.amount) : '—'} sub={r ? `${pct(vnpay.share)} · ${num(vnpay.transactions)} giao dịch` : null} />
        <Kpi label="VNPAY thành công" help="Số lần khách mở cổng VNPAY và trả tiền thành công / (thành công + thất bại). Không tính lần đang chờ." icon="bi-speedometer2" bg="#fff4e5" color="#ff771d"
          value={decided ? pct(r.vnpaySuccessRate) : '—'}
          sub={r ? (r.vnpayAttempts ? `${num(r.vnpaySuccess)} thành công · ${num(r.vnpayFailed)} thất bại${r.vnpayPending ? ` · ${num(r.vnpayPending)} đang chờ` : ''}` : 'Chưa có lần thanh toán VNPAY nào') : null} />
      </div>

      <div className="row g-3 mb-3">
        <div className="col-lg-8">
          <div className="card h-100 mb-0">
            <div className="card-body">
              <h5 className="card-title">Tiền nhận theo {byDay || !r ? 'ngày' : 'tháng'}</h5>
              <div className="chart-box">
                <ChartBox config={barCfg} height={340} />
                {empty && <div className="chart-empty"><i className="bi bi-bar-chart" />Chưa có giao dịch thành công trong khoảng này</div>}
              </div>
            </div>
          </div>
        </div>
        <div className="col-lg-4">
          <div className="card h-100 mb-0">
            <div className="card-body">
              <h5 className="card-title">Tỷ trọng phương thức</h5>
              <ChartBox config={donutCfg} height={240} />
              <ul className="status-list">
                {list.map(x => {
                  const info = methodInfo(x.method);
                  return (
                    <li key={x.method}><span className="status-dot" style={{ background: info.color }} />
                      <span className="flex-grow-1" style={{ minWidth: 0 }}>
                        <span className="d-block text-dark">{info.text}</span>
                        <span className="d-block small text-muted">{money(x.amount)} · {num(x.transactions)} giao dịch</span>
                      </span>
                      <span className="s-count">{pct(x.share)}</span></li>
                  );
                })}
              </ul>
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-body">
          <h5 className="card-title">Theo ngân hàng / cổng thanh toán</h5>
          <div className="table-responsive">
            <table className="table table-hover mini-table mb-0">
              <thead><tr><th>Phương thức</th><th>Ngân hàng / Cổng</th><th className="text-end">Giao dịch</th><th className="text-end">Số tiền</th><th style={{ minWidth: 160 }}>Tỷ trọng</th></tr></thead>
              <tbody>
                {r && !gateways.length && <tr><td colSpan={5} className="text-center text-muted py-4">Chưa có giao dịch thành công trong khoảng này</td></tr>}
                {gateways.map((g, i) => {
                  const share = totalAmount ? Math.round(Number(g.amount) * 1000 / totalAmount) / 10 : 0;
                  const info = methodInfo(g.method);
                  return (
                    <tr key={i}>
                      <td className="text-nowrap"><span className="method-dot" style={{ background: info.color }} />{info.text}</td>
                      <td className="fw-semibold">{g.gateway}</td>
                      <td className="text-end">{num(g.transactions)}</td>
                      <td className="text-end fw-semibold text-success text-nowrap">{money(g.amount)}</td>
                      <td>
                        <div className="d-flex align-items-center gap-2">
                          <div className="share-bar"><div style={{ width: `${Math.min(share, 100)}%`, background: info.color }} /></div>
                          <span className="small fw-semibold" style={{ minWidth: 44 }}>{pct(share)}</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================ ĐÁNH GIÁ */
const STAR_COLOR: Record<number, string> = { 5: '#2eca6a', 4: '#8bd17c', 3: '#ffbb2c', 2: '#ff8a4c', 1: '#dc3545' };
/** 4,3 → ★★★★½ : đủ sao nếu ≥ i − 0,25; nửa sao nếu ≥ i − 0,75 */
const Stars = ({ avg }: { avg: number }) => (
  <>{[1, 2, 3, 4, 5].map(i => <i key={i} className={avg >= i - 0.25 ? 'bi bi-star-fill' : avg >= i - 0.75 ? 'bi bi-star-half' : 'bi bi-star-fill off'} />)}</>
);
/** Điểm TB so kỳ trước: chênh theo ĐIỂM (+0,3 điểm), không theo % */
function AvgDelta({ cur, prev, prevCount }: { cur: number; prev: number; prevCount: number }) {
  if (!prevCount) return <span>kỳ trước chưa có đánh giá</span>;
  const d = Math.round((cur - prev) * 10) / 10;
  if (d === 0) return <><span className="delta flat">±0</span><span>so với kỳ trước</span></>;
  const txt = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 1 }).format(Math.abs(d));
  return <><span className={`delta ${d > 0 ? 'up' : 'down'}`}><i className={`bi bi-arrow-${d > 0 ? 'up' : 'down'}-short`} />{txt} điểm</span><span>so với kỳ trước</span></>;
}

function ReviewsTab({ r, loading }: { r: Any; loading: boolean }) {
  const has = r?.totalReviews > 0;
  const list: Any[] = r?.attentionTours || [];
  return (
    <div className={cx('report-pane', loading && 'tab-loading')}>
      <p className="tab-note"><i className="bi bi-info-circle me-1" />Tính theo <b>ngày khách gửi đánh giá</b>, chỉ đánh giá đang hiển thị (đánh giá đã bị ẩn vì vi phạm không tính).</p>
      <div className="row g-3 mb-3">
        <Kpi label="Đánh giá mới" icon="bi-chat-square-text" bg="#eef0fd" color="#4154f1"
          value={r ? num(r.totalReviews) : '—'} foot={r ? <Delta cur={r.totalReviews} prev={r.previousTotalReviews} /> : null} />
        <Kpi label="Điểm trung bình" icon="bi-star-fill" bg="#fff4d6" color="#f5a524"
          value={has ? <>{avgTxt(r.averageRating)} <small>/ 5</small></> : '—'}
          foot={has ? <AvgDelta cur={r.averageRating} prev={r.previousAverageRating} prevCount={r.previousTotalReviews} /> : null} />
        <Kpi label="Hài lòng (4–5★)" icon="bi-emoji-smile" bg="#e6f7ee" color="#2eca6a"
          value={has ? pct(r.positiveRate) : '—'}
          sub={r ? (has ? <>Đánh giá xấu (1–2★): <b className={cx(r.negativeRate > 0 && 'text-danger')}>{pct(r.negativeRate)}</b></> : 'Chưa có đánh giá') : null} />
        <Kpi label="Chưa phản hồi" icon="bi-reply" bg="#fdecee" color="#dc3545"
          value={r ? num(r.unreplied) : '—'} valueStyle={r?.unreplied ? { color: '#dc3545' } : undefined}
          sub={<Link href="/admin/reviews">Xem &amp; phản hồi <i className="bi bi-arrow-right" /></Link>} />
      </div>

      <div className="row g-3 mb-3">
        <div className="col-lg-5">
          <div className="card h-100 mb-0">
            <div className="card-body">
              <h5 className="card-title">Phân bố số sao</h5>
              <div className="d-flex align-items-center gap-3 mb-2">
                <div className="avg-big">{has ? avgTxt(r.averageRating) : '0'}</div>
                <div>
                  <div className="avg-stars"><Stars avg={has ? r.averageRating : 0} /></div>
                  <div className="small text-muted">{r ? `${num(r.totalReviews)} đánh giá` : ''}</div>
                </div>
              </div>
              <div>
                {(r?.distribution || []).map((d: Any) => (
                  <div key={d.star} className="star-row">
                    <span className="lbl">{d.star} <i className="bi bi-star-fill" /></span>
                    <div className="bar"><div style={{ width: `${d.percent}%`, background: STAR_COLOR[d.star] }} /></div>
                    <span className="cnt">{num(d.count)} · {pct(d.percent)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
        <div className="col-lg-7">
          <div className="card h-100 mb-0">
            <div className="card-body">
              <div className="card-head">
                <h5 className="card-title">Tour cần chú ý</h5>
                <span className="small text-muted">{r ? `Tour có từ ${r.minReviews} đánh giá trong kỳ · % xấu cao nhất ở trên` : ''}</span>
              </div>
              <div className="table-responsive">
                <table className="table table-hover mini-table mb-0">
                  <thead><tr><th>Tour</th><th className="text-end">Đánh giá</th><th className="text-end">Điểm TB</th><th className="text-end">1–2★</th><th className="text-end">4–5★</th><th /></tr></thead>
                  <tbody>
                    {r && !list.length && (
                      <tr><td colSpan={6} className="text-center text-muted py-4"><i className="bi bi-inbox fs-4 d-block mb-1 opacity-50" />Chưa có tour nào đủ {r.minReviews} đánh giá trong khoảng này</td></tr>
                    )}
                    {list.map(t => {
                      const negStyle: CSSProperties = t.negativeRate >= 30 ? { background: '#fdecee', color: '#c42b3c' }
                        : t.negativeRate > 0 ? { background: '#fff4e5', color: '#b25e00' } : { background: '#f1f3f9', color: '#6c757d' };
                      return (
                        <tr key={t.tourId}>
                          <td><div className="fw-semibold text-truncate" style={{ maxWidth: 260 }} title={t.tourName}>{t.tourName}</div><span className="code-text">{t.tourCode}</span></td>
                          <td className="text-end">{num(t.reviews)}</td>
                          <td className="text-end text-nowrap fw-semibold"><i className="bi bi-star-fill" style={{ color: '#f5a524' }} /> {avgTxt(t.averageRating)}</td>
                          <td className="text-end"><span className="neg-badge" style={negStyle}>{pct(t.negativeRate)}</span></td>
                          <td className="text-end">{pct(t.positiveRate)}</td>
                          <td className="text-end"><Link href={`/admin/reviews?tourId=${encodeURIComponent(t.tourId)}`} className="small text-nowrap">Xem <i className="bi bi-arrow-right" /></Link></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
