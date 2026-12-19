'use client';
// Chart.js dùng chung cho bảng điều khiển + báo cáo

import { useEffect, useRef } from 'react';
import { Chart, registerables, type ChartConfiguration, type Plugin } from 'chart.js';

Chart.register(...registerables);
Chart.defaults.font.family = 'Open Sans, sans-serif';
Chart.defaults.font.size = 12;
Chart.defaults.color = '#6c757d';
(Chart.defaults.animation as { duration: number }).duration = 400;
Chart.defaults.maintainAspectRatio = false;   // cao theo khung bọc ngoài
Object.assign(Chart.defaults.plugins.tooltip, {
  backgroundColor: '#fff', titleColor: '#012970', bodyColor: '#444', borderColor: '#e3e6f0', borderWidth: 1,
  padding: 10, boxPadding: 4, usePointStyle: true,
});
Chart.defaults.plugins.tooltip.titleFont = { weight: 600 } as never;

export const GRID = '#eef0f5';
export const fmtNum = (n: unknown) => Number(n || 0).toLocaleString('vi-VN');
export const fmtMoneyVN = (n: unknown) => Number(n || 0).toLocaleString('vi-VN') + ' ₫';
export const fmtPct = (v: unknown) => Number(v || 0).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + '%';

/** Rút gọn cho trục biểu đồ: 1,25 tỷ / 45 tr / 150k */
export function shortMoney(v: number | string) {
  const n = Number(v) || 0;
  const f = (x: number, d: number) => x.toLocaleString('vi-VN', { maximumFractionDigits: d });
  if (Math.abs(n) >= 1e9) return f(n / 1e9, 2) + ' tỷ';
  if (Math.abs(n) >= 1e6) return f(n / 1e6, 1) + ' tr';
  if (Math.abs(n) >= 1e3) return f(n / 1e3, 0) + 'k';
  return f(n, 0);
}

/** Chữ ở giữa donut (số to + nhãn nhỏ) */
export const centerText = (value: string, label: string): Plugin => ({
  id: 'centerText',
  afterDraw(chart) {
    const { ctx, chartArea: a } = chart;
    const x = (a.left + a.right) / 2, y = (a.top + a.bottom) / 2;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 22px Nunito, sans-serif';
    ctx.fillStyle = '#012970';
    ctx.fillText(value, x, y - 9);
    ctx.font = '12px Open Sans, sans-serif';
    ctx.fillStyle = '#899bbd';
    ctx.fillText(label, x, y + 14);
    ctx.restore();
  },
});

/** % trên từng phần donut (phần < 4% bỏ để khỏi chồng chữ) */
export const arcPercent: Plugin = {
  id: 'arcPercent',
  afterDatasetsDraw(chart) {
    const data = chart.data.datasets[0].data as number[];
    const total = data.reduce((a, b) => a + b, 0);
    if (!total) return;
    const { ctx } = chart;
    ctx.save();
    ctx.font = '600 11px Open Sans, sans-serif';
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    chart.getDatasetMeta(0).data.forEach((arc, i) => {
      const p = data[i] / total * 100;
      if (p < 4) return;
      const { x, y } = (arc as unknown as { tooltipPosition: () => { x: number; y: number } }).tooltipPosition();
      ctx.fillText(Math.round(p) + '%', x, y);
    });
    ctx.restore();
  },
};

/** Số ở giữa mỗi cột ngang (chữ trắng) */
export const barInsideValue: Plugin = {
  id: 'barInsideValue',
  afterDatasetsDraw(chart) {
    const { ctx } = chart;
    const data = chart.data.datasets[0].data as number[];
    ctx.save();
    ctx.font = '600 11px Open Sans, sans-serif';
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    chart.getDatasetMeta(0).data.forEach((bar, i) => {
      const b = bar as unknown as { x: number; y: number; base: number };
      if (b.x - b.base < 18) return;   // cột quá ngắn không đủ chỗ ghi số
      ctx.fillText(fmtNum(data[i]), (b.x + b.base) / 2, b.y);
    });
    ctx.restore();
  },
};

/** Khung cao h px chứa 1 canvas; config đổi → vẽ lại */
export function ChartBox({ config, height }: { config: ChartConfiguration | null; height: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!ref.current || !config) return;
    const chart = new Chart(ref.current, config);
    return () => chart.destroy();
  }, [config]);
  return <div style={{ position: 'relative', height }}><canvas ref={ref} /></div>;
}
