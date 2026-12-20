import { ChevronRight, Loader2, MapPin, Pin, Search, Wind, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  getSoumsByAimag,
  MONGOLIA_AIMAGS,
  MONGOLIA_REGIONS,
  MONGOLIA_SOUMS,
} from '../data/mongoliaAimagsSoums';
import { buildFallbackCityFromSoum } from '../data/mongoliaData';
import { fetchLocationsWeatherAndAir } from '../services/weatherApi';
import type {
  AppSettings,
  CityWeatherData,
  MongoliaRegionId,
  SoumLocation,
} from '../types/weather';
import { formatTemp, formatWind, getAqiTier, windDegToCompassMn } from '../utils/formatters';
import { matchesMongolianQuery } from '../utils/searchMn';
import { AqiExplainer } from './AqiExplainer';
import { WeatherIcon } from './WeatherIcon';

interface CitiesViewProps {
  cities: CityWeatherData[];
  selectedCity: CityWeatherData;
  pinnedCityIds: string[];
  onTogglePin: (cityId: string) => void;
  onSelectLocationData: (city: CityWeatherData) => void;
  onOpenDashboardForLocation: (city: CityWeatherData) => void;
  settings: AppSettings;
  updatedAtMn: string;
}

type RegionFilter = 'all' | 'pinned' | MongoliaRegionId;

export function CitiesView({
  cities,
  selectedCity,
  pinnedCityIds,
  onTogglePin,
  onSelectLocationData,
  onOpenDashboardForLocation,
  settings,
  updatedAtMn,
}: CitiesViewProps) {
  const [query, setQuery] = useState('');
  const [regionFilter, setRegionFilter] = useState<RegionFilter>('all');
  const [selectedAimagId, setSelectedAimagId] = useState<string>('all');
  const [liveSoumMap, setLiveSoumMap] = useState<Record<string, CityWeatherData>>({});
  const [loadingSoums, setLoadingSoums] = useState(false);

  const trimmedQuery = query.trim();

  // Compute target soums to live-fetch when either an aimag is opened OR a search query is active
  const matchingSoumLocations = useMemo<SoumLocation[]>(() => {
    if (trimmedQuery) {
      return MONGOLIA_SOUMS.filter((s) =>
        matchesMongolianQuery(trimmedQuery, s.nameMn, s.aimagNameMn, s.regionMn)
      ).slice(0, 36);
    }
    if (selectedAimagId !== 'all') {
      return getSoumsByAimag(selectedAimagId);
    }
    return [];
  }, [trimmedQuery, selectedAimagId]);

  const soumFetchKey = matchingSoumLocations.map((s) => s.id).join(',');

  useEffect(() => {
    if (matchingSoumLocations.length === 0) return;

    let cancelled = false;
    setLoadingSoums(true);

    void fetchLocationsWeatherAndAir(matchingSoumLocations).then((fetched) => {
      if (cancelled) return;
      setLiveSoumMap((prev) => {
        const next = { ...prev };
        for (const item of fetched) {
          next[item.id] = item;
        }
        return next;
      });
      setLoadingSoums(false);
    });

    return () => {
      cancelled = true;
    };
  }, [soumFetchKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Build displayed list depending on mode:
  // 1) Search mode -> matching aimag centers + matching soums
  // 2) Specific Aimag mode -> all soums of that aimag (with live weather & AQI)
  // 3) Overview mode -> all 21 aimags + Ulaanbaatar
  const displayedLocations = useMemo<CityWeatherData[]>(() => {
    const sortByPinned = (list: CityWeatherData[]) =>
      [...list].sort((a, b) => {
        const aPin = pinnedCityIds.includes(a.id) ? 0 : 1;
        const bPin = pinnedCityIds.includes(b.id) ? 0 : 1;
        return aPin - bPin;
      });

    if (trimmedQuery) {
      const centerMatches = cities.filter((c) =>
        matchesMongolianQuery(trimmedQuery, c.nameMn, c.aimagNameMn, c.regionMn)
      );
      const soumCities = matchingSoumLocations.map(
        (s) => liveSoumMap[s.id] ?? buildFallbackCityFromSoum(s)
      );

      // Deduplicate if both aimag center and its soum share same name/coords
      const seen = new Set<string>();
      const combined: CityWeatherData[] = [];
      for (const item of [...centerMatches, ...soumCities]) {
        if (!seen.has(item.id)) {
          seen.add(item.id);
          combined.push(item);
        }
      }
      return sortByPinned(combined);
    }

    if (selectedAimagId !== 'all') {
      const soums = getSoumsByAimag(selectedAimagId).map(
        (s) => liveSoumMap[s.id] ?? buildFallbackCityFromSoum(s)
      );
      return sortByPinned(soums);
    }

    const filteredAimags = cities.filter((c) => {
      if (regionFilter === 'pinned') return pinnedCityIds.includes(c.id);
      if (regionFilter === 'all') return true;
      return c.regionId === regionFilter;
    });

    return sortByPinned(filteredAimags);
  }, [
    trimmedQuery,
    selectedAimagId,
    cities,
    matchingSoumLocations,
    liveSoumMap,
    regionFilter,
    pinnedCityIds,
  ]);

  const activeAimagDef = useMemo(
    () => MONGOLIA_AIMAGS.find((a) => a.id === selectedAimagId) ?? null,
    [selectedAimagId]
  );

  const inspectorAqi = getAqiTier(selectedCity.aqi);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-11 gap-6 items-start">
      {/* Main Column: Search + Aimag & Soum List */}
      <main className="lg:col-span-7 flex flex-col gap-5">
        {/* Search Header */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 w-full sm:max-w-lg rounded-[10px] bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-4 py-2.5 focus-within:border-light-primary dark:focus-within:border-dark-primary transition-colors">
            <Search
              className="w-4 h-4 text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Бүх аймаг, сум хайх"
              placeholder="Аймаг, сум хайх (жишээ: Хархорин, Замын-Үүд, Өлгий)..."
              autoComplete="off"
              className="w-full bg-transparent border-0 p-0 font-body text-sm text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:outline-none focus:ring-0"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Хайлт цэвэрлэх"
                className="text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums shrink-0">
            {loadingSoums && (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-light-primary dark:text-dark-primary" />
            )}
            <span>21 аймаг · {MONGOLIA_SOUMS.length} сум</span>
            <span aria-hidden="true">·</span>
            <span>{updatedAtMn}</span>
          </div>
        </header>

        {/* Title + Region Filter */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="font-headline text-2xl font-semibold text-light-on-surface dark:text-dark-on-surface">
              {trimmedQuery
                ? `Хайлтын үр дүн (${displayedLocations.length})`
                : activeAimagDef
                ? `${activeAimagDef.nameMn} — сумд (${displayedLocations.length})`
                : 'Бүх аймаг, сумдын цаг агаар ба утаа'}
            </h1>
            {activeAimagDef && !trimmedQuery && (
              <button
                type="button"
                onClick={() => setSelectedAimagId('all')}
                className="rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-1 font-label text-xs font-semibold text-light-primary dark:text-dark-primary hover:opacity-85"
              >
                ← Бүх аймаг руу
              </button>
            )}
          </div>

          {!trimmedQuery && selectedAimagId === 'all' && (
            <div
              className="flex items-center gap-1 bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-full p-1 overflow-x-auto max-w-full"
              role="group"
              aria-label="Бүс нутгийн шүүлтүүр"
            >
              <button
                type="button"
                onClick={() => setRegionFilter('all')}
                className={`px-3 py-1 rounded-full font-label text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  regionFilter === 'all'
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                }`}
              >
                Бүгд
              </button>
              <button
                type="button"
                onClick={() => setRegionFilter('pinned')}
                className={`px-3 py-1 rounded-full font-label text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  regionFilter === 'pinned'
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                }`}
              >
                Бэхэлсэн
              </button>
              {MONGOLIA_REGIONS.filter((r) => r.id !== 'all').map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setRegionFilter(r.id as RegionFilter)}
                  className={`px-3 py-1 rounded-full font-label text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    regionFilter === r.id
                      ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                  }`}
                >
                  {r.labelMn}
                </button>
              ))}
            </div>
          )}
        </div>

        <AqiExplainer compact />

        {/* 21 Aimags + UB Horizontal Selector Strip */}
        {!trimmedQuery && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedAimagId('all')}
              className={`px-3 py-1.5 rounded-full font-label text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors ${
                selectedAimagId === 'all'
                  ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-transparent'
                  : 'bg-light-surface-container-low dark:bg-dark-surface-container-low border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
              }`}
            >
              21 аймаг + УБ (Төвүүд)
            </button>
            {MONGOLIA_AIMAGS.map((aimag) => {
              const isActive = selectedAimagId === aimag.id;
              const soumCount = getSoumsByAimag(aimag.id).length;
              return (
                <button
                  key={aimag.id}
                  type="button"
                  onClick={() => setSelectedAimagId(aimag.id)}
                  className={`px-3 py-1.5 rounded-full font-label text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                    isActive
                      ? 'bg-light-primary/15 dark:bg-dark-primary/20 border-light-primary dark:border-dark-primary text-light-primary dark:text-dark-primary font-semibold'
                      : 'bg-light-surface-container-low dark:bg-dark-surface-container-low border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                  }`}
                >
                  {aimag.nameMn}{' '}
                  <span className="font-mono text-[10px] opacity-70">({soumCount})</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Location Cards */}
        <div className="flex flex-col gap-3">
          {displayedLocations.length === 0 ? (
            <div className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-8 text-center flex flex-col items-center gap-3">
              <p className="font-body text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Хайлтад тохирох аймаг, сум олдсонгүй.
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setRegionFilter('all');
                  setSelectedAimagId('all');
                }}
                className="rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary px-4 py-1.5 font-label text-xs font-semibold"
              >
                Бүх аймгийг харуулах
              </button>
            </div>
          ) : (
            displayedLocations.map((city) => {
              const isSelected = city.id === selectedCity.id;
              const isPinned = pinnedCityIds.includes(city.id);
              const tier = getAqiTier(city.aqi);
              const soumCount =
                !city.isSoum && city.aimagId ? getSoumsByAimag(city.aimagId).length : 0;

              return (
                <div
                  key={city.id}
                  onClick={() => onSelectLocationData(city)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectLocationData(city);
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  className={`w-full text-left rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-3 sm:gap-4 transition-colors duration-150 cursor-pointer border ${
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
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-headline text-base sm:text-lg font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                          {city.nameMn}
                        </span>
                        {city.isCapital && (
                          <span className="font-mono text-[11px] text-light-primary dark:text-dark-primary whitespace-nowrap">
                            · Нийслэл
                          </span>
                        )}
                        {!city.isCapital && city.isAimagCenter && (
                          <span className="font-mono text-[11px] text-light-primary dark:text-dark-primary whitespace-nowrap">
                            · Аймгийн төв
                          </span>
                        )}
                      </div>
                      <span className="font-body text-xs sm:text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                        {city.regionMn} ·{' '}
                        <span className={`font-mono font-medium ${tier.textClass}`}>
                          {city.aqi} AQI ({tier.shortMn})
                        </span>{' '}
                        · PM2.5 {city.pm25} µg/m³
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 sm:gap-4 shrink-0">
                    <div className="text-right hidden sm:block font-mono text-xs tabular-nums">
                      <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant block">
                        Салхи {formatWind(city.windKmh, settings.windUnit)}{' '}
                        {windDegToCompassMn(city.windDirDeg)}
                      </span>
                      <span className="text-light-outline dark:text-dark-outline">
                        Их: {formatTemp(city.highC, settings.tempUnit)} · Бага:{' '}
                        {formatTemp(city.lowC, settings.tempUnit)}
                      </span>
                    </div>

                    <span className="font-display text-2xl sm:text-3xl font-semibold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                      {formatTemp(city.currentTempC, settings.tempUnit)}
                    </span>

                    {soumCount > 0 && selectedAimagId === 'all' && !trimmedQuery && city.aimagId && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedAimagId(city.aimagId!);
                        }}
                        className="hidden md:inline-flex items-center gap-1 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-2.5 py-1 font-label text-[11px] font-semibold text-light-primary dark:text-dark-primary hover:border-light-primary dark:hover:border-dark-primary whitespace-nowrap"
                      >
                        <span>{soumCount} сум</span>
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onTogglePin(city.id);
                      }}
                      aria-label={
                        isPinned ? `${city.nameMn} байршлыг салгах` : `${city.nameMn} байршлыг бэхлэх`
                      }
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

      {/* Right Column: Selected Aimag/Soum Quick Inspector */}
      <aside
        aria-label="Сонгогдсон аймаг, сумын дэлгэрэнгүй"
        className="lg:col-span-4 rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-5 lg:p-6 flex flex-col justify-between gap-6 lg:sticky lg:top-6"
      >
        <div className="flex flex-col gap-5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-xs font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
              Сонгогдсон байршил
            </span>
            <span className={`font-mono text-xs font-medium ${inspectorAqi.textClass}`}>
              {selectedCity.aqi} AQI · {inspectorAqi.labelMn}
            </span>
          </div>

          <div className="flex items-center justify-between border-b border-light-outline-variant dark:border-dark-outline-variant pb-5 gap-3">
            <div className="flex flex-col gap-1 min-w-0">
              <h2 className="font-headline text-2xl font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                {selectedCity.nameMn}
              </h2>
              <span className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {selectedCity.regionMn} · {selectedCity.elevationM} м
              </span>
              <span className="font-body text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {selectedCity.conditionLabel} · Цас: {selectedCity.precipProb}%
              </span>
            </div>
            <span className="font-display text-4xl font-semibold text-light-on-surface dark:text-dark-on-surface tabular-nums shrink-0">
              {formatTemp(selectedCity.currentTempC, settings.tempUnit)}
            </span>
          </div>

          {/* Air Quality Snapshot */}
          <div className="rounded-[12px] bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-3.5 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="font-label text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center gap-1.5">
                <Wind className="w-3.5 h-3.5" aria-hidden="true" />
                Утаа ба агаарын чанар
              </span>
              <span className={`font-mono text-xs font-semibold ${inspectorAqi.textClass}`}>
                {inspectorAqi.labelMn}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 font-mono text-xs tabular-nums pt-1">
              <div>
                <span className="text-[10px] text-light-outline dark:text-dark-outline block">AQI</span>
                <span className="text-light-on-surface dark:text-dark-on-surface font-semibold">
                  {selectedCity.aqi}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-light-outline dark:text-dark-outline block">PM2.5</span>
                <span className="text-light-on-surface dark:text-dark-on-surface font-semibold">
                  {selectedCity.pm25} µg/m³
                </span>
              </div>
              <div>
                <span className="text-[10px] text-light-outline dark:text-dark-outline block">PM10</span>
                <span className="text-light-on-surface dark:text-dark-on-surface font-semibold">
                  {selectedCity.pm10} µg/m³
                </span>
              </div>
            </div>
          </div>

          {/* Next 6 Consecutive 1-Hour Slots Preview */}
          <div className="flex flex-col gap-2.5">
            <span className="font-label text-xs font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Дараагийн цагууд (1 цагаар)
            </span>
            <div className="grid grid-cols-3 gap-2">
              {selectedCity.hourly.slice(0, 6).map((slot, idx) => (
                <div
                  key={`${slot.time}-${idx}`}
                  className="rounded-[10px] bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-2.5 flex flex-col items-center gap-1"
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
          onClick={() => onOpenDashboardForLocation(selectedCity)}
          className="w-full inline-flex items-center justify-center rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary px-5 py-2.5 font-label text-sm font-semibold hover:opacity-90 transition-opacity whitespace-nowrap"
        >
          Дэлгэрэнгүй самбар нээх
        </button>
      </aside>
    </div>
  );
}
