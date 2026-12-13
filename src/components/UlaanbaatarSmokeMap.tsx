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
import L from 'leaflet';
import { Layers, Navigation, Satellite } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { WaqiStation } from '../types/weather';
import { getAqiTier } from '../utils/formatters';
import { formatDistanceMn, haversineKm } from '../utils/geoSmoke';

type BaseMapStyle = 'hybrid' | 'satellite' | 'roadmap';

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

const ESRI_SATELLITE_URL =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const ESRI_LABELS_URL =
  'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}';
const OSM_ROADMAP_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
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

function MapTypeSelector({
  baseStyle,
  onChange,
}: {
  baseStyle: BaseMapStyle;
  onChange: (style: BaseMapStyle) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Газрын зургийн төрөл"
      className="inline-flex items-center gap-0.5 rounded-full bg-slate-900/90 border border-slate-600/80 p-0.5 backdrop-blur-md shadow-md"
    >
      {(
        [
          { id: 'hybrid', label: 'Хиймэл дагуул' },
          { id: 'satellite', label: 'Цэвэр сансар' },
          { id: 'roadmap', label: 'Замын зураг' },
        ] as { id: BaseMapStyle; label: string }[]
      ).map((opt) => (
        <button
          key={opt.id}
          type="button"
          onClick={() => onChange(opt.id)}
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-label text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
            baseStyle === opt.id
              ? 'bg-sky-400 text-slate-950'
              : 'text-slate-200 hover:text-white'
          }`}
        >
          {opt.id === 'hybrid' && <Satellite className="w-3 h-3" aria-hidden="true" />}
          <span>{opt.label}</span>
        </button>
      ))}
    </div>
  );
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

      created.push(
        new google.maps.Circle({
          map,
          center: { lat: st.lat, lng: st.lon },
          radius: 2600,
          clickable: false,
          strokeWeight: 0,
          fillColor: palette.fillHex,
          fillOpacity: 0.16,
        })
      );

      created.push(
        new google.maps.Circle({
          map,
          center: { lat: st.lat, lng: st.lon },
          radius: 1200,
          clickable: false,
          strokeColor: palette.border,
          strokeOpacity: 0.5,
          strokeWeight: 1,
          fillColor: palette.fillHex,
          fillOpacity: 0.3,
        })
      );
    }

    const userPalette = getAqiMarkerPalette(localAqi);
    created.push(
      new google.maps.Circle({
        map,
        center: { lat: userLat, lng: userLng },
        radius: 900,
        clickable: false,
        strokeColor: '#38BDF8',
        strokeOpacity: 0.75,
        strokeWeight: 1.5,
        fillColor: userPalette.fillHex,
        fillOpacity: 0.18,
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
 * Real interactive Leaflet Satellite Imagery map (Esri World Imagery + Labels)
 * Used seamlessly whenever Google Maps JS API key is not configured or unavailable.
 */
function SatelliteUbInteractiveMap({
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
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileGroupRef = useRef<L.LayerGroup | null>(null);
  const overlayGroupRef = useRef<L.LayerGroup | null>(null);
  const onSelectCoordRef = useRef(onSelectCoordinate);
  const onSelectStationRef = useRef(onSelectStation);

  const [baseStyle, setBaseStyle] = useState<BaseMapStyle>('hybrid');
  const [showSmokeZones, setShowSmokeZones] = useState(true);

  useEffect(() => {
    onSelectCoordRef.current = onSelectCoordinate;
    onSelectStationRef.current = onSelectStation;
  });

  // Initialize Leaflet map once
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [userLat, userLng],
      zoom: 12,
      minZoom: 9,
      maxZoom: 18,
      zoomControl: false,
      attributionControl: true,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    const tileGroup = L.layerGroup().addTo(map);
    const overlayGroup = L.layerGroup().addTo(map);

    map.on('click', (ev: L.LeafletMouseEvent) => {
      onSelectCoordRef.current(ev.latlng.lat, ev.latlng.lng);
    });

    mapRef.current = map;
    tileGroupRef.current = tileGroup;
    overlayGroupRef.current = overlayGroup;

    return () => {
      map.remove();
      mapRef.current = null;
      tileGroupRef.current = null;
      overlayGroupRef.current = null;
    };
  }, []);

  // Update satellite / roadmap tile layers
  useEffect(() => {
    const tileGroup = tileGroupRef.current;
    if (!tileGroup) return;

    tileGroup.clearLayers();

    if (baseStyle === 'roadmap') {
      L.tileLayer(OSM_ROADMAP_URL, {
        maxZoom: 18,
        attribution: '&copy; OpenStreetMap',
      }).addTo(tileGroup);
    } else {
      L.tileLayer(ESRI_SATELLITE_URL, {
        maxZoom: 18,
        attribution: 'Imagery &copy; Esri, Maxar, Earthstar Geographics',
      }).addTo(tileGroup);

      if (baseStyle === 'hybrid') {
        L.tileLayer(ESRI_LABELS_URL, {
          maxZoom: 18,
          pane: 'overlayPane',
        }).addTo(tileGroup);
      }
    }
  }, [baseStyle]);

  // Pan smoothly when preset/station changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || panTrigger === 0) return;
    map.panTo([userLat, userLng], { animate: true });
  }, [userLat, userLng, panTrigger]);

  const stationKey = stations
    .map((s) => `${s.uid}:${s.aqi}:${s.lat.toFixed(4)},${s.lon.toFixed(4)}`)
    .join('|');

  // Render smoke plume circles, WAQI station markers, and user pin
  useEffect(() => {
    const overlay = overlayGroupRef.current;
    if (!overlay) return;

    overlay.clearLayers();

    if (showSmokeZones) {
      for (const st of stations) {
        const palette = getAqiMarkerPalette(st.aqi);

        L.circle([st.lat, st.lon], {
          radius: 2600,
          interactive: false,
          stroke: false,
          fillColor: palette.fillHex,
          fillOpacity: 0.18,
        }).addTo(overlay);

        L.circle([st.lat, st.lon], {
          radius: 1200,
          interactive: false,
          color: palette.border,
          opacity: 0.55,
          weight: 1,
          fillColor: palette.fillHex,
          fillOpacity: 0.3,
        }).addTo(overlay);
      }

      const userPalette = getAqiMarkerPalette(localAqi);
      L.circle([userLat, userLng], {
        radius: 900,
        interactive: false,
        color: '#38BDF8',
        opacity: 0.85,
        weight: 1.5,
        fillColor: userPalette.fillHex,
        fillOpacity: 0.2,
      }).addTo(overlay);
    }

    // Station markers
    for (const st of stations) {
      const palette = getAqiMarkerPalette(st.aqi);
      const isSelected = st.uid === selectedStationUid;
      const distText = formatDistanceMn(haversineKm(userLat, userLng, st.lat, st.lon));

      const icon = L.divIcon({
        className: 'tenger-leaflet-marker',
        iconSize: [0, 0],
        iconAnchor: [0, 0],
        html: `<div style="transform:translate(-50%,-50%);display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:9999px;background:${palette.bg};border:2px solid ${palette.border};color:${palette.text};font-family:'Red Hat Mono',monospace;font-size:12px;font-weight:700;white-space:nowrap;box-shadow:0 4px 12px rgba(0,0,0,0.45);${
          isSelected ? 'outline:2px solid #ffffff;' : ''
        }"><span>${st.aqi}</span><span style="font-size:10px;opacity:0.9;">${escapeHtml(
          distText
        )}</span></div>`,
      });

      const marker = L.marker([st.lat, st.lon], {
        icon,
        zIndexOffset: isSelected ? 800 : 100 + st.aqi,
      }).addTo(overlay);

      const popupEl = document.createElement('div');
      popupEl.style.color = '#0f172a';
      popupEl.style.minWidth = '165px';

      const titleEl = document.createElement('div');
      titleEl.style.fontWeight = '600';
      titleEl.style.fontSize = '13px';
      titleEl.textContent = st.name;

      const metricEl = document.createElement('div');
      metricEl.style.fontSize = '12px';
      metricEl.style.marginTop = '4px';
      metricEl.textContent = `Шууд хэмжилт: ${st.aqi} AQI · ${st.level}`;

      const distEl = document.createElement('div');
      distEl.style.fontSize = '11px';
      distEl.style.color = '#475569';
      distEl.style.marginTop = '2px';
      distEl.textContent = `Таны цэгээс зай: ${distText}`;

      popupEl.append(titleEl, metricEl, distEl);
      marker.bindPopup(popupEl);
      marker.on('click', () => {
        onSelectStationRef.current(st);
      });
    }

    // Selected user coordinate marker
    const userIcon = L.divIcon({
      className: 'tenger-leaflet-user-marker',
      iconSize: [0, 0],
      iconAnchor: [0, 0],
      html: `<div style="transform:translate(-50%,-50%);display:inline-flex;align-items:center;gap:5px;padding:4px 11px;border-radius:9999px;background:#0ea5e9;border:2px solid #ffffff;color:#020617;font-family:'Instrument Sans',sans-serif;font-size:12px;font-weight:700;white-space:nowrap;box-shadow:0 6px 16px rgba(0,0,0,0.5);"><span>${localAqi} AQI</span></div>`,
    });

    const userMarker = L.marker([userLat, userLng], {
      icon: userIcon,
      zIndexOffset: 1000,
    }).addTo(overlay);

    const userPopupEl = document.createElement('div');
    userPopupEl.style.color = '#0f172a';
    userPopupEl.style.minWidth = '160px';

    const uTitle = document.createElement('div');
    uTitle.style.fontWeight = '600';
    uTitle.style.fontSize = '13px';
    uTitle.textContent = locationLabel;

    const uMetric = document.createElement('div');
    uMetric.style.fontSize = '12px';
    uMetric.style.marginTop = '3px';
    uMetric.textContent = `Тооцоолсон утаа: ${localAqi} AQI (${getAqiTier(localAqi).labelMn})`;

    const uCoord = document.createElement('div');
    uCoord.style.fontSize = '11px';
    uCoord.style.color = '#64748b';
    uCoord.style.marginTop = '2px';
    uCoord.textContent = `${userLat.toFixed(4)}°N, ${userLng.toFixed(4)}°E`;

    userPopupEl.append(uTitle, uMetric, uCoord);
    userMarker.bindPopup(userPopupEl);
  }, [
    showSmokeZones,
    stationKey,
    stations,
    selectedStationUid,
    userLat,
    userLng,
    localAqi,
    locationLabel,
  ]);

  return (
    <div className="flex flex-col gap-2.5">
      <div
        className={`w-full ${
          heightClassName ?? 'h-[360px] sm:h-[420px]'
        } rounded-xl overflow-hidden border border-light-outline-variant dark:border-dark-outline-variant bg-[#0B1220] relative`}
      >
        <div ref={containerRef} className="w-full h-full z-0" />

        {/* Overlay Controls: Smoke Plume Toggle + Satellite Style Switcher */}
        <div className="absolute top-3 left-3 right-3 z-[450] flex flex-wrap items-center justify-between gap-2 pointer-events-none">
          <button
            type="button"
            onClick={() => setShowSmokeZones((v) => !v)}
            aria-pressed={showSmokeZones}
            className={`pointer-events-auto inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-label text-xs font-semibold shadow-md border backdrop-blur-md transition-colors ${
              showSmokeZones
                ? 'bg-slate-900/90 text-sky-300 border-sky-400/60'
                : 'bg-slate-900/80 text-slate-300 border-slate-600'
            }`}
          >
            <Layers className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Утааны бүс: {showSmokeZones ? 'Асаалттай' : 'Унтраалттай'}</span>
          </button>

          <div className="pointer-events-auto">
            <MapTypeSelector baseStyle={baseStyle} onChange={setBaseStyle} />
          </div>
        </div>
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
        <span className="font-body">Хиймэл дагуулын зураг дээр дарж цэг шалгана уу</span>
      </div>
    </div>
  );
}

function MapContent(props: UlaanbaatarSmokeMapProps) {
  const {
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
  } = props;

  const status = useApiLoadingStatus();
  const [userMarkerRef, userMarker] = useAdvancedMarkerRef();
  const [showSmokeZones, setShowSmokeZones] = useState(true);
  const [baseStyle, setBaseStyle] = useState<BaseMapStyle>('hybrid');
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
    return <SatelliteUbInteractiveMap {...props} />;
  }

  return (
    <div className="flex flex-col gap-2.5">
      <div
        className={`w-full ${
          heightClassName ?? 'h-[360px] sm:h-[420px]'
        } rounded-xl overflow-hidden border border-light-outline-variant dark:border-dark-outline-variant relative`}
      >
        <div className="absolute top-3 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
          <button
            type="button"
            onClick={() => setShowSmokeZones((v) => !v)}
            aria-pressed={showSmokeZones}
            className={`pointer-events-auto inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-label text-xs font-semibold shadow-md border backdrop-blur-md transition-colors ${
              showSmokeZones
                ? 'bg-slate-900/90 text-sky-300 border-sky-400/60'
                : 'bg-slate-900/80 text-slate-300 border-slate-600'
            }`}
          >
            <Layers className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Утааны бүс: {showSmokeZones ? 'Асаалттай' : 'Унтраалттай'}</span>
          </button>

          <div className="pointer-events-auto">
            <MapTypeSelector baseStyle={baseStyle} onChange={setBaseStyle} />
          </div>
        </div>

        <GoogleMap
          mapId="DEMO_MAP_ID"
          mapTypeId={baseStyle}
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

          {stations.map((station) => (
            <StationMarker
              key={station.uid}
              station={station}
              isSelected={station.uid === selectedStationUid}
              distanceKm={haversineKm(userLat, userLng, station.lat, station.lon)}
              onClick={handleStationClick}
            />
          ))}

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
        <span className="font-body">Хиймэл дагуулын зураг дээр дарж цэг шалгана уу</span>
      </div>
    </div>
  );
}

export function UlaanbaatarSmokeMap(props: UlaanbaatarSmokeMapProps) {
  const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  if (!mapsApiKey || !mapsApiKey.trim()) {
    return <SatelliteUbInteractiveMap {...props} />;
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
