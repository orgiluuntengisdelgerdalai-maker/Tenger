import { Crosshair, MapPin } from 'lucide-react';
import type { LocationSmokeController } from '../hooks/useLocationSmoke';
import type { WaqiStation } from '../types/weather';
import { getAqiTier } from '../utils/formatters';
import { formatDistanceMn, UB_PRESET_LOCATIONS } from '../utils/geoSmoke';
import { UlaanbaatarSmokeMap } from './UlaanbaatarSmokeMap';

interface UbLocationSmokePanelProps {
  locationSmoke: LocationSmokeController;
  stations: WaqiStation[];
  selectedStationUid: number | null;
  onSelectStation: (station: WaqiStation) => void;
  mapHeightClassName?: string;
  headingTitle?: string;
}

export function UbLocationSmokePanel({
  locationSmoke,
  stations,
  selectedStationUid,
  onSelectStation,
  mapHeightClassName = 'h-[360px] sm:h-[420px]',
  headingTitle = 'Газрын зургаар утаа шалгах',
}: UbLocationSmokePanelProps) {
  const {
    targetCoord,
    panTrigger,
    enrichmentLoading,
    localEstimate,
    resolvedLocationName,
    selectPreset,
    selectMapCoordinate,
  } = locationSmoke;

  const localTier = getAqiTier(localEstimate.estimatedAqi);

  return (
    <section
      aria-label={headingTitle}
      className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-5 lg:p-6 flex flex-col gap-5"
    >
      <div className="flex flex-col gap-0.5">
        <span className="font-label text-xs font-semibold uppercase tracking-wider text-light-primary dark:text-dark-primary flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
          {headingTitle}
        </span>
        <span className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Хороолол сонгох эсвэл газрын зураг дээрх дурын цэг дээр дарж утаажилтыг шалгана уу
        </span>
      </div>

      {/* Preset Ulaanbaatar Neighborhood Chips */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {UB_PRESET_LOCATIONS.map((preset) => {
          const isSelected =
            Math.abs(targetCoord.lat - preset.lat) < 0.001 &&
            Math.abs(targetCoord.lng - preset.lng) < 0.001;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => selectPreset(preset)}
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

      {/* Outside Ulaanbaatar Warning with Quick Return to UB */}
      {!localEstimate.insideUb && (
        <div className="rounded-xl bg-sky-500/10 border border-sky-500/30 px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-light-on-surface dark:text-dark-on-surface">
          <span>
            Сонгосон цэг Улаанбаатараас{' '}
            <strong className="font-mono">
              {formatDistanceMn(localEstimate.distanceFromUbKm)}
            </strong>{' '}
            зайд байна.
          </span>
          <button
            type="button"
            onClick={() => selectPreset(UB_PRESET_LOCATIONS[0])}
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
              <Crosshair
                className="w-4 h-4 text-light-primary dark:text-dark-primary shrink-0"
                aria-hidden="true"
              />
              <span className="font-label text-sm font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                {enrichmentLoading ? 'Хаяг тодорхойлж байна...' : resolvedLocationName}
              </span>
            </div>
            <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {targetCoord.lat.toFixed(4)}°N · {targetCoord.lng.toFixed(4)}°E
              {locationSmoke.enrichment?.openMeteoWeather && (
                <>
                  {' '}
                  · {locationSmoke.enrichment.openMeteoWeather.tempC}°C
                  {locationSmoke.enrichment.openMeteoWeather.windKmh !== null
                    ? ` · Салхи ${locationSmoke.enrichment.openMeteoWeather.windKmh} км/ц`
                    : ''}
                  {locationSmoke.enrichment.openMeteoWeather.humidity !== null
                    ? ` · Чийгшил ${locationSmoke.enrichment.openMeteoWeather.humidity}%`
                    : ''}
                </>
              )}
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
                onClick={() => onSelectStation(st)}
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
          heightClassName={mapHeightClassName}
          onSelectCoordinate={selectMapCoordinate}
          onSelectStation={onSelectStation}
        />
        <span className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Зөвлөгөө: Хиймэл дагуулын газрын зураг дээр томруулж, дурын гудамж эсвэл хороолол дээр дарж тухайн цэгийн утаажилтыг шууд шалгана уу.
        </span>
      </div>
    </section>
  );
}
