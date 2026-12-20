import { Gauge, Loader2, Map as MapIcon, Search, Wind } from 'lucide-react';
import { useMemo, useState } from 'react';
import { getSoumsByAimag, MONGOLIA_AIMAGS, MONGOLIA_SOUMS } from '../data/mongoliaAimagsSoums';
import { buildFallbackCityFromSoum } from '../data/mongoliaData';
import type { LocationSmokeController } from '../hooks/useLocationSmoke';
import type { AirFetchResult } from '../services/airApi';
import { fetchLocationEnrichment } from '../services/locationAirApi';
import { fetchLocationsWeatherAndAir } from '../services/weatherApi';
import type { AppSettings, CityWeatherData, MapLayer, SoumLocation } from '../types/weather';
import { formatPressure, formatTemp, formatWind, getAqiTier, windDegToCompassMn } from '../utils/formatters';
import { matchesMongolianQuery } from '../utils/searchMn';
import { AqiExplainer } from './AqiExplainer';
import { MongoliaWideMap } from './MongoliaWideMap';
import { UbLocationSmokePanel } from './UbLocationSmokePanel';

interface MapViewProps {
  cities: CityWeatherData[];
  selectedCity: CityWeatherData;
  airResult: AirFetchResult | null;
  locationSmoke: LocationSmokeController;
  onSelectLocationData: (city: CityWeatherData) => void;
  onOpenDashboardForLocation: (city: CityWeatherData) => void;
  settings: AppSettings;
  isLive: boolean;
}

type MapScope = 'ub' | 'mn';

const LAYER_CONFIG: Record<
  MapLayer,
  {
    label: string;
    legendMin: string;
    legendMax: string;
    gradientClass: string;
    legendTitle: string;
  }
> = {
  aqi: {
    label: 'Утаа (PM2.5)',
    legendMin: '0 Сайн',
    legendMax: '150+ Муу',
    gradientClass: 'from-success via-warning to-dark-error',
    legendTitle: 'Агаарын чанар (PM2.5)',
  },
  temp: {
    label: 'Температур',
    legendMin: '-30°C',
    legendMax: '0°C',
    gradientClass: 'from-dark-primary via-dark-surface-container-highest to-dark-secondary',
    legendTitle: 'Дулааны шатлал',
  },
  wind: {
    label: 'Салхи',
    legendMin: '0 км/ц',
    legendMax: '40 км/ц',
    gradientClass: 'from-dark-surface-container-highest via-dark-primary to-success',
    legendTitle: 'Салхины хурд',
  },
  snow: {
    label: 'Цас',
    legendMin: '0 см',
    legendMax: '20+ см',
    gradientClass: 'from-dark-surface-container-highest via-sky-400 to-white',
    legendTitle: 'Цасан бүрхүүл',
  },
};

export function MapView({
  cities,
  selectedCity,
  airResult,
  locationSmoke,
  onSelectLocationData,
  onOpenDashboardForLocation,
  settings,
  isLive,
}: MapViewProps) {
  const [scope, setScope] = useState<MapScope>('ub');
  const [layer, setLayer] = useState<MapLayer>('aqi');
  const [selectedStationUid, setSelectedStationUid] = useState<number | null>(null);

  const [mapQuery, setMapQuery] = useState('');
  const [focusedAimagId, setFocusedAimagId] = useState<string>('all');
  const [loadedSoumCities, setLoadedSoumCities] = useState<CityWeatherData[]>([]);
  const [soumsLoading, setSoumsLoading] = useState(false);
  const [panTrigger, setPanTrigger] = useState(0);

  const stations = airResult?.data?.stations ?? [];
  const cfg = LAYER_CONFIG[layer];
  const selectedAqiTier = getAqiTier(selectedCity.aqi);

  const searchMatches = useMemo(() => {
    const q = mapQuery.trim();
    if (!q) return [];
    return MONGOLIA_SOUMS.filter((s) =>
      matchesMongolianQuery(q, s.nameMn, s.aimagNameMn, s.regionMn)
    ).slice(0, 12);
  }, [mapQuery]);

  const mapLocations = useMemo(() => {
    const byId = new Map<string, CityWeatherData>();
    for (const c of cities) {
      byId.set(c.id, c);
    }
    for (const sc of loadedSoumCities) {
      byId.set(sc.id, sc);
    }
    if (!byId.has(selectedCity.id)) {
      byId.set(selectedCity.id, selectedCity);
    }

    const all = Array.from(byId.values());
    if (focusedAimagId === 'all') {
      return all;
    }
    return all.filter((loc) => loc.aimagId === focusedAimagId || loc.id === selectedCity.id);
  }, [cities, loadedSoumCities, selectedCity, focusedAimagId]);

  const handleLoadAimagOnMap = async (aimagId: string) => {
    setFocusedAimagId(aimagId);
    if (aimagId === 'all') {
      setLoadedSoumCities([]);
      return;
    }

    const aimagCenter = cities.find((c) => c.aimagId === aimagId);
    if (aimagCenter) {
      onSelectLocationData(aimagCenter);
      setPanTrigger((n) => n + 1);
    }

    const aimagSoums = getSoumsByAimag(aimagId);
    if (aimagSoums.length > 0) {
      setSoumsLoading(true);
      const liveSoums = await fetchLocationsWeatherAndAir(aimagSoums);
      setLoadedSoumCities(liveSoums);
      setSoumsLoading(false);
    }
  };

  const handlePickSearchedSoum = async (soum: SoumLocation) => {
    setMapQuery('');
    setScope('mn');
    setSoumsLoading(true);
    const [liveSoum] = await fetchLocationsWeatherAndAir([soum]);
    setSoumsLoading(false);
    if (liveSoum) {
      setLoadedSoumCities((prev) => {
        const filtered = prev.filter((item) => item.id !== liveSoum.id);
        return [liveSoum, ...filtered];
      });
      onSelectLocationData(liveSoum);
      setPanTrigger((n) => n + 1);
    }
  };

  const handleSelectMapPoint = async (lat: number, lon: number) => {
    const id = `point_${lat.toFixed(3)}_${lon.toFixed(3)}`;
    const coordLabel = `${lat.toFixed(3)}°N, ${lon.toFixed(3)}°E`;
    const placeholderSoum: SoumLocation = {
      id,
      nameMn: coordLabel,
      aimagId: 'custom',
      aimagNameMn: 'Зураг дээр сонгосон цэг',
      regionId: 'central',
      regionMn: 'Шууд координат',
      lat,
      lon,
      elevationM: 1300,
    };

    const immediate = buildFallbackCityFromSoum(placeholderSoum);
    setLoadedSoumCities((prev) => [immediate, ...prev.filter((item) => item.id !== id)]);
    onSelectLocationData(immediate);
    setSoumsLoading(true);

    try {
      const [[livePoint], enrichment] = await Promise.all([
        fetchLocationsWeatherAndAir([placeholderSoum], true),
        fetchLocationEnrichment(lat, lon),
      ]);

      const resolvedName =
        enrichment.district && enrichment.address
          ? `${enrichment.district} · ${enrichment.address}`
          : enrichment.address || enrichment.district || coordLabel;

      const updated: CityWeatherData = {
        ...(livePoint ?? immediate),
        id,
        nameMn: resolvedName,
        regionMn: coordLabel,
      };

      setLoadedSoumCities((prev) => [updated, ...prev.filter((item) => item.id !== id)]);
      onSelectLocationData(updated);
    } finally {
      setSoumsLoading(false);
    }
  };

  return (
    <main className="flex flex-col gap-5">
      {/* Header + Scope Switcher */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-2xl font-semibold text-light-on-surface dark:text-dark-on-surface">
            {scope === 'ub' && layer === 'aqi'
              ? 'Улаанбаатарын утааны интерактив зураг'
              : 'Монгол орны аймаг, сумдын цаг агаар ба утааны зураг'}
          </h1>
          <span className="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {scope === 'ub' && layer === 'aqi'
              ? `${isLive ? 'WAQI шууд станц' : 'Станцын загвар'} · ${stations.length} станц · Байршил ба утааны бүс`
              : `${isLive ? 'Шууд радар' : 'Үндсэн зураг'} · ${mapLocations.length} байршил (${MONGOLIA_SOUMS.length} сум бүртгэлтэй)`}
          </span>
        </div>

        {/* Scope Toggle: UB Smoke vs Mongolia All Aimags/Soums */}
        <div
          className="flex items-center gap-1 bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-full p-1 self-start md:self-auto"
          role="group"
          aria-label="Газрын зургийн хамрах хүрээ"
        >
          <button
            type="button"
            onClick={() => {
              setScope('ub');
              setLayer('aqi');
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-label text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              scope === 'ub'
                ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
            }`}
          >
            <Wind className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Улаанбаатарын утаа</span>
          </button>
          <button
            type="button"
            onClick={() => setScope('mn')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-label text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              scope === 'mn'
                ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
            }`}
          >
            <MapIcon className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Монгол орон (Аймаг, сум)</span>
          </button>
        </div>
      </header>

      <AqiExplainer compact />

      {/* Layer Switcher + Mongolia Soum Search Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div
          className="flex items-center gap-1 bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-full p-1 self-start overflow-x-auto max-w-full"
          role="group"
          aria-label="Газрын зургийн давхарга"
        >
          {(
            [
              { id: 'aqi', label: 'Утаа (PM2.5)' },
              { id: 'temp', label: 'Температур' },
              { id: 'wind', label: 'Салхи' },
              { id: 'snow', label: 'Цас' },
            ] as { id: MapLayer; label: string }[]
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setLayer(item.id);
                if (item.id !== 'aqi') {
                  setScope('mn');
                }
              }}
              className={`px-3.5 py-1.5 rounded-full font-label text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                layer === item.id
                  ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Search any Aimag or Soum right from the Map tab */}
        <div className="relative w-full lg:max-w-sm">
          <div className="flex items-center gap-2 rounded-[10px] bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3.5 py-2 focus-within:border-light-primary dark:focus-within:border-dark-primary transition-colors">
            <Search className="w-4 h-4 text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0" aria-hidden="true" />
            <input
              type="search"
              value={mapQuery}
              onChange={(e) => setMapQuery(e.target.value)}
              placeholder="Аймаг, сум хайх (жишээ: Хархорин, Замын-Үүд)..."
              aria-label="Газрын зураг дээр аймаг, сум хайх"
              className="w-full bg-transparent border-0 p-0 font-body text-xs sm:text-sm text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:outline-none focus:ring-0"
            />
            {soumsLoading && (
              <Loader2 className="w-4 h-4 animate-spin text-light-primary dark:text-dark-primary shrink-0" />
            )}
          </div>

          {searchMatches.length > 0 && (
            <div className="absolute top-full left-0 right-0 mt-1.5 z-30 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-xl p-1.5 max-h-64 overflow-y-auto flex flex-col gap-0.5">
              {searchMatches.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => void handlePickSearchedSoum(s)}
                  className="w-full px-3 py-2 rounded-lg text-left flex items-center justify-between gap-2 hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high transition-colors"
                >
                  <span className="font-body text-xs sm:text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                    {s.nameMn}
                  </span>
                  <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {s.aimagNameMn}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* UB Google Smoke Map OR Nationwide Mongolia Aimag & Soum Map */}
      {scope === 'ub' && layer === 'aqi' ? (
        <UbLocationSmokePanel
          locationSmoke={locationSmoke}
          stations={stations}
          selectedStationUid={selectedStationUid}
          onSelectStation={(st) => setSelectedStationUid(st.uid)}
          mapHeightClassName="h-[440px] sm:h-[520px]"
          headingTitle="Улаанбаатарын утааны газрын зураг ба байршил шалгагч"
        />
      ) : (
        <section
          aria-label="Монгол орны цаг агаар ба утааны интерактив зураг"
          className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-4 sm:p-5 flex flex-col gap-4"
        >
          {/* Aimag Quick Filter Chips to reveal soums on the map */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => void handleLoadAimagOnMap('all')}
              className={`px-3 py-1 rounded-full font-label text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors ${
                focusedAimagId === 'all'
                  ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-transparent'
                  : 'bg-light-surface-container dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
              }`}
            >
              Бүх 21 аймаг + УБ
            </button>
            {MONGOLIA_AIMAGS.map((aimag) => {
              const active = focusedAimagId === aimag.id;
              return (
                <button
                  key={aimag.id}
                  type="button"
                  onClick={() => void handleLoadAimagOnMap(aimag.id)}
                  className={`px-3 py-1 rounded-full font-label text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                    active
                      ? 'bg-light-primary/15 dark:bg-dark-primary/20 border-light-primary dark:border-dark-primary text-light-primary dark:text-dark-primary font-semibold'
                      : 'bg-light-surface-container dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                  }`}
                >
                  {aimag.nameMn}
                </button>
              );
            })}
          </div>

          <MongoliaWideMap
            locations={mapLocations}
            selectedCity={selectedCity}
            layer={layer}
            settings={settings}
            panTrigger={panTrigger}
            onSelectCity={onSelectLocationData}
            onSelectCoordinate={(lat, lon) => void handleSelectMapPoint(lat, lon)}
            onOpenDashboard={onOpenDashboardForLocation}
          />

          {/* Bottom Map Inspector + Legend */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-4">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-headline text-base font-semibold text-light-on-surface dark:text-dark-on-surface">
                    {selectedCity.nameMn}
                  </span>
                  <span className="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {selectedCity.regionMn}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums mt-0.5">
                  <span className="text-light-primary dark:text-dark-primary">
                    {formatTemp(selectedCity.currentTempC, settings.tempUnit)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Салхи {formatWind(selectedCity.windKmh, settings.windUnit)}{' '}
                    {windDegToCompassMn(selectedCity.windDirDeg)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className={selectedAqiTier.textClass}>
                    {selectedCity.aqi} AQI ({selectedAqiTier.labelMn}) · PM2.5 {selectedCity.pm25} µg/m³
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{formatPressure(selectedCity.pressureHpa, settings.pressureUnit)}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onOpenDashboardForLocation(selectedCity)}
                className="self-start sm:self-center rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary px-3.5 py-1.5 font-label text-xs font-semibold whitespace-nowrap hover:opacity-90 transition-opacity"
              >
                Самбар руу орох
              </button>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <span className="font-label text-[11px] uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap">
                {cfg.legendTitle}
              </span>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] text-light-primary dark:text-dark-primary tabular-nums whitespace-nowrap">
                  {cfg.legendMin}
                </span>
                <div className={`w-28 sm:w-36 h-2 rounded-full bg-gradient-to-r ${cfg.gradientClass}`} />
                <span className="font-mono text-[11px] text-light-secondary dark:text-dark-secondary tabular-nums whitespace-nowrap">
                  {cfg.legendMax}
                </span>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Atmospheric Ridge Summary */}
      <div className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-4 sm:p-5 flex items-center justify-between gap-4">
        <div>
          <span className="font-label text-sm font-semibold text-light-on-surface dark:text-dark-on-surface block">
            Сибирийн их даралтын орон
          </span>
          <span className="font-body text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
            Төв болон хойд тал нутгаар {formatPressure(selectedCity.pressureHpa, settings.pressureUnit)} даралттай тогтуун өвөл үргэлжилж байна.
          </span>
        </div>
        <Gauge className="w-6 h-6 text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true" />
      </div>
    </main>
  );
}
