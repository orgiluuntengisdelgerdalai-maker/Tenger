/// <reference types="google.maps" />
import {
  AdvancedMarker,
  APIProvider,
  APILoadingStatus,
  InfoWindow,
  Map as GoogleMap,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  useMap,
} from '@vis.gl/react-google-maps';
import { Navigation, Snowflake, Wind } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppSettings, CityWeatherData, MapLayer } from '../types/weather';
import {
  formatPressure,
  formatTemp,
  formatWind,
  getAqiTier,
  windDegToCompassMn,
} from '../utils/formatters';
import { WeatherIcon } from './WeatherIcon';

interface MongoliaWideMapProps {
  locations: CityWeatherData[];
  selectedCity: CityWeatherData;
  layer: MapLayer;
  settings: AppSettings;
  panTrigger: number;
  onSelectCity: (city: CityWeatherData) => void;
  onOpenDashboard: (city: CityWeatherData) => void;
}

function getMetricDisplay(
  city: CityWeatherData,
  layer: MapLayer,
  settings: AppSettings
): { text: string; bg: string; border: string; textColor: string; fillHex: string } {
  if (layer === 'aqi') {
    const aqi = city.aqi;
    if (aqi <= 50) {
      return {
        text: `${aqi} AQI`,
        bg: '#065F46',
        border: '#34D399',
        textColor: '#ECFDF5',
        fillHex: '#34D399',
      };
    }
    if (aqi <= 100) {
      return {
        text: `${aqi} AQI`,
        bg: '#78350F',
        border: '#FBBF24',
        textColor: '#FFFBEB',
        fillHex: '#FBBF24',
      };
    }
    if (aqi <= 150) {
      return {
        text: `${aqi} AQI`,
        bg: '#7C2D12',
        border: '#FB923C',
        textColor: '#FFF7ED',
        fillHex: '#FB923C',
      };
    }
    return {
      text: `${aqi} AQI`,
      bg: '#881337',
      border: '#FB7185',
      textColor: '#FFF1F2',
      fillHex: '#FB7185',
    };
  }

  if (layer === 'wind') {
    return {
      text: `${formatWind(city.windKmh, settings.windUnit)} ${windDegToCompassMn(city.windDirDeg)}`,
      bg: '#0F172A',
      border: '#38BDF8',
      textColor: '#E0F2FE',
      fillHex: '#38BDF8',
    };
  }

  if (layer === 'snow') {
    return {
      text: `${city.snowDepthCm} см`,
      bg: '#1E293B',
      border: '#BAE6FD',
      textColor: '#F0F9FF',
      fillHex: '#BAE6FD',
    };
  }

  const warm = city.currentTempC >= -12;
  return {
    text: formatTemp(city.currentTempC, settings.tempUnit),
    bg: warm ? '#7C2D12' : '#0C4A6E',
    border: warm ? '#FDBA74' : '#7DD3FC',
    textColor: '#F8FAFC',
    fillHex: warm ? '#FB923C' : '#38BDF8',
  };
}

function MongoliaCameraSync({
  lat,
  lon,
  panTrigger,
}: {
  lat: number;
  lon: number;
  panTrigger: number;
}) {
  const map = useMap();
  useEffect(() => {
    if (!map || panTrigger === 0) return;
    map.panTo({ lat, lng: lon });
    if ((map.getZoom() ?? 5) < 7) {
      map.setZoom(7);
    }
  }, [map, lat, lon, panTrigger]);
  return null;
}

function MongoliaSmokeCircles({
  locations,
  layer,
}: {
  locations: CityWeatherData[];
  layer: MapLayer;
}) {
  const map = useMap();
  const circlesRef = useRef<google.maps.Circle[]>([]);

  const key = locations
    .map((c) => `${c.id}:${c.aqi}:${c.currentTempC}:${c.lat.toFixed(2)},${c.lon.toFixed(2)}`)
    .join('|');

  useEffect(() => {
    for (const c of circlesRef.current) c.setMap(null);
    circlesRef.current = [];

    if (!map || layer !== 'aqi' || typeof google === 'undefined' || !google.maps?.Circle) {
      return;
    }

    const created: google.maps.Circle[] = [];
    for (const loc of locations) {
      const fillHex =
        loc.aqi <= 50
          ? '#34D399'
          : loc.aqi <= 100
          ? '#FBBF24'
          : loc.aqi <= 150
          ? '#FB923C'
          : '#FB7185';
      const radiusM = loc.isSoum ? 18000 : 42000;
      created.push(
        new google.maps.Circle({
          map,
          center: { lat: loc.lat, lng: loc.lon },
          radius: radiusM,
          clickable: false,
          strokeColor: fillHex,
          strokeOpacity: 0.4,
          strokeWeight: 1,
          fillColor: fillHex,
          fillOpacity: loc.aqi > 80 ? 0.28 : 0.16,
        })
      );
    }

    circlesRef.current = created;
    return () => {
      for (const c of circlesRef.current) c.setMap(null);
      circlesRef.current = [];
    };
  }, [map, layer, key, locations]);

  return null;
}

function LocationPinMarker({
  city,
  isSelected,
  layer,
  settings,
  onClick,
}: {
  city: CityWeatherData;
  isSelected: boolean;
  layer: MapLayer;
  settings: AppSettings;
  onClick: (city: CityWeatherData, marker: google.maps.marker.AdvancedMarkerElement) => void;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const palette = getMetricDisplay(city, layer, settings);

  return (
    <AdvancedMarker
      ref={markerRef}
      position={{ lat: city.lat, lng: city.lon }}
      zIndex={isSelected ? 900 : city.isAimagCenter ? 300 : 120}
      onClick={() => {
        if (marker) onClick(city, marker);
      }}
      title={`${city.nameMn}: ${palette.text}`}
    >
      <div
        className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 border shadow-md font-label text-[11px] font-semibold transition-transform ${
          isSelected ? 'scale-110 ring-2 ring-white' : 'hover:scale-105'
        }`}
        style={{
          backgroundColor: palette.bg,
          borderColor: palette.border,
          color: palette.textColor,
        }}
      >
        <span className="max-w-[96px] truncate">{city.nameMn}</span>
        <span className="font-mono font-bold tabular-nums opacity-95">{palette.text}</span>
      </div>
    </AdvancedMarker>
  );
}

function FallbackMongoliaRadarMap({
  locations,
  selectedCity,
  layer,
  settings,
  onSelectCity,
}: Pick<
  MongoliaWideMapProps,
  'locations' | 'selectedCity' | 'layer' | 'settings' | 'onSelectCity'
>) {
  const [mapImgFailed, setMapImgFailed] = useState(false);

  return (
    <div className="relative overflow-hidden rounded-xl bg-[#090E17] border border-light-outline-variant dark:border-dark-outline-variant min-h-[460px] lg:min-h-[520px] p-4">
      {!mapImgFailed ? (
        <img
          src="/src/assets/images/mongolia_topo_dark_map_1796527111919.jpg"
          alt="Монгол орны цаг агаар ба агаарын чанарын зураг"
          referrerPolicy="no-referrer"
          onError={() => setMapImgFailed(true)}
          className="absolute inset-0 w-full h-full object-cover object-center opacity-80 pointer-events-none"
        />
      ) : (
        <div
          className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_#1B2738_0%,_#090E17_75%)] pointer-events-none"
          aria-hidden="true"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-[#090E17]/85 via-transparent to-[#090E17]/30 pointer-events-none" />

      <div className="hidden sm:block relative w-full h-[460px] z-10">
        {locations.map((city) => {
          const isSelected = city.id === selectedCity.id;
          const tier = getAqiTier(city.aqi);
          const palette = getMetricDisplay(city, layer, settings);

          return (
            <button
              key={city.id}
              type="button"
              onClick={() => onSelectCity(city)}
              style={{ left: `${city.mapX}%`, top: `${city.mapY}%` }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-[10px] px-2.5 py-1.5 flex items-center gap-1.5 border transition-transform duration-150 hover:scale-105 ${
                isSelected
                  ? 'bg-dark-surface-container-high border-dark-primary shadow-lg z-20'
                  : 'bg-dark-surface-container/90 border-dark-outline-variant z-10'
              }`}
            >
              {layer === 'wind' ? (
                <Navigation
                  className="w-3.5 h-3.5 text-dark-primary shrink-0"
                  style={{ transform: `rotate(${city.windDirDeg}deg)` }}
                />
              ) : layer === 'snow' ? (
                <Snowflake className="w-3.5 h-3.5 text-sky-300 shrink-0" />
              ) : layer === 'aqi' ? (
                <Wind className={`w-3.5 h-3.5 shrink-0 ${tier.textClass}`} />
              ) : (
                <WeatherIcon condition={city.condition} className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="font-label text-[11px] font-semibold text-dark-on-surface whitespace-nowrap">
                {city.nameMn}
              </span>
              <span className="font-mono text-[11px] text-dark-primary tabular-nums whitespace-nowrap">
                {palette.text}
              </span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:hidden relative z-10">
        {locations.slice(0, 22).map((city) => {
          const isSelected = city.id === selectedCity.id;
          const palette = getMetricDisplay(city, layer, settings);
          return (
            <button
              key={city.id}
              type="button"
              onClick={() => onSelectCity(city)}
              className={`rounded-[10px] p-2.5 flex items-center justify-between gap-2 border text-left ${
                isSelected
                  ? 'bg-dark-surface-container-high border-dark-primary'
                  : 'bg-dark-surface-container/90 border-dark-outline-variant'
              }`}
            >
              <span className="font-label text-xs font-semibold text-dark-on-surface truncate">
                {city.nameMn}
              </span>
              <span className="font-mono text-xs text-dark-primary tabular-nums shrink-0">
                {palette.text}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function MongoliaGoogleMapInner({
  locations,
  selectedCity,
  layer,
  settings,
  panTrigger,
  onSelectCity,
  onOpenDashboard,
}: MongoliaWideMapProps) {
  const status = useApiLoadingStatus();
  const [activeInfo, setActiveInfo] = useState<{
    city: CityWeatherData;
    marker: google.maps.marker.AdvancedMarkerElement;
  } | null>(null);

  const handleMarkerClick = useCallback(
    (city: CityWeatherData, marker: google.maps.marker.AdvancedMarkerElement) => {
      setActiveInfo({ city, marker });
      onSelectCity(city);
    },
    [onSelectCity]
  );

  if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) {
    return (
      <FallbackMongoliaRadarMap
        locations={locations}
        selectedCity={selectedCity}
        layer={layer}
        settings={settings}
        onSelectCity={onSelectCity}
      />
    );
  }

  return (
    <div className="w-full h-[460px] sm:h-[520px] rounded-xl overflow-hidden border border-light-outline-variant dark:border-dark-outline-variant relative">
      <GoogleMap
        mapId="DEMO_MAP_ID"
        defaultCenter={{ lat: 46.85, lng: 103.85 }}
        defaultZoom={5}
        gestureHandling="greedy"
        disableDefaultUI={false}
        mapTypeControl={false}
        streetViewControl={false}
        fullscreenControl={true}
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        style={{ width: '100%', height: '100%' }}
      >
        <MongoliaCameraSync lat={selectedCity.lat} lon={selectedCity.lon} panTrigger={panTrigger} />
        <MongoliaSmokeCircles locations={locations} layer={layer} />

        {locations.map((city) => (
          <LocationPinMarker
            key={city.id}
            city={city}
            isSelected={city.id === selectedCity.id}
            layer={layer}
            settings={settings}
            onClick={handleMarkerClick}
          />
        ))}

        {activeInfo && (
          <InfoWindow anchor={activeInfo.marker} onCloseClick={() => setActiveInfo(null)}>
            <div className="text-slate-900 p-1 min-w-[180px]">
              <div className="font-semibold text-sm">{activeInfo.city.nameMn}</div>
              <div className="text-[11px] text-slate-500">{activeInfo.city.regionMn}</div>
              <div className="text-xs text-slate-800 mt-1.5 flex items-center gap-2 font-mono">
                <span>{formatTemp(activeInfo.city.currentTempC, settings.tempUnit)}</span>
                <span>·</span>
                <span>
                  {activeInfo.city.aqi} AQI ({getAqiTier(activeInfo.city.aqi).shortMn})
                </span>
              </div>
              <div className="text-[11px] text-slate-600 mt-0.5 font-mono">
                PM2.5: {activeInfo.city.pm25} µg/m³ ·{' '}
                {formatPressure(activeInfo.city.pressureHpa, settings.pressureUnit)}
              </div>
              <button
                type="button"
                onClick={() => onOpenDashboard(activeInfo.city)}
                className="mt-2 inline-block text-xs font-semibold text-sky-700 hover:underline"
              >
                Дэлгэрэнгүй самбар нээх →
              </button>
            </div>
          </InfoWindow>
        )}
      </GoogleMap>
    </div>
  );
}

export function MongoliaWideMap(props: MongoliaWideMapProps) {
  const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  if (!mapsApiKey || !mapsApiKey.trim()) {
    return (
      <FallbackMongoliaRadarMap
        locations={props.locations}
        selectedCity={props.selectedCity}
        layer={props.layer}
        settings={props.settings}
        onSelectCity={props.onSelectCity}
      />
    );
  }

  return (
    <APIProvider apiKey={mapsApiKey.trim()} libraries={['marker']} language="mn" region="MN">
      <MongoliaGoogleMapInner {...props} />
    </APIProvider>
  );
}
