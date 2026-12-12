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
import { MapPin, Navigation } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { WaqiStation } from '../types/weather';
import { getAqiTier } from '../utils/formatters';
import { formatDistanceMn, haversineKm } from '../utils/geoSmoke';

interface UlaanbaatarSmokeMapProps {
  userLat: number;
  userLng: number;
  locationLabel: string;
  localAqi: number;
  stations: WaqiStation[];
  selectedStationUid: number | null;
  panTrigger: number;
  onSelectCoordinate: (lat: number, lng: number) => void;
  onSelectStation: (station: WaqiStation) => void;
}

function getAqiMarkerPalette(aqi: number): { bg: string; border: string; text: string } {
  if (aqi <= 50) {
    return { bg: '#065F46', border: '#34D399', text: '#ECFDF5' };
  }
  if (aqi <= 100) {
    return { bg: '#78350F', border: '#FBBF24', text: '#FFFBEB' };
  }
  if (aqi <= 150) {
    return { bg: '#7C2D12', border: '#FB923C', text: '#FFF7ED' };
  }
  return { bg: '#881337', border: '#FB7185', text: '#FFF1F2' };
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

function MapContent({
  userLat,
  userLng,
  locationLabel,
  localAqi,
  stations,
  selectedStationUid,
  panTrigger,
  onSelectCoordinate,
  onSelectStation,
}: UlaanbaatarSmokeMapProps) {
  const status = useApiLoadingStatus();
  const [userMarkerRef, userMarker] = useAdvancedMarkerRef();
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
      <div className="w-full h-[360px] rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col items-center justify-center p-6 text-center gap-2">
        <MapPin className="w-6 h-6 text-amber-500" aria-hidden="true" />
        <p className="font-body text-sm text-light-on-surface dark:text-dark-on-surface">
          Google Maps газрын зургийг ачаалахад алдаа гарлаа. Станцуудын тооцоо хэвийн ажиллаж байна.
        </p>
      </div>
    );
  }

  return (
    <div className="w-full h-[360px] sm:h-[420px] rounded-xl overflow-hidden border border-light-outline-variant dark:border-dark-outline-variant relative">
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
  );
}

export function UlaanbaatarSmokeMap(props: UlaanbaatarSmokeMapProps) {
  const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  if (!mapsApiKey || !mapsApiKey.trim()) {
    return (
      <div className="w-full h-[260px] rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col items-center justify-center p-6 text-center gap-2">
        <MapPin className="w-6 h-6 text-light-primary dark:text-dark-primary" aria-hidden="true" />
        <p className="font-body text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Google Maps түлхүүр тохируулагдаагүй тул газрын зураг хаагдсан байна. Дээрх байршлын тооцоолол хэвийн ажиллаж байна.
        </p>
      </div>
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
