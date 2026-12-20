import {
  AlertTriangle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Compass,
  Droplets,
  Eye,
  Gauge,
  RefreshCw,
  Search,
  Snowflake,
  Sunrise,
  Thermometer,
  Wind,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { MONGOLIA_SOUMS } from '../data/mongoliaAimagsSoums';
import type {
  AirReadingPoint,
  AppSettings,
  AppTab,
  CityWeatherData,
  SoumLocation,
} from '../types/weather';
import {
  formatPressure,
  formatTemp,
  formatWind,
  getAqiTier,
  windDegToCompassMn,
} from '../utils/formatters';
import { matchesMongolianQuery } from '../utils/searchMn';
import { AqiExplainer } from './AqiExplainer';
import { WeatherIcon, WinterSunEmblem } from './WeatherIcon';

interface WeatherViewProps {
  cities: CityWeatherData[];
  selectedCity: CityWeatherData;
  onSelectCity: (cityId: string) => void;
  onSelectSoum: (soum: SoumLocation) => void;
  onNavigateTab: (tab: AppTab) => void;
  onCheckMyLocationSmoke: () => void;
  settings: AppSettings;
  isLive: boolean;
  isLoading: boolean;
  updatedAtMn: string;
  ubDateStr: string;
  airHistory: AirReadingPoint[];
  onRefresh: () => void;
}

export function WeatherView({
  cities,
  selectedCity,
  onSelectCity,
  onSelectSoum,
  onNavigateTab,
  onCheckMyLocationSmoke,
  settings,
  isLive,
  isLoading,
  updatedAtMn,
  ubDateStr,
  airHistory,
  onRefresh,
}: WeatherViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [selectedHourIdx, setSelectedHourIdx] = useState(0); // Current hour default
  const [selectedDayIdx, setSelectedDayIdx] = useState<number | null>(null);
  const [showExtraConditions, setShowExtraConditions] = useState(false);
  const [bgImgFailed, setBgImgFailed] = useState(false);

  const searchWrapRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const hourlyScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setDropdownOpen(true);
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape') {
        setDropdownOpen(false);
      }
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const filteredCities = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return cities;
    return cities.filter((c) =>
      matchesMongolianQuery(q, c.nameMn, c.aimagNameMn, c.regionMn, c.id)
    );
  }, [cities, searchQuery]);

  const filteredSoums = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return [];
    return MONGOLIA_SOUMS.filter((s) =>
      matchesMongolianQuery(q, s.nameMn, s.aimagNameMn, s.regionMn)
    ).slice(0, 16);
  }, [searchQuery]);

  const aqiTier = getAqiTier(selectedCity.aqi);
  const hourlyList = selectedCity.hourly;
  const safeHourIdx = selectedHourIdx < hourlyList.length ? selectedHourIdx : 0;
  const activeHour = hourlyList[safeHourIdx] ?? hourlyList[0];

  const HOUR_COL_PX = 84;
  const HOUR_GAP_PX = 10;
  const hourlyStripWidth = Math.max(
    540,
    hourlyList.length * HOUR_COL_PX + Math.max(0, hourlyList.length - 1) * HOUR_GAP_PX
  );

  // Dynamic SVG curve aligned 1:1 above each 1-hour slot column
  const curvePoints = useMemo(() => {
    if (hourlyList.length === 0) return [];
    const temps = hourlyList.map((h) => h.tempC);
    const minT = Math.min(...temps);
    const maxT = Math.max(...temps);
    const span = Math.max(1, maxT - minT);
    return hourlyList.map((slot, i) => {
      const norm = (slot.tempC - minT) / span;
      const y = 38 - norm * 28;
      const x = i * (HOUR_COL_PX + HOUR_GAP_PX) + HOUR_COL_PX / 2;
      return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)), slot };
    });
  }, [hourlyList]);

  const curvePathD = useMemo(() => {
    if (curvePoints.length < 2) return '';
    let d = `M ${curvePoints[0].x} ${curvePoints[0].y}`;
    for (let i = 1; i < curvePoints.length; i++) {
      const prev = curvePoints[i - 1];
      const curr = curvePoints[i];
      const cx = (prev.x + curr.x) / 2;
      d += ` C ${cx} ${prev.y}, ${cx} ${curr.y}, ${curr.x} ${curr.y}`;
    }
    return d;
  }, [curvePoints]);

  // Weekly absolute min/max for proportional temperature bars
  const weekBounds = useMemo(() => {
    const mins = selectedCity.daily.map((d) => d.minC);
    const maxs = selectedCity.daily.map((d) => d.maxC);
    const absMin = Math.min(...mins);
    const absMax = Math.max(...maxs);
    return { absMin, span: Math.max(1, absMax - absMin) };
  }, [selectedCity.daily]);

  const coldAlertTriggered = settings.extremeColdAlert && selectedCity.currentTempC <= -25;
  const smokeAlertTriggered = settings.smokeAlert && selectedCity.aqi >= 100;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-11 gap-6 items-start">
      {/* Main Column */}
      <main className="lg:col-span-7 flex flex-col gap-6">
        {/* Top Search & Live Station Metadata */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative">
          <div ref={searchWrapRef} className="relative w-full sm:max-w-md">
            <form
              role="search"
              onSubmit={(e) => {
                e.preventDefault();
                if (filteredCities[0]) {
                  onSelectCity(filteredCities[0].id);
                  setDropdownOpen(false);
                  setSearchQuery('');
                } else if (filteredSoums[0]) {
                  onSelectSoum(filteredSoums[0]);
                  setDropdownOpen(false);
                  setSearchQuery('');
                }
              }}
              className="flex items-center gap-2.5 w-full rounded-[10px] bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-4 py-2.5 focus-within:border-light-primary dark:focus-within:border-dark-primary transition-colors"
            >
              <Search className="w-4 h-4 text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0" aria-hidden="true" />
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onFocus={() => setDropdownOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setDropdownOpen(true);
                }}
                aria-label="Аймаг, хот, сум хайх"
                placeholder="Аймаг, сум хайх (жишээ: Хархорин, Өлгий)..."
                autoComplete="off"
                className="w-full bg-transparent border-0 p-0 font-body text-sm text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:outline-none focus:ring-0"
              />
              <kbd className="hidden sm:inline-block font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant bg-light-surface-container dark:bg-dark-surface-container px-2 py-0.5 rounded-[6px] border border-light-outline-variant dark:border-dark-outline-variant shrink-0">
                ⌘K
              </kbd>
            </form>

            {dropdownOpen && (
              <div className="absolute top-full left-0 mt-2 w-full z-30 rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-2 shadow-xl flex flex-col gap-1 max-h-80 overflow-y-auto">
                <div className="px-3 py-1.5 flex items-center justify-between text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <span>Аймаг, сумдын станцууд ({MONGOLIA_SOUMS.length} сум)</span>
                  <span className="font-mono">UTC+8</span>
                </div>
                {filteredCities.length === 0 && filteredSoums.length === 0 ? (
                  <div className="px-3 py-4 text-center text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    «{searchQuery}» аймаг, сум олдсонгүй
                  </div>
                ) : (
                  <>
                    {filteredCities.map((city) => {
                      const isSelected = city.id === selectedCity.id;
                      return (
                        <button
                          key={city.id}
                          type="button"
                          onClick={() => {
                            onSelectCity(city.id);
                            setDropdownOpen(false);
                            setSearchQuery('');
                          }}
                          className={`w-full flex items-center justify-between px-3 py-2.5 rounded-[10px] text-left transition-colors ${
                            isSelected
                              ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface'
                              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high hover:text-light-on-surface dark:hover:text-dark-on-surface'
                          }`}
                        >
                          <div className="flex flex-col">
                            <span className="font-body text-sm font-semibold">{city.nameMn}</span>
                            <span className="font-body text-xs opacity-75">{city.regionMn}</span>
                          </div>
                          <div className="flex items-center gap-3 font-mono tabular-nums">
                            <span className={`text-xs ${getAqiTier(city.aqi).textClass}`}>
                              {city.aqi} AQI
                            </span>
                            <span className="text-sm font-medium text-light-primary dark:text-dark-primary">
                              {formatTemp(city.currentTempC, settings.tempUnit)}
                            </span>
                          </div>
                        </button>
                      );
                    })}

                    {filteredSoums.length > 0 && (
                      <>
                        <div className="px-3 pt-2 pb-1 text-[10px] font-label uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 mt-1">
                          Тохирох сумууд (шууд татах)
                        </div>
                        {filteredSoums.map((soum) => (
                          <button
                            key={soum.id}
                            type="button"
                            onClick={() => {
                              onSelectSoum(soum);
                              setDropdownOpen(false);
                              setSearchQuery('');
                            }}
                            className="w-full flex items-center justify-between px-3 py-2 rounded-[10px] text-left text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors"
                          >
                            <div className="flex flex-col">
                              <span className="font-body text-sm font-semibold">{soum.nameMn}</span>
                              <span className="font-body text-xs opacity-75">
                                {soum.aimagNameMn} · {soum.elevationM} м
                              </span>
                            </div>
                            <span className="font-mono text-[11px] text-light-primary dark:text-dark-primary">
                              Сонгох →
                            </span>
                          </button>
                        ))}
                      </>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {/* Clean unboxed station metadata + refresh action */}
          <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
            <div className="flex items-center gap-2 font-mono text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              <span>{isLive ? 'Шууд мэдээ' : 'Үндсэн горим'}</span>
              <span aria-hidden="true">·</span>
              <span>{selectedCity.elevationM.toLocaleString('en-US')} м</span>
              <span aria-hidden="true">·</span>
              <span>
                {updatedAtMn} · {ubDateStr}
              </span>
            </div>
            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoading}
              aria-label="Мэдээлэл шинэчлэх"
              className="min-h-[36px] min-w-[36px] rounded-[10px] bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </header>

        {/* Active Threshold Advisory Banner (only when triggered) */}
        {(coldAlertTriggered || smokeAlertTriggered) && (
          <div className="rounded-2xl bg-amber-500/10 dark:bg-dark-secondary-container/20 border border-amber-500/40 px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-dark-secondary shrink-0" aria-hidden="true" />
              <p className="font-body text-sm text-light-on-surface dark:text-dark-on-surface truncate">
                {smokeAlertTriggered
                  ? `${selectedCity.nameMn} хотод утааны түвшин ${selectedCity.aqi} AQI хүрлээ — гадаа KN95 маск зүүхийг зөвлөнө.`
                  : `${selectedCity.nameMn} хотод ${formatTemp(selectedCity.currentTempC, settings.tempUnit)} хүрч хэт хүйтэрлээ.`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('aqi')}
              className="font-label text-xs font-semibold text-amber-700 dark:text-dark-secondary hover:underline whitespace-nowrap shrink-0"
            >
              Дэлгэрэнгүй
            </button>
          </div>
        )}

        {/* Hero Current Weather Card */}
        <section
          aria-label={`${selectedCity.nameMn} хотын одоогийн цаг агаар`}
          className="relative overflow-hidden rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-6 lg:p-8"
        >
          {!bgImgFailed ? (
            <img
              src="/src/assets/images/bogd_khan_winter_sky_1796527110297.jpg"
              alt="Өвлийн цэлмэг тэнгэр доорх Богд хан уулс"
              referrerPolicy="no-referrer"
              onError={() => setBgImgFailed(true)}
              className="absolute inset-0 w-full h-full object-cover object-right opacity-25 dark:opacity-40 pointer-events-none"
            />
          ) : (
            <div
              className="absolute inset-0 bg-gradient-to-br from-sky-500/15 via-transparent to-amber-500/15 pointer-events-none"
              aria-hidden="true"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-r from-light-surface-container-lowest via-light-surface-container-low/92 to-light-surface-container-low/45 dark:from-dark-surface-container-lowest dark:via-dark-surface-container-low/88 dark:to-transparent pointer-events-none" />

          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <div className="flex items-baseline gap-3 flex-wrap">
                  <h1 className="font-headline text-[30px] lg:text-[40px] leading-tight font-semibold tracking-tight text-light-on-surface dark:text-dark-on-surface headline-balance">
                    {selectedCity.nameMn}
                  </h1>
                  <span className="font-mono text-xs text-light-primary dark:text-dark-primary">
                    {selectedCity.regionMn}
                  </span>
                </div>
                <p className="font-body text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {selectedCity.conditionLabel} · Хур тунадас: {selectedCity.precipProb}% · Салхи:{' '}
                  {formatWind(selectedCity.windKmh, settings.windUnit)}{' '}
                  {windDegToCompassMn(selectedCity.windDirDeg)}
                </p>
              </div>

              <div className="flex items-end gap-6">
                <span className="font-display text-[56px] lg:text-[72px] leading-none font-semibold tracking-tighter text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {formatTemp(selectedCity.currentTempC, settings.tempUnit)}
                </span>

                <div className="flex flex-col gap-1 pb-1.5">
                  <span className="font-mono text-[13px] text-light-on-surface dark:text-dark-on-surface tabular-nums">
                    Их: {formatTemp(selectedCity.highC, settings.tempUnit)} · Бага:{' '}
                    {formatTemp(selectedCity.lowC, settings.tempUnit)}
                  </span>
                  <span className="font-body text-sm text-light-secondary dark:text-dark-secondary">
                    Мэдрэгдэх нь{' '}
                    <span className="font-mono font-medium tabular-nums">
                      {formatTemp(selectedCity.feelsLikeC, settings.tempUnit)}
                    </span>
                  </span>
                </div>
              </div>
            </div>

            {/* Bespoke Emblem + Coordinates */}
            <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
              <WinterSunEmblem condition={selectedCity.condition} className="w-24 h-24 lg:w-32 lg:h-32" />
              <div className="text-right">
                <span className="font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface block">
                  {selectedCity.isCapital ? 'Богд ханы хөндий' : selectedCity.nameMn}
                </span>
                <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  {selectedCity.lat.toFixed(2)}°N · {selectedCity.lon.toFixed(2)}°E
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Hourly 1-Hour Interval Forecast (24h) */}
        <section
          aria-label="Цаг тутмын (1 цагийн зайтай) мэдээ"
          className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-5 lg:p-6 flex flex-col gap-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <h2 className="font-label text-xs font-semibold tracking-wider uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Цаг тутмын мэдээ (1 цагаар)
              </h2>
              <span className="font-mono text-xs text-light-primary dark:text-dark-primary tabular-nums">
                {hourlyList[0]?.time ?? '00:00'} – {hourlyList[hourlyList.length - 1]?.time ?? '23:00'} УБ
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Өмнөх цагууд руу гүйлгэх"
                onClick={() => {
                  hourlyScrollRef.current?.scrollBy({ left: -280, behavior: 'smooth' });
                }}
                className="w-7 h-7 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Дараагийн цагууд руу гүйлгэх"
                onClick={() => {
                  hourlyScrollRef.current?.scrollBy({ left: 280, behavior: 'smooth' });
                }}
                className="w-7 h-7 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Horizontally Scrollable 24-Hour Curve + 1-Hour Interval Cards */}
          <div ref={hourlyScrollRef} className="w-full overflow-x-auto pb-2">
            <div style={{ width: `${hourlyStripWidth}px` }} className="flex flex-col gap-2.5">
              {/* Aligned Smooth Temperature Curve */}
              <div className="w-full" aria-hidden="true">
                <svg
                  viewBox={`0 0 ${hourlyStripWidth} 48`}
                  style={{ width: `${hourlyStripWidth}px`, height: '48px' }}
                  className="overflow-visible"
                  fill="none"
                >
                  <defs>
                    <linearGradient id="hourlyCurveGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#8ED5FF" />
                      <stop offset="50%" stopColor="#FFB95F" />
                      <stop offset="100%" stopColor="#8ED5FF" />
                    </linearGradient>
                  </defs>
                  <path
                    d={curvePathD}
                    stroke="url(#hourlyCurveGrad)"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                  {curvePoints.map((pt, idx) => {
                    const isActive = idx === safeHourIdx;
                    return (
                      <circle
                        key={`${pt.slot.time}-${idx}`}
                        cx={pt.x}
                        cy={pt.y}
                        r={isActive ? 5 : 3}
                        fill={isActive ? '#FFB95F' : '#8ED5FF'}
                        stroke="#0E131D"
                        strokeWidth={isActive ? 2 : 1}
                      />
                    );
                  })}
                </svg>
              </div>

              {/* 24 Interactive 1-Hour Slot Cards */}
              <div className="flex items-stretch gap-2.5">
                {hourlyList.map((slot, idx) => {
                  const isActive = idx === safeHourIdx;
                  return (
                    <button
                      key={`${slot.time}-${idx}`}
                      type="button"
                      onClick={() => setSelectedHourIdx(idx)}
                      aria-pressed={isActive}
                      style={{ width: `${HOUR_COL_PX}px` }}
                      className={`shrink-0 rounded-[12px] py-3 px-2 flex flex-col items-center gap-2 transition-colors duration-150 border ${
                        isActive
                          ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high border-light-primary dark:border-dark-primary'
                          : 'bg-light-surface-container dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high'
                      }`}
                    >
                      <span
                        className={`font-mono text-[11px] tabular-nums ${
                          isActive
                            ? 'text-light-primary dark:text-dark-primary font-semibold'
                            : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        }`}
                      >
                        {slot.time}
                      </span>
                      <WeatherIcon condition={slot.condition} className="w-6 h-6" />
                      <span className="font-headline text-lg font-semibold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                        {formatTemp(slot.tempC, settings.tempUnit)}
                      </span>
                      <span className="font-mono text-[11px] text-light-outline dark:text-dark-outline tabular-nums whitespace-nowrap">
                        {idx === 0 ? 'Одоо' : formatWind(slot.windKmh, settings.windUnit)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Selected Hour Detail Line */}
          {activeHour && (
            <div className="pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-wrap items-center justify-between gap-2 text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <span className="font-medium text-light-on-surface dark:text-dark-on-surface">
                {activeHour.time} — {activeHour.conditionLabel}
              </span>
              <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
                <span>Мэдрэгдэх: {formatTemp(activeHour.feelsLikeC, settings.tempUnit)}</span>
                <span aria-hidden="true">·</span>
                <span>
                  Салхи: {formatWind(activeHour.windKmh, settings.windUnit)}{' '}
                  {windDegToCompassMn(activeHour.windDirDeg)}
                </span>
                <span aria-hidden="true">·</span>
                <span>Чийгшил: {activeHour.humidity}%</span>
                <span aria-hidden="true">·</span>
                <span>Цас: {activeHour.precipProb}%</span>
              </div>
            </div>
          )}
        </section>

        {/* Air & Steppe Conditions */}
        <section
          aria-label="Агаар ба тал нутгийн нөхцөл"
          className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-5 lg:p-6 flex flex-col gap-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-wrap">
              <h2 className="font-label text-xs font-semibold tracking-wider uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Агаар ба тал нутгийн нөхцөл
              </h2>
              <button
                type="button"
                onClick={() => onNavigateTab('aqi')}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-label text-xs font-semibold whitespace-nowrap shrink-0 transition-opacity hover:opacity-90 ${aqiTier.badgeClass}`}
              >
                {selectedCity.aqi} AQI · {aqiTier.labelMn}
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowExtraConditions((v) => !v)}
              aria-expanded={showExtraConditions}
              className="inline-flex items-center gap-1.5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary px-4 py-1.5 font-label text-xs font-semibold whitespace-nowrap shrink-0 hover:opacity-90 transition-opacity"
            >
              <span>{showExtraConditions ? 'Хураах' : 'Дэлгэрэнгүй'}</span>
              {showExtraConditions ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>

          <AqiExplainer compact />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {/* Feels Like */}
            <div className="rounded-[12px] bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-4 flex flex-col gap-1">
              <div className="flex items-center gap-1.5 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <Thermometer className="w-4 h-4" aria-hidden="true" />
                <span className="font-label text-xs font-semibold">Мэдрэгдэх дулаан</span>
              </div>
              <span className="font-headline text-2xl font-semibold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {formatTemp(selectedCity.feelsLikeC, settings.tempUnit)}
              </span>
              <span className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Хөндийн жихүүн салхи
              </span>
            </div>

            {/* Wind */}
            <div className="rounded-[12px] bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-4 flex flex-col gap-1">
              <div className="flex items-center gap-1.5 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <Wind className="w-4 h-4" aria-hidden="true" />
                <span className="font-label text-xs font-semibold">Салхи</span>
              </div>
              <span className="font-headline text-2xl font-semibold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {formatWind(selectedCity.windKmh, settings.windUnit)}
              </span>
              <span className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {windDegToCompassMn(selectedCity.windDirDeg)} · Ширүүсэлт{' '}
                {formatWind(selectedCity.windGustKmh, settings.windUnit)}
              </span>
            </div>

            {/* Air Quality */}
            <button
              type="button"
              onClick={onCheckMyLocationSmoke}
              className="text-left rounded-[12px] bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary p-4 flex flex-col gap-1 transition-colors"
            >
              <div className="flex items-center justify-between text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <span className="inline-flex items-center gap-1.5 font-label text-xs font-semibold">
                  <Compass className="w-4 h-4" aria-hidden="true" />
                  Агаарын чанар
                </span>
                <span className="font-mono text-[11px] text-light-primary dark:text-dark-primary">
                  Утааны зураг →
                </span>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="font-headline text-2xl font-semibold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {selectedCity.aqi}
                </span>
                <span className="font-mono text-[11px] text-light-secondary dark:text-dark-secondary tabular-nums">
                  PM2.5 · {selectedCity.pm25} µg/m³
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-light-surface-container-highest dark:bg-dark-surface-container-highest overflow-hidden mt-1">
                <div
                  className={`h-full rounded-full ${aqiTier.barClass}`}
                  style={{ width: `${Math.min(100, Math.max(8, (selectedCity.aqi / 200) * 100))}%` }}
                />
              </div>
              {airHistory.length > 0 && (
                <div className="mt-2 pt-2 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex items-end gap-1 h-7">
                  {airHistory.slice(-10).map((pt, idx) => {
                    const maxVal = Math.max(150, ...airHistory.map((p) => p.avgAqi));
                    const hPct = Math.max(20, Math.min(100, Math.round((pt.avgAqi / maxVal) * 100)));
                    return (
                      <div
                        key={`${pt.at}-${idx}`}
                        title={`${pt.avgAqi} AQI`}
                        className={`flex-1 rounded-[2px] ${getAqiTier(pt.avgAqi).barClass} opacity-80`}
                        style={{ height: `${hPct}%` }}
                      />
                    );
                  })}
                  <span className="font-mono text-[10px] text-light-outline dark:text-dark-outline ml-1 whitespace-nowrap">
                    24ц
                  </span>
                </div>
              )}
            </button>

            {/* UV Index */}
            <div className="rounded-[12px] bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-4 flex flex-col gap-1">
              <div className="flex items-center gap-1.5 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <Sunrise className="w-4 h-4" aria-hidden="true" />
                <span className="font-label text-xs font-semibold">Хэт ягаан туяа</span>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="font-headline text-2xl font-semibold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {selectedCity.uvIndex}
                </span>
                <span className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {selectedCity.uvIndex <= 2 ? 'Бага' : selectedCity.uvIndex <= 5 ? 'Дунд' : 'Өндөр'}
                </span>
              </div>
              <span className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Өндөрлөгийн цэлмэг нар
              </span>
            </div>

            {/* Pressure */}
            <div className="rounded-[12px] bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-4 flex flex-col gap-1">
              <div className="flex items-center gap-1.5 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <Gauge className="w-4 h-4" aria-hidden="true" />
                <span className="font-label text-xs font-semibold">Агаарын даралт</span>
              </div>
              <span className="font-headline text-2xl font-semibold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {formatPressure(selectedCity.pressureHpa, settings.pressureUnit)}
              </span>
              <span className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {selectedCity.pressureHpa >= 1025 ? 'Сибирийн их даралт · Тогтвортой' : 'Ердийн даралт'}
              </span>
            </div>

            {/* Humidity */}
            <div className="rounded-[12px] bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-4 flex flex-col gap-1">
              <div className="flex items-center gap-1.5 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <Droplets className="w-4 h-4" aria-hidden="true" />
                <span className="font-label text-xs font-semibold">Чийгшил</span>
              </div>
              <span className="font-headline text-2xl font-semibold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {selectedCity.humidity}%
              </span>
              <span className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Хуурай эх газрын агаар
              </span>
            </div>
          </div>

          {showExtraConditions && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-light-outline-variant dark:border-dark-outline-variant">
              <div className="rounded-[10px] bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-3 flex flex-col gap-1">
                <span className="font-label text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center gap-1">
                  <Sunrise className="w-3.5 h-3.5" aria-hidden="true" /> Нар мандах / жаргах
                </span>
                <span className="font-mono text-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {selectedCity.sunrise} / {selectedCity.sunset}
                </span>
              </div>
              <div className="rounded-[10px] bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-3 flex flex-col gap-1">
                <span className="font-label text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center gap-1">
                  <Eye className="w-3.5 h-3.5" aria-hidden="true" /> Үзэгдэх орчин
                </span>
                <span className="font-mono text-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {selectedCity.visibilityKm.toFixed(1)} км
                </span>
              </div>
              <div className="rounded-[10px] bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-3 flex flex-col gap-1">
                <span className="font-label text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Шүүдрийн цэг
                </span>
                <span className="font-mono text-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {formatTemp(selectedCity.dewPointC, settings.tempUnit)}
                </span>
              </div>
              <div className="rounded-[10px] bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-3 flex flex-col gap-1">
                <span className="font-label text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center gap-1">
                  <Snowflake className="w-3.5 h-3.5" aria-hidden="true" /> Цасны зузаан
                </span>
                <span className="font-mono text-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {selectedCity.snowDepthCm} см
                </span>
              </div>
              <div className="rounded-[10px] bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-3 flex flex-col gap-1">
                <span className="font-label text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  PM10 (Тоосонцор)
                </span>
                <span className="font-mono text-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {selectedCity.pm10} µg/m³
                </span>
              </div>
              <div className="rounded-[10px] bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-3 flex flex-col gap-1">
                <span className="font-label text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  SO₂ / NO₂
                </span>
                <span className="font-mono text-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {selectedCity.so2} / {selectedCity.no2} µg/m³
                </span>
              </div>
              <div className="rounded-[10px] bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-3 flex flex-col gap-1">
                <span className="font-label text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  CO (Угаарын хий)
                </span>
                <span className="font-mono text-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {selectedCity.co} мг/м³
                </span>
              </div>
              <div className="rounded-[10px] bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-3 flex flex-col gap-1">
                <span className="font-label text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  O₃ (Озон)
                </span>
                <span className="font-mono text-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {selectedCity.o3} µg/m³
                </span>
              </div>
            </div>
          )}
        </section>
      </main>

      {/* Right Column: 7-Day Forecast & Advisory */}
      <aside
        aria-label="7 хоногийн цаг агаарын төлөв"
        className="lg:col-span-4 rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-5 lg:p-6 flex flex-col justify-between gap-6 lg:min-h-[calc(100vh-3rem)]"
      >
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-label text-xs font-semibold tracking-wider uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant">
              7 хоногийн төлөв
            </h2>
            <span className="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {selectedCity.daily[0]?.dateStr} – {selectedCity.daily[selectedCity.daily.length - 1]?.dateStr}
            </span>
          </div>

          <div className="flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
            {selectedCity.daily.map((day, idx) => {
              const leftPct = ((day.minC - weekBounds.absMin) / weekBounds.span) * 100;
              const widthPct = Math.max(18, ((day.maxC - day.minC) / weekBounds.span) * 100);
              const isExpanded = selectedDayIdx === idx;
              return (
                <div key={day.dateStr + idx} className="py-3 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedDayIdx(isExpanded ? null : idx)}
                    className="w-full flex items-center justify-between gap-2 text-left hover:opacity-90 transition-opacity"
                  >
                    <div className="w-16 shrink-0">
                      <span className="font-label text-sm font-semibold text-light-on-surface dark:text-dark-on-surface block">
                        {day.dayName}
                      </span>
                      <span
                        className={`font-mono text-[11px] tabular-nums ${
                          idx === 0
                            ? 'text-light-primary dark:text-dark-primary'
                            : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        }`}
                      >
                        {day.dateStr}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 w-28 shrink-0">
                      <WeatherIcon condition={day.condition} className="w-4 h-4 shrink-0" />
                      <span className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                        {day.conditionLabel}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 flex-1 justify-end">
                      <span className="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums w-8 text-right">
                        {formatTemp(day.minC, settings.tempUnit)}
                      </span>
                      <div className="w-16 sm:w-20 h-1.5 rounded-full bg-light-surface-container-highest dark:bg-dark-surface-container-highest relative overflow-hidden">
                        <div
                          className="absolute top-0 bottom-0 rounded-full bg-gradient-to-r from-dark-primary to-dark-secondary"
                          style={{
                            left: `${Math.min(80, Math.max(0, leftPct))}%`,
                            width: `${Math.min(100 - leftPct, widthPct)}%`,
                          }}
                        />
                      </div>
                      <span className="font-mono text-xs font-medium text-light-on-surface dark:text-dark-on-surface tabular-nums w-8 text-right">
                        {formatTemp(day.maxC, settings.tempUnit)}
                      </span>
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="px-2 py-2 rounded-[8px] bg-light-surface-container dark:bg-dark-surface-container flex items-center justify-between text-xs font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      <span>Хур тунадас: {day.precipProb}%</span>
                      <span>Их салхи: {formatWind(day.windMaxKmh, settings.windUnit)}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Steppe Advisory */}
        <div className="rounded-[12px] bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-4 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-light-primary dark:text-dark-primary">
              <Snowflake className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="font-label text-xs font-semibold">Цаг агаарын анхааруулга</span>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('advisor')}
              className="font-label text-xs font-semibold text-light-primary dark:text-dark-primary hover:underline whitespace-nowrap shrink-0"
            >
              AI зөвлөгч →
            </button>
          </div>
          <p className="font-body text-sm leading-relaxed text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {selectedCity.advisoryMn}
          </p>
        </div>
      </aside>
    </div>
  );
}
