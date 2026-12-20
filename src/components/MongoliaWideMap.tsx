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
import { Satellite } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppSettings, CityWeatherData, MapLayer } from '../types/weather';
import {
  formatPressure,
  formatTemp,
  formatWind,
  getAqiTier,
  windDegToCompassMn,
} from '../utils/formatters';

type BaseMapStyle = 'hybrid' | 'satellite' | 'roadmap';

interface MongoliaWideMapProps {
  locations: CityWeatherData[];
  selectedCity: CityWeatherData;
  layer: MapLayer;
  settings: AppSettings;
  panTrigger: number;
  onSelectCity: (city: CityWeatherData) => void;
  onSelectCoordinate?: (lat: number, lon: number) => void;
  onOpenDashboard: (city: CityWeatherData) => void;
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

function MongoliaMapStyleToggle({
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
          strokeOpacity: 0.45,
          strokeWeight: 1,
          fillColor: fillHex,
          fillOpacity: loc.aqi > 80 ? 0.3 : 0.18,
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

/**
 * Real interactive Leaflet Satellite Imagery map of Mongolia (Esri World Imagery + Labels)
 */
function SatelliteMongoliaMap({
  locations,
  selectedCity,
  layer,
  settings,
  panTrigger,
  onSelectCity,
  onSelectCoordinate,
  onOpenDashboard,
}: MongoliaWideMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileGroupRef = useRef<L.LayerGroup | null>(null);
  const overlayGroupRef = useRef<L.LayerGroup | null>(null);
  const onSelectCityRef = useRef(onSelectCity);
  const onSelectCoordinateRef = useRef(onSelectCoordinate);
  const onOpenDashboardRef = useRef(onOpenDashboard);

  const [baseStyle, setBaseStyle] = useState<BaseMapStyle>('hybrid');

  useEffect(() => {
    onSelectCityRef.current = onSelectCity;
    onSelectCoordinateRef.current = onSelectCoordinate;
    onOpenDashboardRef.current = onOpenDashboard;
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [46.85, 103.85],
      zoom: 5,
      minZoom: 4,
      maxZoom: 17,
      zoomControl: false,
      attributionControl: true,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    const tileGroup = L.layerGroup().addTo(map);
    const overlayGroup = L.layerGroup().addTo(map);

    map.on('click', (ev: L.LeafletMouseEvent) => {
      onSelectCoordinateRef.current?.(ev.latlng.lat, ev.latlng.lng);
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

  useEffect(() => {
    const tileGroup = tileGroupRef.current;
    if (!tileGroup) return;

    tileGroup.clearLayers();

    if (baseStyle === 'roadmap') {
      L.tileLayer(OSM_ROADMAP_URL, {
        maxZoom: 17,
        attribution: '&copy; OpenStreetMap',
      }).addTo(tileGroup);
    } else {
      L.tileLayer(ESRI_SATELLITE_URL, {
        maxZoom: 17,
        attribution: 'Imagery &copy; Esri, Maxar, Earthstar Geographics',
      }).addTo(tileGroup);

      if (baseStyle === 'hybrid') {
        L.tileLayer(ESRI_LABELS_URL, {
          maxZoom: 17,
          pane: 'overlayPane',
        }).addTo(tileGroup);
      }
    }
  }, [baseStyle]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || panTrigger === 0) return;
    const nextZoom = Math.max(map.getZoom(), 7);
    map.flyTo([selectedCity.lat, selectedCity.lon], nextZoom, { duration: 0.7 });
  }, [selectedCity.lat, selectedCity.lon, panTrigger]);

  const locKey = locations
    .map(
      (c) =>
        `${c.id}:${c.aqi}:${c.currentTempC}:${c.windKmh}:${c.snowDepthCm}:${c.lat.toFixed(
          2
        )},${c.lon.toFixed(2)}`
    )
    .join('|');

  useEffect(() => {
    const overlay = overlayGroupRef.current;
    if (!overlay) return;

    overlay.clearLayers();

    if (layer === 'aqi') {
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
        L.circle([loc.lat, loc.lon], {
          radius: radiusM,
          interactive: false,
          color: fillHex,
          opacity: 0.5,
          weight: 1,
          fillColor: fillHex,
          fillOpacity: loc.aqi > 80 ? 0.3 : 0.18,
        }).addTo(overlay);
      }
    }

    for (const city of locations) {
      const isSelected = city.id === selectedCity.id;
      const palette = getMetricDisplay(city, layer, settings);

      const icon = L.divIcon({
        className: 'tenger-leaflet-city-marker',
        iconSize: [0, 0],
        iconAnchor: [0, 0],
        html: `<div style="transform:translate(-50%,-50%);display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:9999px;background:${palette.bg};border:1.5px solid ${palette.border};color:${palette.textColor};font-family:'Instrument Sans',sans-serif;font-size:11px;font-weight:600;white-space:nowrap;box-shadow:0 3px 10px rgba(0,0,0,0.45);${
          isSelected ? 'outline:2px solid #ffffff;' : ''
        }"><span style="max-width:96px;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(
          city.nameMn
        )}</span><span style="font-family:'Red Hat Mono',monospace;font-weight:700;">${escapeHtml(
          palette.text
        )}</span></div>`,
      });

      const marker = L.marker([city.lat, city.lon], {
        icon,
        zIndexOffset: isSelected ? 900 : city.isAimagCenter ? 300 : 120,
      }).addTo(overlay);

      const popupEl = document.createElement('div');
      popupEl.style.color = '#0f172a';
      popupEl.style.minWidth = '185px';

      const titleEl = document.createElement('div');
      titleEl.style.fontWeight = '600';
      titleEl.style.fontSize = '13px';
      titleEl.textContent = city.nameMn;

      const regionEl = document.createElement('div');
      regionEl.style.fontSize = '11px';
      regionEl.style.color = '#64748b';
      regionEl.textContent = city.regionMn;

      const mainMetricEl = document.createElement('div');
      mainMetricEl.style.fontSize = '12px';
      mainMetricEl.style.marginTop = '5px';
      mainMetricEl.style.fontFamily = "'Red Hat Mono', monospace";
      mainMetricEl.textContent = `${formatTemp(city.currentTempC, settings.tempUnit)} · ${
        city.aqi
      } AQI (${getAqiTier(city.aqi).shortMn})`;

      const subMetricEl = document.createElement('div');
      subMetricEl.style.fontSize = '11px';
      subMetricEl.style.color = '#475569';
      subMetricEl.style.marginTop = '2px';
      subMetricEl.style.fontFamily = "'Red Hat Mono', monospace";
      subMetricEl.textContent = `PM2.5: ${city.pm25} µg/m³ · ${formatPressure(
        city.pressureHpa,
        settings.pressureUnit
      )}`;

      const btnEl = document.createElement('button');
      btnEl.type = 'button';
      btnEl.style.marginTop = '8px';
      btnEl.style.fontSize = '12px';
      btnEl.style.fontWeight = '600';
      btnEl.style.color = '#0369a1';
      btnEl.style.cursor = 'pointer';
      btnEl.textContent = 'Дэлгэрэнгүй самбар нээх →';
      btnEl.addEventListener('click', () => {
        onOpenDashboardRef.current(city);
      });

      popupEl.append(titleEl, regionEl, mainMetricEl, subMetricEl, btnEl);
      marker.bindPopup(popupEl);
      marker.on('click', () => {
        onSelectCityRef.current(city);
      });
    }
  }, [
    locKey,
    locations,
    selectedCity.id,
    layer,
    settings.tempUnit,
    settings.windUnit,
    settings.pressureUnit,
  ]);

  return (
    <div className="w-full h-[460px] sm:h-[520px] rounded-xl overflow-hidden border border-light-outline-variant dark:border-dark-outline-variant bg-[#090E17] relative">
      <div ref={containerRef} className="w-full h-full z-0" />
      <div className="absolute top-3 right-3 z-[450]">
        <MongoliaMapStyleToggle baseStyle={baseStyle} onChange={setBaseStyle} />
      </div>
    </div>
  );
}

function MongoliaGoogleMapInner(props: MongoliaWideMapProps) {
  const {
    locations,
    selectedCity,
    layer,
    settings,
    panTrigger,
    onSelectCity,
    onOpenDashboard,
  } = props;

  const status = useApiLoadingStatus();
  const [baseStyle, setBaseStyle] = useState<BaseMapStyle>('hybrid');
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
    return <SatelliteMongoliaMap {...props} />;
  }

  return (
    <div className="w-full h-[460px] sm:h-[520px] rounded-xl overflow-hidden border border-light-outline-variant dark:border-dark-outline-variant relative">
      <div className="absolute top-3 left-3 z-10">
        <MongoliaMapStyleToggle baseStyle={baseStyle} onChange={setBaseStyle} />
      </div>

      <GoogleMap
        mapId="DEMO_MAP_ID"
        mapTypeId={baseStyle}
        defaultCenter={{ lat: 46.85, lng: 103.85 }}
        defaultZoom={5}
        gestureHandling="greedy"
        disableDefaultUI={false}
        mapTypeControl={false}
        streetViewControl={false}
        fullscreenControl={true}
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        style={{ width: '100%', height: '100%' }}
        onClick={(ev) => {
          const latLng = ev.detail?.latLng;
          if (latLng && props.onSelectCoordinate) {
            props.onSelectCoordinate(latLng.lat, latLng.lng);
          }
        }}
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
    return <SatelliteMongoliaMap {...props} />;
  }

  return (
    <APIProvider apiKey={mapsApiKey.trim()} libraries={['marker']} language="mn" region="MN">
      <MongoliaGoogleMapInner {...props} />
    </APIProvider>
  );
}
