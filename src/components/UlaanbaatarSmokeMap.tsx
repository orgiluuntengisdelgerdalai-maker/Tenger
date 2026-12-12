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
import { Layers, Navigation } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { WaqiStation } from '../types/weather';
import { getAqiTier } from '../utils/formatters';
import { formatDistanceMn, haversineKm, UB_PRESET_LOCATIONS } from '../utils/geoSmoke';

interface UlaanbaatarSmokeMapProps {
  userLat: number;
  userLng: number;
  locationLabel: string;
  localAqi: number;
  stations: WaqiStation[];
  selectedStationUid: number | null;
  panTrigger: number;
  heightClassName?: string;
  onSelectCoordinate: (lat: number, lng: number) => void;
  onSelectStation: (station: WaqiStation) => void;
}

function getAqiMarkerPalette(aqi: number): {
  bg: string;
  border: string;
  text: string;
  fillHex: string;
} {
  if (aqi <= 50) {
    return { bg: '#065F46', border: '#34D399', text: '#ECFDF5', fillHex: '#34D399' };
  }
  if (aqi <= 100) {
    return { bg: '#78350F', border: '#FBBF24', text: '#FFFBEB', fillHex: '#FBBF24' };
  }
  if (aqi <= 150) {
    return { bg: '#7C2D12', border: '#FB923C', text: '#FFF7ED', fillHex: '#FB923C' };
  }
  return { bg: '#881337', border: '#FB7185', text: '#FFF1F2', fillHex: '#FB7185' };
}

function MapCameraSync({
  lat,
  lng,
  panTrigger,
}: {
  lat: number;
  lng: number;
  panTrigger: number;
}) {
  const map = useMap();

  useEffect(() => {
    if (!map || panTrigger === 0) return;
    map.panTo({ lat, lng });
  }, [map, lat, lng, panTrigger]);

  return null;
}

function SmokePlumeCirclesOverlay({
  stations,
  userLat,
  userLng,
  localAqi,
  visible,
}: {
  stations: WaqiStation[];
  userLat: number;
  userLng: number;
  localAqi: number;
  visible: boolean;
}) {
  const map = useMap();
  const circlesRef = useRef<google.maps.Circle[]>([]);

  const stationKey = stations
    .map((s) => `${s.uid}:${s.aqi}:${s.lat.toFixed(4)},${s.lon.toFixed(4)}`)
    .join('|');

  useEffect(() => {
    for (const c of circlesRef.current) {
      c.setMap(null);
    }
    circlesRef.current = [];

    if (!map || !visible || typeof google === 'undefined' || !google.maps?.Circle) {
      return;
    }

    const created: google.maps.Circle[] = [];

    for (const st of stations) {
      const palette = getAqiMarkerPalette(st.aqi);

      // Outer dispersion plume
      created.push(
        new google.maps.Circle({
          map,
          center: { lat: st.lat, lng: st.lon },
          radius: 2600,
          clickable: false,
          strokeWeight: 0,
          fillColor: palette.fillHex,
          fillOpacity: 0.14,
        })
      );

      // Inner core plume
      created.push(
        new google.maps.Circle({
          map,
          center: { lat: st.lat, lng: st.lon },
          radius: 1200,
          clickable: false,
          strokeColor: palette.border,
          strokeOpacity: 0.45,
          strokeWeight: 1,
          fillColor: palette.fillHex,
          fillOpacity: 0.28,
        })
      );
    }

    // Subtle radius halo around user's selected/GPS spot
    const userPalette = getAqiMarkerPalette(localAqi);
    created.push(
      new google.maps.Circle({
        map,
        center: { lat: userLat, lng: userLng },
        radius: 900,
        clickable: false,
        strokeColor: '#38BDF8',
        strokeOpacity: 0.65,
        strokeWeight: 1.5,
        fillColor: userPalette.fillHex,
        fillOpacity: 0.16,
      })
    );

    circlesRef.current = created;

    return () => {
      for (const c of circlesRef.current) {
        c.setMap(null);
      }
      circlesRef.current = [];
    };
  }, [map, visible, stationKey, stations, userLat, userLng, localAqi]);

  return null;
}

function StationMarker({
  station,
  isSelected,
  distanceKm,
  onClick,
}: {
  station: WaqiStation;
  isSelected: boolean;
  distanceKm: number;
  onClick: (station: WaqiStation, marker: google.maps.marker.AdvancedMarkerElement) => void;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const palette = getAqiMarkerPalette(station.aqi);

  return (
    <AdvancedMarker
      ref={markerRef}
      position={{ lat: station.lat, lng: station.lon }}
      zIndex={isSelected ? 900 : 100 + station.aqi}
      onClick={() => {
        if (marker) {
          onClick(station, marker);
        }
      }}
      title={`${station.name}: ${station.aqi} AQI`}
    >
      <div
        className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 shadow-lg border-2 font-mono text-xs font-bold tabular-nums transition-transform ${
          isSelected ? 'scale-110 ring-2 ring-white' : 'hover:scale-105'
        }`}
        style={{
          backgroundColor: palette.bg,
          borderColor: palette.border,
          color: palette.text,
        }}
      >
        <span>{station.aqi}</span>
        <span className="font-label text-[10px] font-medium opacity-90 max-w-[84px] truncate hidden sm:inline">
          {formatDistanceMn(distanceKm)}
        </span>
      </div>
    </AdvancedMarker>
  );
}

/**
 * Fallback interactive Ulaanbaatar map when Google Maps JS API is unavailable or blocked
 */
function FallbackUbInteractiveMap({
  userLat,
  userLng,
  localAqi,
  stations,
  heightClassName,
  onSelectCoordinate,
  onSelectStation,
}: Pick<
  UlaanbaatarSmokeMapProps,
  | 'userLat'
  | 'userLng'
  | 'localAqi'
  | 'stations'
  | 'heightClassName'
  | 'onSelectCoordinate'
  | 'onSelectStation'
>) {
  // UB bounds roughly lat: 47.84..47.99, lng: 106.76..107.06
  const minLat = 47.84;
  const maxLat = 47.99;
  const minLng = 106.76;
  const maxLng = 107.06;

  const toPct = (lat: number, lng: number) => ({
    x: Math.min(94, Math.max(6, ((lng - minLng) / (maxLng - minLng)) * 100)),
    y: Math.min(92, Math.max(8, (1 - (lat - minLat) / (maxLat - minLat)) * 100)),
  });

  const userPos = toPct(userLat, userLng);

  return (
    <div
      className={`w-full ${heightClassName ?? 'h-[360px] sm:h-[420px]'} rounded-xl overflow-hidden border border-light-outline-variant dark:border-dark-outline-variant bg-[#0B1220] relative select-none`}
      onClick={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const px = (e.clientX - rect.left) / rect.width;
        const py = (e.clientY - rect.top) / rect.height;
        const clickedLng = minLng + px * (maxLng - minLng);
        const clickedLat = maxLat - py * (maxLat - minLat);
        onSelectCoordinate(clickedLat, clickedLng);
      }}
    >
      {/* Subtle valley grid & Tuul river silhouette */}
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-0 w-full h-full pointer-events-none opacity-45"
      >
        <path
          d="M 4 72 Q 30 68, 52 70 T 96 63"
          fill="none"
          stroke="#38BDF8"
          strokeWidth="0.9"
          strokeOpacity="0.45"
        />
        <line x1="0" y1="50" x2="100" y2="50" stroke="#334155" strokeDasharray="2 2" strokeWidth="0.3" />
        <line x1="50" y1="0" x2="50" y2="100" stroke="#334155" strokeDasharray="2 2" strokeWidth="0.3" />
      </svg>

      {/* Station Plume Halos & Pins */}
      {stations.map((st) => {
        const pos = toPct(st.lat, st.lon);
        const palette = getAqiMarkerPalette(st.aqi);
        return (
          <div key={st.uid} style={{ left: `${pos.x}%`, top: `${pos.y}%` }} className="absolute -translate-x-1/2 -translate-y-1/2">
            <div
              className="w-24 h-24 rounded-full pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 opacity-25 blur-md"
              style={{ backgroundColor: palette.fillHex }}
            />
            <button
              type="button"
              onClick={(ev) => {
                ev.stopPropagation();
                onSelectStation(st);
                onSelectCoordinate(st.lat, st.lon);
              }}
              className="relative rounded-full px-2.5 py-1 border-2 font-mono text-xs font-bold shadow-lg"
              style={{
                backgroundColor: palette.bg,
                borderColor: palette.border,
                color: palette.text,
              }}
            >
              {st.aqi}
            </button>
          </div>
        );
      })}

      {/* Quick UB District Labels */}
      {UB_PRESET_LOCATIONS.map((p) => {
        const pos = toPct(p.lat, p.lng);
        return (
          <span
            key={p.id}
            style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
            className="absolute -translate-x-1/2 translate-y-4 font-label text-[10px] text-slate-300/80 pointer-events-none whitespace-nowrap"
          >
            {p.nameMn}
          </span>
        );
      })}

      {/* User Pin */}
      <div
        style={{ left: `${userPos.x}%`, top: `${userPos.y}%` }}
        className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none z-20"
      >
        <div className="flex items-center gap-1 rounded-full bg-sky-500 text-slate-950 border-2 border-white px-2.5 py-1 shadow-xl font-label text-xs font-bold">
          <Navigation className="w-3 h-3 fill-current" />
          <span>{localAqi} AQI</span>
        </div>
      </div>
    </div>
  );
}

function MapContent({
  userLat,
  userLng,
  locationLabel,
  localAqi,
  stations,
  selectedStationUid,
  panTrigger,
  heightClassName,
  onSelectCoordinate,
  onSelectStation,
}: UlaanbaatarSmokeMapProps) {
  const status = useApiLoadingStatus();
  const [userMarkerRef, userMarker] = useAdvancedMarkerRef();
  const [showSmokeZones, setShowSmokeZones] = useState(true);
  const [infoMode, setInfoMode] = useState<'user' | 'station' | null>(null);
  const [activeStation, setActiveStation] = useState<{
    station: WaqiStation;
    marker: google.maps.marker.AdvancedMarkerElement;
  } | null>(null);

  const handleStationClick = useCallback(
    (station: WaqiStation, marker: google.maps.marker.AdvancedMarkerElement) => {
      setActiveStation({ station, marker });
      setInfoMode('station');
      onSelectStation(station);
    },
    [onSelectStation]
  );

  if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) {
    return (
      <FallbackUbInteractiveMap
        userLat={userLat}
        userLng={userLng}
        localAqi={localAqi}
        stations={stations}
        heightClassName={heightClassName}
        onSelectCoordinate={onSelectCoordinate}
        onSelectStation={onSelectStation}
      />
    );
  }

  return (
    <div className="flex flex-col gap-2.5">
      <div
        className={`w-full ${
          heightClassName ?? 'h-[360px] sm:h-[420px]'
        } rounded-xl overflow-hidden border border-light-outline-variant dark:border-dark-outline-variant relative`}
      >
        {/* Smoke Plume Overlay Toggle */}
        <button
          type="button"
          onClick={() => setShowSmokeZones((v) => !v)}
          aria-pressed={showSmokeZones}
          className={`absolute top-3 left-3 z-10 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-label text-xs font-semibold shadow-md border backdrop-blur-md transition-colors ${
            showSmokeZones
              ? 'bg-slate-900/90 text-sky-300 border-sky-400/60'
              : 'bg-slate-900/80 text-slate-300 border-slate-600'
          }`}
        >
          <Layers className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Утааны бүс: {showSmokeZones ? 'Асаалттай' : 'Унтраалттай'}</span>
        </button>

        <GoogleMap
          mapId="DEMO_MAP_ID"
          defaultCenter={{ lat: userLat, lng: userLng }}
          defaultZoom={12}
          gestureHandling="greedy"
          disableDefaultUI={false}
          mapTypeControl={false}
          streetViewControl={false}
          fullscreenControl={true}
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          style={{ width: '100%', height: '100%' }}
          onClick={(ev) => {
            const ll = ev.detail.latLng;
            if (ll) {
              setInfoMode(null);
              onSelectCoordinate(ll.lat, ll.lng);
            }
          }}
        >
          <MapCameraSync lat={userLat} lng={userLng} panTrigger={panTrigger} />

          <SmokePlumeCirclesOverlay
            stations={stations}
            userLat={userLat}
            userLng={userLng}
            localAqi={localAqi}
            visible={showSmokeZones}
          />

          {/* User Selected / GPS Pin */}
          <AdvancedMarker
            ref={userMarkerRef}
            position={{ lat: userLat, lng: userLng }}
            zIndex={1000}
            onClick={() => setInfoMode('user')}
            title={locationLabel}
          >
            <div className="relative flex flex-col items-center">
              <span className="absolute -inset-2 rounded-full bg-sky-400/35 animate-ping pointer-events-none" />
              <div className="relative flex items-center gap-1.5 rounded-full bg-sky-500 text-slate-950 border-2 border-white px-3 py-1 shadow-xl font-label text-xs font-bold">
                <Navigation className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                <span className="tabular-nums">{localAqi} AQI</span>
              </div>
            </div>
          </AdvancedMarker>

          {/* WAQI Station Markers */}
          {stations.map((station) => (
            <StationMarker
              key={station.uid}
              station={station}
              isSelected={station.uid === selectedStationUid}
              distanceKm={haversineKm(userLat, userLng, station.lat, station.lon)}
              onClick={handleStationClick}
            />
          ))}

          {/* InfoWindow for User Pin */}
          {infoMode === 'user' && userMarker && (
            <InfoWindow anchor={userMarker} onCloseClick={() => setInfoMode(null)}>
              <div className="text-slate-900 p-1 min-w-[160px]">
                <div className="font-semibold text-sm">{locationLabel}</div>
                <div className="text-xs text-slate-600 mt-0.5">
                  Тооцоолсон утаа: <strong>{localAqi} AQI</strong> ({getAqiTier(localAqi).labelMn})
                </div>
                <div className="text-[11px] text-slate-500 font-mono mt-1">
                  {userLat.toFixed(4)}°N, {userLng.toFixed(4)}°E
                </div>
              </div>
            </InfoWindow>
          )}

          {/* InfoWindow for Selected WAQI Station */}
          {infoMode === 'station' && activeStation && (
            <InfoWindow anchor={activeStation.marker} onCloseClick={() => setInfoMode(null)}>
              <div className="text-slate-900 p-1 min-w-[175px]">
                <div className="font-semibold text-sm">{activeStation.station.name}</div>
                <div className="text-xs text-slate-700 mt-1">
                  Шууд хэмжилт: <strong>{activeStation.station.aqi} AQI</strong> · {activeStation.station.level}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Таны цэгээс зай:{' '}
                  <strong>
                    {formatDistanceMn(
                      haversineKm(
                        userLat,
                        userLng,
                        activeStation.station.lat,
                        activeStation.station.lon
                      )
                    )}
                  </strong>
                </div>
              </div>
            </InfoWindow>
          )}
        </GoogleMap>
      </div>

      {/* Compact Smoke Severity Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
            0–50 Сайн
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
            51–100 Дунд
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-orange-400" />
            101–150 Эмзэг
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
            151+ Муу/Аюултай
          </span>
        </div>
        <span className="font-body">Газрын зураг дээр дарж цэг шалгана уу</span>
      </div>
    </div>
  );
}

export function UlaanbaatarSmokeMap(props: UlaanbaatarSmokeMapProps) {
  const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  if (!mapsApiKey || !mapsApiKey.trim()) {
    return (
      <FallbackUbInteractiveMap
        userLat={props.userLat}
        userLng={props.userLng}
        localAqi={props.localAqi}
        stations={props.stations}
        heightClassName={props.heightClassName}
        onSelectCoordinate={props.onSelectCoordinate}
        onSelectStation={props.onSelectStation}
      />
    );
  }

  return (
    <APIProvider
      apiKey={mapsApiKey.trim()}
      libraries={['marker']}
      language="mn"
      region="MN"
    >
      <MapContent {...props} />
    </APIProvider>
  );
}
