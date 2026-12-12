import { Gauge, Navigation, Snowflake, Wind } from 'lucide-react';
import { useState } from 'react';
import type { AppSettings, CityWeatherData, MapLayer } from '../types/weather';
import { formatPressure, formatTemp, formatWind, getAqiTier, windDegToCompassMn } from '../utils/formatters';
import { WeatherIcon } from './WeatherIcon';

interface MapViewProps {
  cities: CityWeatherData[];
  selectedCity: CityWeatherData;
  onSelectCity: (cityId: string) => void;
  onOpenDashboard: (cityId: string) => void;
  settings: AppSettings;
  isLive: boolean;
}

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
  aqi: {
    label: 'Утаа (AQI)',
    legendMin: '0 Сайн',
    legendMax: '150+ Муу',
    gradientClass: 'from-success via-warning to-dark-error',
    legendTitle: 'Агаарын чанар (PM2.5)',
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
  onSelectCity,
  onOpenDashboard,
  settings,
  isLive,
}: MapViewProps) {
  const [layer, setLayer] = useState<MapLayer>('temp');
  const [mapImgFailed, setMapImgFailed] = useState(false);

  const cfg = LAYER_CONFIG[layer];
  const selectedAqiTier = getAqiTier(selectedCity.aqi);

  return (
    <main className="flex flex-col gap-5">
      {/* Header + Layer Switcher */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-2xl font-semibold text-light-on-surface dark:text-dark-on-surface">
            Монгол орны дулаан ба салхины зураг
          </h1>
          <span className="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {isLive ? 'Шууд станцын радар' : 'Үндсэн цаг уурын зураг'} · {cities.length} станц
          </span>
        </div>

        <div
          className="flex items-center gap-1 bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-full p-1 self-start md:self-auto"
          role="group"
          aria-label="Газрын зургийн давхарга"
        >
          {(
            [
              { id: 'temp', label: 'Температур' },
              { id: 'wind', label: 'Салхи' },
              { id: 'aqi', label: 'Утаа (PM2.5)' },
              { id: 'snow', label: 'Цас' },
            ] as { id: MapLayer; label: string }[]
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setLayer(item.id)}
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
      </header>

      {/* Interactive Map Canvas */}
      <section
        aria-label="Монгол орны цаг агаарын интерактив зураг"
        className="relative overflow-hidden rounded-2xl bg-[#090E17] border border-light-outline-variant dark:border-dark-outline-variant min-h-[540px] lg:min-h-[640px] flex flex-col justify-between p-4 sm:p-6"
      >
        {!mapImgFailed ? (
          <img
            src="/src/assets/images/mongolia_topo_dark_map_1796527111919.jpg"
            alt="Монгол орны газарзүйн болон цаг агаарын радар зураг"
            referrerPolicy="no-referrer"
            onError={() => setMapImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center opacity-85 pointer-events-none"
          />
        ) : (
          <div
            className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_#1B2738_0%,_#090E17_75%)] pointer-events-none"
            aria-hidden="true"
          />
        )}

        {/* Dynamic Layer Tint Overlay */}
        <div
          className="absolute inset-0 pointer-events-none transition-opacity duration-300"
          style={{
            background:
              layer === 'temp'
                ? 'radial-gradient(circle at 55% 75%, rgba(255,185,95,0.20), transparent 45%), radial-gradient(circle at 42% 24%, rgba(56,189,248,0.22), transparent 50%)'
                : layer === 'aqi'
                ? 'radial-gradient(circle at 57% 43%, rgba(251,191,36,0.32), transparent 32%), radial-gradient(circle at 55% 28%, rgba(52,211,153,0.14), transparent 40%)'
                : layer === 'snow'
                ? 'radial-gradient(circle at 39% 25%, rgba(224,242,254,0.26), transparent 42%), radial-gradient(circle at 12% 31%, rgba(142,213,255,0.22), transparent 35%)'
                : 'radial-gradient(circle at 22% 40%, rgba(142,213,255,0.22), transparent 45%)',
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#090E17]/90 via-transparent to-[#090E17]/35 pointer-events-none" />

        {/* Interactive Positioned Station Pins (Desktop & Tablet Absolute Map Coordinates) */}
        <div className="relative z-10 flex-1 min-h-[360px]">
          {/* Desktop / Tablet Geographically Positioned Pins */}
          <div className="hidden sm:block relative w-full h-full min-h-[420px]">
            {cities.map((city) => {
              const isSelected = city.id === selectedCity.id;
              const tier = getAqiTier(city.aqi);

              let metricText = formatTemp(city.currentTempC, settings.tempUnit);
              let metricColor = 'text-dark-primary';

              if (layer === 'temp') {
                metricText = formatTemp(city.currentTempC, settings.tempUnit);
                metricColor = city.currentTempC >= -12 ? 'text-dark-secondary' : 'text-dark-primary';
              } else if (layer === 'wind') {
                metricText = `${formatWind(city.windKmh, settings.windUnit)} ${windDegToCompassMn(city.windDirDeg)}`;
                metricColor = 'text-dark-primary';
              } else if (layer === 'aqi') {
                metricText = `${city.aqi} AQI`;
                metricColor =
                  city.aqi <= 50 ? 'text-success' : city.aqi <= 100 ? 'text-warning' : 'text-dark-error';
              } else if (layer === 'snow') {
                metricText = `${city.snowDepthCm} см`;
                metricColor = 'text-sky-200';
              }

              return (
                <button
                  key={city.id}
                  type="button"
                  onClick={() => onSelectCity(city.id)}
                  style={{ left: `${city.mapX}%`, top: `${city.mapY}%` }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-[12px] px-3 py-2 flex items-center gap-2 border transition-transform duration-150 hover:scale-105 ${
                    isSelected
                      ? 'bg-dark-surface-container-high border-dark-primary shadow-lg shadow-sky-950/60 z-20'
                      : 'bg-dark-surface-container/90 border-dark-outline-variant hover:border-dark-primary/70 z-10'
                  }`}
                >
                  {layer === 'wind' ? (
                    <Navigation
                      className="w-4 h-4 text-dark-primary shrink-0"
                      style={{ transform: `rotate(${city.windDirDeg}deg)` }}
                      aria-hidden="true"
                    />
                  ) : layer === 'snow' ? (
                    <Snowflake className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
                  ) : layer === 'aqi' ? (
                    <Wind className={`w-4 h-4 shrink-0 ${tier.textClass}`} aria-hidden="true" />
                  ) : (
                    <WeatherIcon condition={city.condition} className="w-4 h-4 shrink-0" />
                  )}
                  <div className="text-left">
                    <span className="font-label text-xs font-semibold text-dark-on-surface block whitespace-nowrap">
                      {city.nameMn}
                    </span>
                    <span className={`font-mono text-xs font-medium tabular-nums whitespace-nowrap ${metricColor}`}>
                      {metricText}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Mobile Responsive Station Pin Grid */}
          <div className="grid grid-cols-2 gap-2.5 sm:hidden py-2">
            {cities.map((city) => {
              const isSelected = city.id === selectedCity.id;
              let metricText = formatTemp(city.currentTempC, settings.tempUnit);
              if (layer === 'wind') metricText = formatWind(city.windKmh, settings.windUnit);
              if (layer === 'aqi') metricText = `${city.aqi} AQI · ${city.pm25} µg`;
              if (layer === 'snow') metricText = `Цас: ${city.snowDepthCm} см`;

              return (
                <button
                  key={city.id}
                  type="button"
                  onClick={() => onSelectCity(city.id)}
                  className={`rounded-[10px] p-3 flex items-center gap-2.5 border text-left ${
                    isSelected
                      ? 'bg-dark-surface-container-high border-dark-primary'
                      : 'bg-dark-surface-container/90 border-dark-outline-variant'
                  }`}
                >
                  <WeatherIcon condition={city.condition} className="w-4 h-4 shrink-0" />
                  <div className="min-w-0">
                    <span className="font-label text-xs font-semibold text-dark-on-surface block truncate">
                      {city.nameMn}
                    </span>
                    <span className="font-mono text-xs text-dark-primary tabular-nums block">
                      {metricText}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Bottom Map Inspector + Legend */}
        <div className="relative z-20 flex flex-col lg:flex-row lg:items-center justify-between gap-4 rounded-xl bg-dark-surface-container-low/95 backdrop-blur-md border border-dark-outline-variant p-4">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-headline text-base font-semibold text-dark-on-surface">
                  {selectedCity.nameMn}
                </span>
                <span className="font-mono text-xs text-dark-on-surface-variant">
                  {selectedCity.regionMn}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 font-mono text-xs text-dark-on-surface-variant tabular-nums mt-0.5">
                <span className="text-dark-primary">{formatTemp(selectedCity.currentTempC, settings.tempUnit)}</span>
                <span aria-hidden="true">·</span>
                <span>
                  Салхи {formatWind(selectedCity.windKmh, settings.windUnit)}{' '}
                  {windDegToCompassMn(selectedCity.windDirDeg)}
                </span>
                <span aria-hidden="true">·</span>
                <span className={selectedAqiTier.textClass}>
                  {selectedCity.aqi} AQI ({selectedAqiTier.labelMn})
                </span>
                <span aria-hidden="true">·</span>
                <span>{formatPressure(selectedCity.pressureHpa, settings.pressureUnit)}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenDashboard(selectedCity.id)}
              className="self-start sm:self-center rounded-full bg-dark-primary text-dark-on-primary px-3.5 py-1.5 font-label text-xs font-semibold whitespace-nowrap hover:opacity-90 transition-opacity"
            >
              Самбар руу орох
            </button>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="font-label text-[11px] uppercase tracking-wider text-dark-on-surface-variant whitespace-nowrap">
              {cfg.legendTitle}
            </span>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] text-dark-primary tabular-nums whitespace-nowrap">
                {cfg.legendMin}
              </span>
              <div className={`w-28 sm:w-36 h-2 rounded-full bg-gradient-to-r ${cfg.gradientClass}`} />
              <span className="font-mono text-[11px] text-dark-secondary tabular-nums whitespace-nowrap">
                {cfg.legendMax}
              </span>
            </div>
          </div>
        </div>
      </section>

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
