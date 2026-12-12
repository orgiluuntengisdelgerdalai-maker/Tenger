import { Pin, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { AppSettings, CityWeatherData } from '../types/weather';
import { formatTemp, formatWind, getAqiTier, windDegToCompassMn } from '../utils/formatters';
import { WeatherIcon } from './WeatherIcon';

interface CitiesViewProps {
  cities: CityWeatherData[];
  selectedCity: CityWeatherData;
  pinnedCityIds: string[];
  onTogglePin: (cityId: string) => void;
  onSelectCity: (cityId: string) => void;
  onOpenDashboard: (cityId: string) => void;
  settings: AppSettings;
  updatedAtMn: string;
}

type RegionFilter = 'all' | 'pinned' | 'central' | 'west' | 'gobi';

export function CitiesView({
  cities,
  selectedCity,
  pinnedCityIds,
  onTogglePin,
  onSelectCity,
  onOpenDashboard,
  settings,
  updatedAtMn,
}: CitiesViewProps) {
  const [query, setQuery] = useState('');
  const [regionFilter, setRegionFilter] = useState<RegionFilter>('all');

  const filteredCities = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...cities].sort((a, b) => {
      const aPin = pinnedCityIds.includes(a.id) ? 0 : 1;
      const bPin = pinnedCityIds.includes(b.id) ? 0 : 1;
      return aPin - bPin;
    });

    return sorted.filter((c) => {
      if (regionFilter === 'pinned' && !pinnedCityIds.includes(c.id)) return false;
      if (regionFilter === 'central' && !['ulaanbaatar', 'darkhan', 'erdenet', 'murun'].includes(c.id)) {
        return false;
      }
      if (regionFilter === 'west' && !['khovd', 'ulgii'].includes(c.id)) return false;
      if (regionFilter === 'gobi' && !['dalanzadgad', 'choibalsan'].includes(c.id)) return false;

      if (!q) return true;
      return (
        c.nameMn.toLowerCase().includes(q) ||
        c.regionMn.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q)
      );
    });
  }, [cities, pinnedCityIds, query, regionFilter]);

  const inspectorAqi = getAqiTier(selectedCity.aqi);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-11 gap-6 items-start">
      {/* Main Column: Cities List */}
      <main className="lg:col-span-7 flex flex-col gap-5">
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 w-full sm:max-w-md rounded-[10px] bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-4 py-2.5 focus-within:border-light-primary dark:focus-within:border-dark-primary transition-colors">
            <Search className="w-4 h-4 text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Хот, аймаг шүүх"
              placeholder="Хот, аймаг шүүх..."
              autoComplete="off"
              className="w-full bg-transparent border-0 p-0 font-body text-sm text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:outline-none focus:ring-0"
            />
          </div>

          <div className="flex items-center gap-2 font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums shrink-0">
            <span>{cities.length} станц</span>
            <span aria-hidden="true">·</span>
            <span>{updatedAtMn}</span>
          </div>
        </header>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h1 className="font-headline text-2xl font-semibold text-light-on-surface dark:text-dark-on-surface">
            Монголын хот, аймгууд
          </h1>

          {/* Region Filter Tabs */}
          <div
            className="flex items-center gap-1 bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-full p-1 overflow-x-auto"
            role="group"
            aria-label="Бүс нутгийн шүүлтүүр"
          >
            {(
              [
                { id: 'all', label: 'Бүгд' },
                { id: 'pinned', label: 'Бэхэлсэн' },
                { id: 'central', label: 'Төв/Хойд' },
                { id: 'west', label: 'Баруун' },
                { id: 'gobi', label: 'Говь/Зүүн' },
              ] as { id: RegionFilter; label: string }[]
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setRegionFilter(f.id)}
                className={`px-3 py-1 rounded-full font-label text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  regionFilter === f.id
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* City Cards */}
        <div className="flex flex-col gap-3">
          {filteredCities.length === 0 ? (
            <div className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-8 text-center flex flex-col items-center gap-3">
              <p className="font-body text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Шүүлтүүрт тохирох хот олдсонгүй.
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setRegionFilter('all');
                }}
                className="rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary px-4 py-1.5 font-label text-xs font-semibold"
              >
                Бүх хотыг харуулах
              </button>
            </div>
          ) : (
            filteredCities.map((city) => {
              const isSelected = city.id === selectedCity.id;
              const isPinned = pinnedCityIds.includes(city.id);
              const tier = getAqiTier(city.aqi);

              return (
                <div
                  key={city.id}
                  onClick={() => onSelectCity(city.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectCity(city.id);
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  className={`w-full text-left rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-4 transition-colors duration-150 cursor-pointer border ${
                    isSelected
                      ? 'bg-light-surface-container-high/50 dark:bg-dark-surface-container border-light-primary dark:border-dark-primary'
                      : 'bg-light-surface-container-low dark:bg-dark-surface-container-low border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
                  }`}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-11 h-11 rounded-[10px] bg-light-surface-container dark:bg-dark-surface-container flex items-center justify-center shrink-0">
                      <WeatherIcon condition={city.condition} className="w-6 h-6" />
                    </div>
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-headline text-base sm:text-lg font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                          {city.nameMn}
                        </span>
                        {city.isCapital && (
                          <span className="font-mono text-[11px] text-light-primary dark:text-dark-primary whitespace-nowrap">
                            · Нийслэл
                          </span>
                        )}
                      </div>
                      <span className="font-body text-xs sm:text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                        {city.regionMn} · {city.elevationM} м ·{' '}
                        <span className={`font-mono ${tier.textClass}`}>{city.aqi} AQI</span>
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 sm:gap-5 shrink-0">
                    <div className="text-right hidden sm:block font-mono text-xs tabular-nums">
                      <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant block">
                        Салхи {formatWind(city.windKmh, settings.windUnit)} {windDegToCompassMn(city.windDirDeg)}
                      </span>
                      <span className="text-light-outline dark:text-dark-outline">
                        Их: {formatTemp(city.highC, settings.tempUnit)} · Бага:{' '}
                        {formatTemp(city.lowC, settings.tempUnit)}
                      </span>
                    </div>

                    <span className="font-display text-3xl sm:text-4xl font-semibold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                      {formatTemp(city.currentTempC, settings.tempUnit)}
                    </span>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onTogglePin(city.id);
                      }}
                      aria-label={isPinned ? `${city.nameMn} хотыг салгах` : `${city.nameMn} хотыг бэхлэх`}
                      aria-pressed={isPinned}
                      className={`min-h-[38px] min-w-[38px] rounded-[10px] flex items-center justify-center border transition-colors ${
                        isPinned
                          ? 'bg-light-primary/12 dark:bg-dark-primary/15 border-light-primary/40 dark:border-dark-primary/40 text-light-primary dark:text-dark-primary'
                          : 'border-transparent text-light-outline dark:text-dark-outline hover:text-light-on-surface dark:hover:text-dark-on-surface'
                      }`}
                    >
                      <Pin className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </main>

      {/* Right Column: Selected City Quick Inspector */}
      <aside
        aria-label="Сонгогдсон хотын дэлгэрэнгүй"
        className="lg:col-span-4 rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-5 lg:p-6 flex flex-col justify-between gap-6 lg:min-h-[calc(100vh-3rem)]"
      >
        <div className="flex flex-col gap-5">
          <div className="flex items-center justify-between">
            <span className="font-label text-xs font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Станцын мэдээлэл
            </span>
            <span className={`font-mono text-xs font-medium ${inspectorAqi.textClass}`}>
              {selectedCity.aqi} AQI · {inspectorAqi.labelMn}
            </span>
          </div>

          <div className="flex items-center justify-between border-b border-light-outline-variant dark:border-dark-outline-variant pb-5">
            <div className="flex flex-col gap-1">
              <h2 className="font-headline text-2xl font-semibold text-light-on-surface dark:text-dark-on-surface">
                {selectedCity.nameMn}
              </h2>
              <span className="font-body text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {selectedCity.conditionLabel} · Цас: {selectedCity.precipProb}%
              </span>
            </div>
            <span className="font-display text-4xl font-semibold text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {formatTemp(selectedCity.currentTempC, settings.tempUnit)}
            </span>
          </div>

          {/* 12-Hour Preview */}
          <div className="flex flex-col gap-2.5">
            <span className="font-label text-xs font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Дараагийн цагууд
            </span>
            <div className="grid grid-cols-3 gap-2.5">
              {selectedCity.hourly.slice(2, 5).map((slot) => (
                <div
                  key={slot.time}
                  className="rounded-[10px] bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-3 flex flex-col items-center gap-1.5"
                >
                  <span className="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    {slot.time}
                  </span>
                  <WeatherIcon condition={slot.condition} className="w-5 h-5" />
                  <span className="font-headline text-base font-semibold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                    {formatTemp(slot.tempC, settings.tempUnit)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* 3-Day Mini Outlook */}
          <div className="flex flex-col gap-2">
            <span className="font-label text-xs font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              3 хоногийн хураангуй
            </span>
            <div className="flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              {selectedCity.daily.slice(0, 3).map((d) => (
                <div key={d.dateStr} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                  <span className="font-label font-semibold text-light-on-surface dark:text-dark-on-surface w-20">
                    {d.dayName}
                  </span>
                  <span className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant flex-1">
                    {d.conditionLabel}
                  </span>
                  <span className="font-mono text-xs text-light-on-surface dark:text-dark-on-surface tabular-nums">
                    {formatTemp(d.minC, settings.tempUnit)} / {formatTemp(d.maxC, settings.tempUnit)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onOpenDashboard(selectedCity.id)}
          className="w-full inline-flex items-center justify-center rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary px-5 py-2.5 font-label text-sm font-semibold hover:opacity-90 transition-opacity whitespace-nowrap"
        >
          Дэлгэрэнгүй самбар нээх
        </button>
      </aside>
    </div>
  );
}
