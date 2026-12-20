import { Flame } from 'lucide-react';
import { useMemo, useState } from 'react';
import { SEASONAL_CURVE, STATS_SERIES } from '../data/mongoliaData';
import type { AppSettings, DistrictStation, StatsRange } from '../types/weather';
import { formatTemp, getAqiTier } from '../utils/formatters';
import { AqiExplainer } from './AqiExplainer';

interface StatsViewProps {
  districts: DistrictStation[];
  settings: AppSettings;
  onOpenAqiTab: () => void;
}

export function StatsView({ districts, settings, onOpenAqiTab }: StatsViewProps) {
  const [range, setRange] = useState<StatsRange>('7d');
  const [selectedPointIdx, setSelectedPointIdx] = useState<number>(0);

  const series = STATS_SERIES[range];

  const kpis = useMemo(() => {
    const avgPm = (series.reduce((s, p) => s + p.pm25, 0) / series.length).toFixed(1);
    const avgNight = Math.round(series.reduce((s, p) => s + p.nightTempC, 0) / series.length);
    return {
      avgTempC: avgNight,
      avgPm25: avgPm,
      peakHour: range === 'winter' ? '21:00' : '20:00',
      correlation: range === '7d' ? 'r = -0.86' : range === '30d' ? 'r = -0.82' : 'r = -0.91',
      deltaNote: range === '7d' ? 'Өмнөх 7 хоногоос -12%' : range === '30d' ? 'Өмнөх сараас -8%' : 'Өвлийн дундаж үзүүлэлт',
    };
  }, [series, range]);

  // Compute SVG chart coordinates
  const chartGeom = useMemo(() => {
    const width = 640;
    const baseBottom = 160;
    const maxPm = Math.max(65, ...series.map((s) => s.pm25));
    const minT = Math.min(-30, ...series.map((s) => s.nightTempC));
    const maxT = Math.max(0, ...series.map((s) => s.nightTempC));
    const tSpan = Math.max(1, maxT - minT);

    const step = width / series.length;
    return series.map((pt, idx) => {
      const cx = Math.round(step * idx + step / 2);
      const barH = Math.max(24, Math.round((pt.pm25 / maxPm) * 124));
      const barY = baseBottom - barH;
      const lineY = Math.round(130 - ((pt.nightTempC - minT) / tSpan) * 90);
      return { cx, barY, barH, lineY, pt };
    });
  }, [series]);

  const linePath = useMemo(() => {
    if (chartGeom.length < 2) return '';
    return chartGeom
      .map((g, i) => `${i === 0 ? 'M' : 'L'} ${g.cx} ${g.lineY}`)
      .join(' ');
  }, [chartGeom]);

  const activePoint = series[Math.min(selectedPointIdx, series.length - 1)] ?? series[0];

  const breakdownDistricts = useMemo(() => {
    return [...districts].sort((a, b) => b.pm25 - a.pm25).slice(0, 5);
  }, [districts]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-11 gap-6 items-start">
      {/* Main Column */}
      <main className="lg:col-span-7 flex flex-col gap-6">
        {/* Header + Timeframe Filter */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-2xl font-semibold text-light-on-surface dark:text-dark-on-surface">
              Дулаан ба утааны статистик
            </h1>
            <span className="font-body text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Агаарын температур бууралт ба хөндийн PM2.5 утааны хамаарал
            </span>
          </div>

          <div
            className="flex items-center gap-1 bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-full p-1 self-start sm:self-auto shrink-0"
            role="group"
            aria-label="Хугацааны муж"
          >
            {(
              [
                { id: '7d', label: '7 хоног' },
                { id: '30d', label: '30 хоног' },
                { id: 'winter', label: 'Өвөл' },
              ] as { id: StatsRange; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setRange(opt.id);
                  setSelectedPointIdx(0);
                }}
                className={`px-3.5 py-1 rounded-full font-mono text-xs whitespace-nowrap shrink-0 transition-colors ${
                  range === opt.id
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-medium'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </header>

        <AqiExplainer compact />

        {/* Top 4 KPIs */}
        <section aria-label="Гол үзүүлэлтүүд" className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
          <div className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-4 flex flex-col gap-1">
            <span className="font-label text-[11px] font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Шөнийн дундаж
            </span>
            <span className="font-headline text-2xl font-semibold text-light-primary dark:text-dark-primary tabular-nums">
              {formatTemp(kpis.avgTempC, settings.tempUnit, true)}
            </span>
            <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Олон жилийн дунджаас -2.1°
            </span>
          </div>

          <div className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-4 flex flex-col gap-1">
            <span className="font-label text-[11px] font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Дундаж PM2.5
            </span>
            <span className="font-headline text-2xl font-semibold text-amber-600 dark:text-warning tabular-nums">
              {kpis.avgPm25}
            </span>
            <span className="font-mono text-[11px] text-emerald-600 dark:text-success">
              {kpis.deltaNote}
            </span>
          </div>

          <div className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-4 flex flex-col gap-1">
            <span className="font-label text-[11px] font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Оргил цаг
            </span>
            <span className="font-headline text-2xl font-semibold text-light-secondary dark:text-dark-secondary tabular-nums">
              {kpis.peakHour}
            </span>
            <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Дундаж 148 AQI
            </span>
          </div>

          <div className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-4 flex flex-col gap-1">
            <span className="font-label text-[11px] font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Хамаарал
            </span>
            <span className="font-headline text-2xl font-semibold text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {kpis.correlation}
            </span>
            <span className="font-mono text-[11px] text-light-primary dark:text-dark-primary">
              Хүчтэй урвуу хамаарал
            </span>
          </div>
        </section>

        {/* Dual-Metric Correlation Chart */}
        <section
          aria-label="Температур ба PM2.5 хамаарлын график"
          className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-5 lg:p-6 flex flex-col gap-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h2 className="font-label text-xs font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Дулааны ачаалал ба PM2.5 (µг/м³)
            </h2>
            <div className="flex items-center gap-4 font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-400" aria-hidden="true" />
                PM2.5 Утаа
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-dark-secondary" aria-hidden="true" />
                Шөнийн дулаан ({settings.tempUnit === 'F' ? '°F' : '°C'})
              </span>
            </div>
          </div>

          <div className="w-full pt-2">
            <svg
              viewBox="0 0 640 195"
              className="w-full h-52 overflow-visible"
              fill="none"
              aria-label="Температур ба PM2.5 утааны хамаарлын график"
            >
              <line x1="0" y1="30" x2="640" y2="30" stroke="#3E484F" strokeWidth="1" strokeDasharray="4 4" opacity="0.45" />
              <line x1="0" y1="80" x2="640" y2="80" stroke="#3E484F" strokeWidth="1" strokeDasharray="4 4" opacity="0.45" />
              <line x1="0" y1="130" x2="640" y2="130" stroke="#3E484F" strokeWidth="1" strokeDasharray="4 4" opacity="0.45" />

              {chartGeom.map((g, idx) => {
                const isSelected = idx === selectedPointIdx;
                const fill = g.pt.pm25 >= 45 ? '#FBBF24' : '#38BDF8';
                return (
                  <g
                    key={g.pt.label}
                    onClick={() => setSelectedPointIdx(idx)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={g.cx - 18}
                      y={g.barY}
                      width={36}
                      height={g.barH}
                      rx={6}
                      fill={fill}
                      opacity={isSelected ? 0.95 : 0.65}
                    />
                    <text
                      x={g.cx}
                      y={184}
                      textAnchor="middle"
                      fill={isSelected ? '#8ED5FF' : '#87929A'}
                      fontFamily="Red Hat Mono, monospace"
                      fontSize="11"
                      fontWeight={isSelected ? '600' : '400'}
                    >
                      {g.pt.label}
                    </text>
                  </g>
                );
              })}

              <path d={linePath} stroke="#FFB95F" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />

              {chartGeom.map((g, idx) => {
                const isSelected = idx === selectedPointIdx;
                return (
                  <circle
                    key={`pt-${g.pt.label}`}
                    cx={g.cx}
                    cy={g.lineY}
                    r={isSelected ? 6 : 4.5}
                    fill="#FFB95F"
                    stroke="#0E131D"
                    strokeWidth={2}
                    onClick={() => setSelectedPointIdx(idx)}
                    className="cursor-pointer"
                  />
                );
              })}
            </svg>
          </div>

          {/* Interactive Selected Point Summary */}
          {activePoint && (
            <div className="pt-3 border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <span className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                {activePoint.label}
              </span>
              <div className="flex items-center gap-4">
                <span>PM2.5: {activePoint.pm25} µg/m³</span>
                <span>AQI: {activePoint.aqi}</span>
                <span className="text-light-secondary dark:text-dark-secondary">
                  Шөнө: {formatTemp(activePoint.nightTempC, settings.tempUnit, true)}
                </span>
              </div>
            </div>
          )}
        </section>

        {/* District Heating vs Smoke Breakdown */}
        <section
          aria-label="Дүүргийн дулаан ба утааны эрчим"
          className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-5 lg:p-6 flex flex-col gap-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-label text-xs font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Дүүргийн дулаан ба утааны эрчим
            </h2>
            <span className="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Шууд харьцуулалт
            </span>
          </div>

          <div className="flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
            {breakdownDistricts.map((d) => {
              const tier = getAqiTier(d.aqi);
              return (
                <div key={d.id} className="py-3 grid grid-cols-12 items-center gap-2 text-sm">
                  <span className="col-span-5 sm:col-span-4 font-label font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                    {d.nameMn.split(' · ')[0]}
                  </span>
                  <span className="col-span-3 font-mono text-xs text-light-primary dark:text-dark-primary tabular-nums">
                    {formatTemp(-19 + d.nightTempOffsetC, settings.tempUnit)} шөнө
                  </span>
                  <span className={`col-span-2 sm:col-span-3 font-mono text-xs tabular-nums ${tier.textClass}`}>
                    {d.pm25} µg/m³
                  </span>
                  <span className="col-span-2 font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant text-right whitespace-nowrap">
                    {d.heatingType === 'Гэр хороолол' ? 'Зуух' : d.heatingType}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      {/* Right Column: Seasonal Heating Curve & Key Finding */}
      <aside
        aria-label="Өвлийн улирлын муруй ба дүгнэлт"
        className="lg:col-span-4 rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-5 lg:p-6 flex flex-col justify-between gap-6 lg:min-h-[calc(100vh-3rem)]"
      >
        <div className="flex flex-col gap-6">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-xs font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Өвлийн улирлын муруй
            </span>
            <span className="font-mono text-xs text-light-primary dark:text-dark-primary">
              10 – 3 сар
            </span>
          </div>

          <div className="flex flex-col gap-4">
            {SEASONAL_CURVE.map((row) => (
              <div key={row.month} className="flex items-center justify-between gap-3">
                <span
                  className={`font-mono text-xs w-12 shrink-0 ${
                    row.highlight
                      ? 'text-light-primary dark:text-dark-primary font-semibold'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  {row.month}
                </span>
                <div className="flex-1 h-2 rounded-full bg-light-surface-container-highest dark:bg-dark-surface-container-highest overflow-hidden">
                  <div className={`h-full rounded-full ${row.barClass}`} style={{ width: `${row.smokePct}%` }} />
                </div>
                <span
                  className={`font-mono text-xs tabular-nums w-12 text-right ${
                    row.highlight
                      ? 'text-light-primary dark:text-dark-primary font-semibold'
                      : 'text-light-on-surface dark:text-dark-on-surface'
                  }`}
                >
                  {formatTemp(row.avgC, settings.tempUnit, true)}
                </span>
              </div>
            ))}
          </div>

          <div className="rounded-[12px] bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-4 flex flex-col gap-2">
            <div className="flex items-center gap-2 text-light-secondary dark:text-dark-secondary">
              <Flame className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="font-label text-xs font-semibold">Халаалтын ачааллын нөлөө</span>
            </div>
            <p className="font-body text-sm leading-relaxed text-light-on-surface-variant dark:text-dark-on-surface-variant">
              -15°C-аас доош 5°C тутамд оройн галлагаа ~22% нэмэгдэж, салхи 6 км/ц-аас бага үед 1,450 м-ээс доош утаа хуримтлагддаг.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenAqiTab}
          className="w-full inline-flex items-center justify-center rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary px-5 py-2.5 font-label text-sm font-semibold hover:opacity-90 transition-opacity whitespace-nowrap"
        >
          Утааны станцуудыг шууд харах
        </button>
      </aside>
    </div>
  );
}
