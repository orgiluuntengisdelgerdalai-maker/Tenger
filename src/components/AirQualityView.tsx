import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Crosshair,
  Footprints,
  LocateFixed,
  MapPin,
  RefreshCw,
  ShieldAlert,
  Wind,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AirFetchResult } from '../services/airApi';
import { fetchLocationEnrichment, type LocationEnrichment } from '../services/locationAirApi';
import type { AppSettings, CityWeatherData, WaqiStation } from '../types/weather';
import { formatWind, getAqiTier, windDegToCompassMn } from '../utils/formatters';
import {
  estimateLocalSmoke,
  formatDistanceMn,
  UB_CENTER,
  UB_PRESET_LOCATIONS,
  type UbPresetLocation,
} from '../utils/geoSmoke';
import { UlaanbaatarSmokeMap } from './UlaanbaatarSmokeMap';

interface AirQualityViewProps {
  ubCity: CityWeatherData;
  airResult: AirFetchResult | null;
  settings: AppSettings;
  isLoading: boolean;
  updatedAtMn: string;
  autoGpsRequestId?: number;
  onRefresh: () => void;
}

type LevelFilter = 'all' | 'clean' | 'moderate' | 'unhealthy';

function formatUbTime(isoStr: string): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ulaanbaatar',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(isoStr));
  } catch {
    return '--:--';
  }
}

export function AirQualityView({
  ubCity,
  airResult,
  settings,
  isLoading,
  updatedAtMn,
  autoGpsRequestId = 0,
  onRefresh,
}: AirQualityViewProps) {
  const [levelFilter, setLevelFilter] = useState<LevelFilter>('all');
  const [selectedStationUid, setSelectedStationUid] = useState<number | null>(null);
  const [selectedHistoryIdx, setSelectedHistoryIdx] = useState<number | null>(null);

  const [targetCoord, setTargetCoord] = useState<{
    lat: number;
    lng: number;
    label: string;
    isGps: boolean;
    accuracyM?: number;
  }>({
    lat: UB_CENTER.lat,
    lng: UB_CENTER.lng,
    label: 'Сүхбаатарын талбай (Төв цэг)',
    isGps: false,
  });
  const [panTrigger, setPanTrigger] = useState(0);
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [enrichment, setEnrichment] = useState<LocationEnrichment | null>(null);
  const [enrichmentLoading, setEnrichmentLoading] = useState(false);

  const enrichReqIdRef = useRef(0);
  const handledAutoGpsRef = useRef(0);

  const airData = airResult?.data;
  const stations = airData?.stations ?? [];
  const avgAqi = airData?.avgAqi ?? ubCity.aqi;
  const avgLevel = airData?.level ?? getAqiTier(avgAqi).labelMn;
  const cleanest3 = airData?.cleanest3 ?? [];
  const dirtiest3 = airData?.dirtiest3 ?? [];
  const history = airData?.history ?? [];

  const loadEnrichmentForPoint = useCallback(async (lat: number, lng: number) => {
    const reqId = ++enrichReqIdRef.current;
    setEnrichmentLoading(true);
    const res = await fetchLocationEnrichment(lat, lng);
    if (reqId === enrichReqIdRef.current) {
      setEnrichment(res);
      setEnrichmentLoading(false);
    }
  }, []);

  const handleDetectMyLocation = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoError('Энэ хөтөч байршил тодорхойлох үйлчилгээг дэмжихгүй байна.');
      return;
    }

    setGeoLoading(true);
    setGeoError(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const accuracyM = Number.isFinite(pos.coords.accuracy)
          ? Math.round(pos.coords.accuracy)
          : undefined;

        setTargetCoord({
          lat,
          lng,
          label: 'Таны одоогийн байршил (GPS)',
          isGps: true,
          accuracyM,
        });
        setPanTrigger((n) => n + 1);
        setGeoLoading(false);
        void loadEnrichmentForPoint(lat, lng);
      },
      (err) => {
        setGeoLoading(false);
        if (err.code === 1) {
          setGeoError(
            'Байршил авах зөвшөөрөл олгогдоогүй байна. Хөтчийн зөвшөөрлийг нээх эсвэл газрын зураг дээр дарж шалгана уу.'
          );
        } else if (err.code === 2) {
          setGeoError('Төхөөрөмжийн байршил тодорхойлогдсонгүй. Доорх цэгүүдээс сонгоно уу.');
        } else {
          setGeoError('Байршил тодорхойлох хугацаа хэтэрлээ. Дахин оролдоно уу.');
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000,
      }
    );
  }, [loadEnrichmentForPoint]);

  useEffect(() => {
    if (autoGpsRequestId > 0 && autoGpsRequestId !== handledAutoGpsRef.current) {
      handledAutoGpsRef.current = autoGpsRequestId;
      handleDetectMyLocation();
    }
  }, [autoGpsRequestId, handleDetectMyLocation]);

  const handleSelectPreset = useCallback(
    (preset: UbPresetLocation) => {
      setGeoError(null);
      setTargetCoord({
        lat: preset.lat,
        lng: preset.lng,
        label: `${preset.nameMn} (${preset.zoneMn})`,
        isGps: false,
      });
      setPanTrigger((n) => n + 1);
      void loadEnrichmentForPoint(preset.lat, preset.lng);
    },
    [loadEnrichmentForPoint]
  );

  const handleSelectMapCoordinate = useCallback(
    (lat: number, lng: number) => {
      setGeoError(null);
      setTargetCoord({
        lat,
        lng,
        label: 'Газрын зураг дээр сонгосон цэг',
        isGps: false,
      });
      void loadEnrichmentForPoint(lat, lng);
    },
    [loadEnrichmentForPoint]
  );

  const handleSelectStationMarker = useCallback((station: WaqiStation) => {
    setSelectedStationUid(station.uid);
  }, []);

  const localEstimate = useMemo(
    () =>
      estimateLocalSmoke(
        targetCoord.lat,
        targetCoord.lng,
        stations,
        enrichment?.googleAir?.aqi ?? null,
        enrichment?.googleAir?.pm25 ?? null
      ),
    [targetCoord.lat, targetCoord.lng, stations, enrichment]
  );

  const localTier = getAqiTier(localEstimate.estimatedAqi);

  const resolvedLocationName = useMemo(() => {
    if (enrichment?.district && enrichment?.address) {
      return `${enrichment.district} · ${enrichment.address}`;
    }
    if (enrichment?.address) return enrichment.address;
    if (enrichment?.district) return enrichment.district;
    return targetCoord.label;
  }, [enrichment, targetCoord.label]);

  const filteredStations = useMemo(() => {
    if (levelFilter === 'all') return stations;
    if (levelFilter === 'clean') return stations.filter((s) => s.aqi <= 50);
    if (levelFilter === 'moderate') return stations.filter((s) => s.aqi > 50 && s.aqi <= 100);
    return stations.filter((s) => s.aqi > 100);
  }, [stations, levelFilter]);

  const selectedStation =
    stations.find((s) => s.uid === selectedStationUid) ?? stations[0] ?? null;

  const valleyTier = getAqiTier(avgAqi);
  const scaleMarkerPct = Math.min(96, Math.max(3, (avgAqi / 250) * 100));

  const maxHistoryAqi = Math.max(150, ...history.map((h) => h.avgAqi));
  const activeHistoryIdx =
    selectedHistoryIdx !== null && selectedHistoryIdx < history.length
      ? selectedHistoryIdx
      : Math.max(0, history.length - 1);
  const activeHistoryPoint = history[activeHistoryIdx] ?? null;

  const cleanestHistory = useMemo(() => {
    if (!history.length) return null;
    return history.reduce((best, cur) => (cur.avgAqi < best.avgAqi ? cur : best), history[0]);
  }, [history]);

  const peakHistory = useMemo(() => {
    if (!history.length) return null;
    return history.reduce((worst, cur) => (cur.avgAqi > worst.avgAqi ? cur : worst), history[0]);
  }, [history]);

  const isFromApi = airResult?.source === 'api';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-11 gap-6 items-start">
      {/* Main Column */}
      <main className="lg:col-span-7 flex flex-col gap-6">
        {/* Header */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-2xl font-semibold text-light-on-surface dark:text-dark-on-surface">
              Улаанбаатарын утаа ба агаарын чанар
            </h1>
            <span className="font-body text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              /api/air серверийн шууд хэмжилт ба станцын сүлжээ
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              <span>{isFromApi ? (airData?.cached ? 'Кэш (10м)' : 'Шинэ WAQI') : 'Түр горим'}</span>
              <span aria-hidden="true"> · </span>
              <span>{stations.length} станц</span>
              <span aria-hidden="true"> · </span>
              <span>{airData?.updatedAt ? formatUbTime(airData.updatedAt) : updatedAtMn}</span>
            </div>
            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoading}
              aria-label="Агаарын чанарын мэдээлэл шинэчлэх"
              className="min-h-[36px] min-w-[36px] rounded-[10px] bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </header>

        {/* Env Notice if backend secrets not yet configured */}
        {airResult?.source === 'fallback' && airResult.noticeMn && (
          <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-light-on-surface dark:text-dark-on-surface">
            <span>{airResult.noticeMn}</span>
            <button
              type="button"
              onClick={onRefresh}
              className="font-label font-semibold text-amber-700 dark:text-dark-secondary hover:underline whitespace-nowrap shrink-0"
            >
              Дахин шалгах
            </button>
          </div>
        )}

        {/* My Location Air Pollution Analyzer + Interactive Ulaanbaatar Google Map */}
        <section
          aria-label="Миний байршлаар утаа тодорхойлох"
          className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-5 lg:p-6 flex flex-col gap-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <span className="font-label text-xs font-semibold uppercase tracking-wider text-light-primary dark:text-dark-primary flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                Миний байршлаар утаа тодорхойлох
              </span>
              <span className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                GPS байршил эсвэл газрын зураг дээрх дурын цэгээр Улаанбаатарын утаажилтыг тооцоолно
              </span>
            </div>

            <button
              type="button"
              onClick={handleDetectMyLocation}
              disabled={geoLoading}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary px-4 py-2 font-label text-xs font-semibold whitespace-nowrap shrink-0 hover:opacity-90 transition-opacity disabled:opacity-60"
            >
              {geoLoading ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{geoLoading ? 'Байршил авч байна...' : 'Миний байршлыг авах'}</span>
            </button>
          </div>

          {/* Preset Ulaanbaatar Neighborhood Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {UB_PRESET_LOCATIONS.map((preset) => {
              const isSelected =
                !targetCoord.isGps &&
                Math.abs(targetCoord.lat - preset.lat) < 0.001 &&
                Math.abs(targetCoord.lng - preset.lng) < 0.001;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectPreset(preset)}
                  className={`px-3 py-1.5 rounded-full font-label text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                    isSelected
                      ? 'bg-light-primary/15 dark:bg-dark-primary/20 border-light-primary dark:border-dark-primary text-light-primary dark:text-dark-primary font-semibold'
                      : 'bg-light-surface-container dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                  }`}
                >
                  {preset.nameMn}
                </button>
              );
            })}
          </div>

          {/* GPS Permission / Lookup Error Notice */}
          {geoError && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-2.5 text-xs text-light-on-surface dark:text-dark-on-surface">
              {geoError}
            </div>
          )}

          {/* Outside Ulaanbaatar Warning with Quick Return to UB */}
          {!localEstimate.insideUb && (
            <div className="rounded-xl bg-sky-500/10 border border-sky-500/30 px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-light-on-surface dark:text-dark-on-surface">
              <span>
                Таны сонгосон байршил Улаанбаатараас{' '}
                <strong className="font-mono">
                  {formatDistanceMn(localEstimate.distanceFromUbKm)}
                </strong>{' '}
                зайд байна.
              </span>
              <button
                type="button"
                onClick={() => handleSelectPreset(UB_PRESET_LOCATIONS[0])}
                className="font-label font-semibold text-light-primary dark:text-dark-primary hover:underline whitespace-nowrap shrink-0 self-start sm:self-auto"
              >
                Улаанбаатарын төв рүү шилжих →
              </button>
            </div>
          )}

          {/* Local Location AQI Result Card */}
          <div className="rounded-[14px] bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-4 sm:p-5 flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex flex-col gap-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <Crosshair className="w-4 h-4 text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true" />
                  <span className="font-label text-sm font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                    {enrichmentLoading ? 'Хаяг тодорхойлж байна...' : resolvedLocationName}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  {targetCoord.lat.toFixed(4)}°N · {targetCoord.lng.toFixed(4)}°E
                  {targetCoord.accuracyM ? ` · Нарийвчлал ±${targetCoord.accuracyM} м` : ''}
                </span>
                <span className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                  {localEstimate.methodLabelMn}
                </span>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <div className="text-right">
                  <span className="font-display text-4xl font-semibold text-light-on-surface dark:text-dark-on-surface tabular-nums block leading-none">
                    {localEstimate.estimatedAqi}
                  </span>
                  <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    PM2.5 ~{localEstimate.approxPm25} µg/m³
                  </span>
                </div>
                <span
                  className={`inline-flex items-center rounded-full px-3 py-1 font-label text-xs font-semibold whitespace-nowrap ${localTier.badgeClass}`}
                >
                  {localEstimate.levelMn}
                </span>
              </div>
            </div>

            {/* Nearest 3 Stations by Distance */}
            {localEstimate.nearbyStations.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-3 border-t border-light-outline-variant dark:border-dark-outline-variant">
                {localEstimate.nearbyStations.map((st, idx) => (
                  <button
                    key={`near-${st.uid}`}
                    type="button"
                    onClick={() => setSelectedStationUid(st.uid)}
                    className="rounded-[10px] bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 flex items-center justify-between gap-2 text-left hover:border-light-primary dark:hover:border-dark-primary transition-colors"
                  >
                    <div className="min-w-0">
                      <span className="font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface block truncate">
                        {idx === 0 ? 'Хамгийн ойр: ' : ''}
                        {st.name}
                      </span>
                      <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                        {formatDistanceMn(st.distanceKm)} зайтай
                      </span>
                    </div>
                    <span
                      className={`font-mono text-sm font-semibold tabular-nums shrink-0 ${getAqiTier(st.aqi).textClass}`}
                    >
                      {st.aqi}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <p className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Зөвлөмж: {localTier.adviceShortMn}
            </p>
          </div>

          {/* Interactive Google Map of Ulaanbaatar */}
          <div className="flex flex-col gap-2">
            <UlaanbaatarSmokeMap
              userLat={targetCoord.lat}
              userLng={targetCoord.lng}
              locationLabel={resolvedLocationName}
              localAqi={localEstimate.estimatedAqi}
              stations={stations}
              selectedStationUid={selectedStationUid}
              panTrigger={panTrigger}
              onSelectCoordinate={handleSelectMapCoordinate}
              onSelectStation={handleSelectStationMarker}
            />
            <span className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Зөвлөгөө: Газрын зураг дээр дурын гудамж эсвэл хороолол дээр дарж тухайн цэгийн утаажилтыг шууд тодорхойлно уу.
            </span>
          </div>
        </section>

        {/* Hero Valley AQI Overview */}
        <section
          aria-label="Хотын дундаж AQI"
          className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-6 flex flex-col gap-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex flex-col gap-1">
              <span className="font-label text-xs font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Хотын дундаж AQI
              </span>
              <div className="flex items-baseline gap-4 mt-1">
                <span className="font-display text-5xl sm:text-6xl font-semibold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {avgAqi}
                </span>
                <span
                  className={`inline-flex items-center rounded-full px-3.5 py-1 font-label text-xs font-semibold whitespace-nowrap ${valleyTier.badgeClass}`}
                >
                  {avgLevel}
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:items-end gap-1 font-mono tabular-nums">
              <span className="text-sm font-medium text-light-on-surface dark:text-dark-on-surface">
                PM2.5 · {ubCity.pm25} µg/m³
              </span>
              <span className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                PM10 · {ubCity.pm10} µg/m³
              </span>
              <span className="font-body text-xs sm:text-sm text-light-primary dark:text-dark-primary mt-0.5">
                {windDegToCompassMn(ubCity.windDirDeg)} зүгийн {formatWind(ubCity.windKmh, settings.windUnit)} салхи{' '}
                {ubCity.windKmh >= 10 ? 'утааг сийрэгжүүлж байна' : 'сул байгаа тул утаа тогтох төлөвтэй'}
              </span>
            </div>
          </div>

          {/* AQI Scale Bar with Live Indicator */}
          <div className="flex flex-col gap-2 pt-1">
            <div className="relative w-full h-3 rounded-full bg-light-surface-container-highest dark:bg-dark-surface-container-highest overflow-hidden flex">
              <div className="h-full w-1/5 bg-success" />
              <div className="h-full w-1/5 bg-warning" />
              <div className="h-full w-1/5 bg-dark-secondary" />
              <div className="h-full w-2/5 bg-dark-error" />
              <div
                className="absolute top-0 bottom-0 w-1.5 bg-white shadow ring-1 ring-black/40 rounded-full"
                style={{ left: `calc(${scaleMarkerPct}% - 3px)` }}
                aria-hidden="true"
              />
            </div>
            <div className="flex items-center justify-between font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              <span>0 Сайн</span>
              <span>50 Дунд</span>
              <span>100 Эмзэг</span>
              <span>150 Муу</span>
              <span>250+ Аюултай</span>
            </div>
          </div>
        </section>

        {/* Cleanest 3 & Dirtiest 3 Stations */}
        {(cleanest3.length > 0 || dirtiest3.length > 0) && (
          <section aria-label="Хамгийн цэвэр ба бохир 3 станц" className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Cleanest 3 */}
            <div className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="font-label text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-success flex items-center gap-1.5">
                  <ArrowDownRight className="w-4 h-4" aria-hidden="true" />
                  Хамгийн цэвэр 3
                </span>
                <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Бага AQI
                </span>
              </div>
              <div className="flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                {cleanest3.map((st, i) => (
                  <button
                    key={`clean-${st.uid}-${i}`}
                    type="button"
                    onClick={() => setSelectedStationUid(st.uid)}
                    className="py-2.5 flex items-center justify-between gap-2 text-left hover:opacity-85 transition-opacity"
                  >
                    <div className="min-w-0">
                      <span className="font-label text-sm font-semibold text-light-on-surface dark:text-dark-on-surface block truncate">
                        {i + 1}. {st.name}
                      </span>
                      <span className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {st.level}
                      </span>
                    </div>
                    <span className={`font-mono text-base font-semibold tabular-nums shrink-0 ${getAqiTier(st.aqi).textClass}`}>
                      {st.aqi}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Dirtiest 3 */}
            <div className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="font-label text-xs font-semibold uppercase tracking-wider text-rose-600 dark:text-dark-error flex items-center gap-1.5">
                  <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                  Хамгийн бохир 3
                </span>
                <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Их AQI
                </span>
              </div>
              <div className="flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                {dirtiest3.map((st, i) => (
                  <button
                    key={`dirty-${st.uid}-${i}`}
                    type="button"
                    onClick={() => setSelectedStationUid(st.uid)}
                    className="py-2.5 flex items-center justify-between gap-2 text-left hover:opacity-85 transition-opacity"
                  >
                    <div className="min-w-0">
                      <span className="font-label text-sm font-semibold text-light-on-surface dark:text-dark-on-surface block truncate">
                        {i + 1}. {st.name}
                      </span>
                      <span className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {st.level}
                      </span>
                    </div>
                    <span className={`font-mono text-base font-semibold tabular-nums shrink-0 ${getAqiTier(st.aqi).textClass}`}>
                      {st.aqi}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* All Monitoring Stations from /api/air */}
        <section
          aria-label="Станцуудын жагсаалт"
          className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-5 lg:p-6 flex flex-col gap-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="font-label text-xs font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Улаанбаатарын станцууд
            </h2>

            <div
              className="flex items-center gap-1 bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-full p-1 overflow-x-auto"
              role="group"
              aria-label="AQI түвшнээр шүүх"
            >
              {(
                [
                  { id: 'all', label: 'Бүгд' },
                  { id: 'clean', label: 'Сайн (≤50)' },
                  { id: 'moderate', label: 'Дунд (51-100)' },
                  { id: 'unhealthy', label: 'Их (>100)' },
                ] as { id: LevelFilter; label: string }[]
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setLevelFilter(f.id)}
                  className={`px-3 py-1 rounded-full font-label text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    levelFilter === f.id
                      ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {filteredStations.length === 0 ? (
            <div className="py-6 text-center text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Энэ түвшинд станц олдсонгүй.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredStations.map((station) => {
                const tier = getAqiTier(station.aqi);
                const isSelected = station.uid === selectedStation?.uid;
                return (
                  <button
                    key={station.uid}
                    type="button"
                    onClick={() => setSelectedStationUid(station.uid)}
                    className={`text-left rounded-[12px] p-4 flex items-center justify-between gap-3 border transition-colors ${
                      isSelected
                        ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high border-light-primary dark:border-dark-primary'
                        : 'bg-light-surface-container dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary/60 dark:hover:border-dark-primary/60'
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="font-label text-sm font-semibold text-light-on-surface dark:text-dark-on-surface block truncate">
                        {station.name}
                      </span>
                      <span className="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums block mt-0.5">
                        {station.lat.toFixed(2)}°N · {station.lon.toFixed(2)}°E
                      </span>
                    </div>
                    <div className="text-right shrink-0">
                      <span className={`font-headline text-2xl font-semibold tabular-nums block ${tier.textClass}`}>
                        {station.aqi}
                      </span>
                      <span className={`font-label text-[11px] font-semibold ${tier.textClass}`}>
                        {station.level}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Selected Station Advice Strip */}
          {selectedStation && (
            <div className="rounded-[12px] bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 font-medium text-light-on-surface dark:text-dark-on-surface">
                <Activity className="w-4 h-4 text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true" />
                <span>
                  {selectedStation.name}: {getAqiTier(selectedStation.aqi).adviceShortMn}
                </span>
              </div>
              <span className="font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums whitespace-nowrap">
                {formatUbTime(selectedStation.time)}
              </span>
            </div>
          )}
        </section>

        {/* 6 Pollutant Breakdown */}
        <section
          aria-label="Бохирдуулагчийн задаргаа"
          className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-5 lg:p-6 flex flex-col gap-4"
        >
          <h2 className="font-label text-xs font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Бохирдуулагчийн задаргаа
          </h2>

          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
            {[
              { code: 'PM2.5', value: ubCity.pm25, unit: 'µg/m³' },
              { code: 'PM10', value: ubCity.pm10, unit: 'µg/m³' },
              { code: 'SO₂', value: ubCity.so2, unit: 'µg/m³' },
              { code: 'NO₂', value: ubCity.no2, unit: 'µg/m³' },
              { code: 'CO', value: ubCity.co, unit: 'мг/м³' },
              { code: 'O₃', value: ubCity.o3, unit: 'µg/m³' },
            ].map((p) => (
              <div
                key={p.code}
                className="rounded-[10px] bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-3 text-center"
              >
                <span className="font-label text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant block">
                  {p.code}
                </span>
                <span className="font-mono text-base font-medium text-light-on-surface dark:text-dark-on-surface tabular-nums block my-0.5">
                  {p.value}
                </span>
                <span className="font-mono text-[11px] text-light-outline dark:text-dark-outline block">
                  {p.unit}
                </span>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Right Column: 24h Readings History Chart & Health Guidance */}
      <aside
        aria-label="Сүүлийн 24 цагийн дундаж AQI түүх ба зөвлөмж"
        className="lg:col-span-4 rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-5 lg:p-6 flex flex-col justify-between gap-6 lg:min-h-[calc(100vh-3rem)]"
      >
        <div className="flex flex-col gap-6">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-xs font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              24 цагийн AQI түүх
            </span>
            {peakHistory && (
              <span className="font-mono text-xs text-light-primary dark:text-dark-primary tabular-nums">
                Оргил {formatUbTime(peakHistory.at)} ({peakHistory.avgAqi})
              </span>
            )}
          </div>

          {/* 24h Readings Mini Chart */}
          <div className="rounded-[12px] bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-4 flex flex-col gap-3">
            {history.length === 0 ? (
              <div className="h-32 flex items-center justify-center text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Сүүлийн 24 цагийн бичлэг хараахан бүрдээгүй байна.
              </div>
            ) : (
              <>
                <div className="flex items-end justify-between gap-1.5 h-36 pt-4">
                  {history.slice(-12).map((point, idx, arr) => {
                    const realIdx = history.length - arr.length + idx;
                    const heightPct = Math.max(16, Math.min(100, (point.avgAqi / maxHistoryAqi) * 100));
                    const tier = getAqiTier(point.avgAqi);
                    const isSelected = realIdx === activeHistoryIdx;
                    return (
                      <button
                        key={point.at + idx}
                        type="button"
                        onClick={() => setSelectedHistoryIdx(realIdx)}
                        className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end group min-w-0"
                      >
                        <span className="font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums truncate">
                          {point.avgAqi}
                        </span>
                        <div
                          className={`w-full rounded-[5px] transition-opacity ${tier.barClass} ${
                            isSelected
                              ? 'ring-2 ring-light-on-surface dark:ring-white opacity-100'
                              : 'opacity-80 group-hover:opacity-100'
                          }`}
                          style={{ height: `${heightPct}%` }}
                        />
                        <span
                          className={`font-mono text-[10px] tabular-nums truncate ${
                            isSelected
                              ? 'text-light-primary dark:text-dark-primary font-semibold'
                              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                          }`}
                        >
                          {formatUbTime(point.at).slice(0, 2)}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {activeHistoryPoint && (
                  <div className="pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between text-xs font-mono tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <span>
                      {formatUbTime(activeHistoryPoint.at)}:{' '}
                      <strong className="text-light-on-surface dark:text-dark-on-surface">
                        {activeHistoryPoint.avgAqi} AQI
                      </strong>
                    </span>
                    <span>
                      {activeHistoryPoint.level} · {activeHistoryPoint.stationCount} станц
                    </span>
                  </div>
                )}

                {cleanestHistory && (
                  <p className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Хамгийн цэвэр үе:{' '}
                    <strong className="font-mono text-light-primary dark:text-dark-primary">
                      {formatUbTime(cleanestHistory.at)}
                    </strong>{' '}
                    ({cleanestHistory.avgAqi} AQI)
                  </p>
                )}
              </>
            )}
          </div>

          {/* Health Guidance */}
          <div className="flex flex-col gap-3">
            <span className="font-label text-xs font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Эрүүл мэндийн зөвлөмж
            </span>

            <div className="rounded-[12px] bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-4 flex items-start gap-3">
              <Wind className="w-5 h-5 text-emerald-600 dark:text-success shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <span className="font-label text-sm font-semibold text-light-on-surface dark:text-dark-on-surface block">
                  Агааржуулах тохиромжтой цаг
                </span>
                <span className="font-body text-xs sm:text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  12:00 – 16:00 цагийн хооронд салхи утааг сарниулах тул цонхоо нээж агаар сэлгэнэ үү.
                </span>
              </div>
            </div>

            <div className="rounded-[12px] bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-4 flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-amber-600 dark:text-warning shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <span className="font-label text-sm font-semibold text-light-on-surface dark:text-dark-on-surface block">
                  Амны хаалтын зөвлөмж
                </span>
                <span className="font-body text-xs sm:text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Орой болон шөнийн цагаар гэр хороолол орчимд KN95 шүүлтүүртэй маск зүүнэ үү.
                </span>
              </div>
            </div>

            <div className="rounded-[12px] bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-4 flex items-start gap-3">
              <Footprints className="w-5 h-5 text-light-primary dark:text-dark-primary shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <span className="font-label text-sm font-semibold text-light-on-surface dark:text-dark-on-surface block">
                  Гадаах хөдөлгөөн
                </span>
                <span className="font-body text-xs sm:text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Өдрийн цагаар хэвийн; эмзэг бүлгийн хүмүүс оройн оргил ачааллын үед гадаах ачааллаа багасгана уу.
                </span>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
