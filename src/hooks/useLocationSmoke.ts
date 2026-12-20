import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchLocationEnrichment, type LocationEnrichment } from '../services/locationAirApi';
import type { WaqiStation } from '../types/weather';
import {
  estimateLocalSmoke,
  UB_CENTER,
  type LocalSmokeEstimate,
  type UbPresetLocation,
} from '../utils/geoSmoke';

export interface TargetCoordState {
  lat: number;
  lng: number;
  label: string;
}

export interface LocationSmokeController {
  targetCoord: TargetCoordState;
  panTrigger: number;
  enrichment: LocationEnrichment | null;
  enrichmentLoading: boolean;
  localEstimate: LocalSmokeEstimate;
  resolvedLocationName: string;
  selectPreset: (preset: UbPresetLocation) => void;
  selectMapCoordinate: (lat: number, lng: number) => void;
}

export function useLocationSmoke(stations: WaqiStation[]): LocationSmokeController {
  const [targetCoord, setTargetCoord] = useState<TargetCoordState>({
    lat: UB_CENTER.lat,
    lng: UB_CENTER.lng,
    label: 'Сүхбаатарын талбай (Төв цэг)',
  });
  const [panTrigger, setPanTrigger] = useState(0);
  const [enrichment, setEnrichment] = useState<LocationEnrichment | null>(null);
  const [enrichmentLoading, setEnrichmentLoading] = useState(false);

  const enrichReqIdRef = useRef(0);

  const loadEnrichmentForPoint = useCallback(async (lat: number, lng: number) => {
    const reqId = ++enrichReqIdRef.current;
    setEnrichmentLoading(true);
    const res = await fetchLocationEnrichment(lat, lng);
    if (reqId === enrichReqIdRef.current) {
      setEnrichment(res);
      setEnrichmentLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadEnrichmentForPoint(UB_CENTER.lat, UB_CENTER.lng);
  }, [loadEnrichmentForPoint]);

  const selectPreset = useCallback(
    (preset: UbPresetLocation) => {
      setTargetCoord({
        lat: preset.lat,
        lng: preset.lng,
        label: `${preset.nameMn} (${preset.zoneMn})`,
      });
      setPanTrigger((n) => n + 1);
      void loadEnrichmentForPoint(preset.lat, preset.lng);
    },
    [loadEnrichmentForPoint]
  );

  const selectMapCoordinate = useCallback(
    (lat: number, lng: number) => {
      setTargetCoord({
        lat,
        lng,
        label: 'Газрын зураг дээр сонгосон цэг',
      });
      void loadEnrichmentForPoint(lat, lng);
    },
    [loadEnrichmentForPoint]
  );

  const localEstimate = useMemo(
    () =>
      estimateLocalSmoke(
        targetCoord.lat,
        targetCoord.lng,
        stations,
        enrichment?.googleAir?.aqi ?? null,
        enrichment?.googleAir?.pm25 ?? null,
        enrichment?.openMeteoAir?.aqi ?? null,
        enrichment?.openMeteoAir?.pm25 ?? null
      ),
    [targetCoord.lat, targetCoord.lng, stations, enrichment]
  );

  const resolvedLocationName = useMemo(() => {
    if (enrichment?.district && enrichment?.address) {
      return `${enrichment.district} · ${enrichment.address}`;
    }
    if (enrichment?.address) return enrichment.address;
    if (enrichment?.district) return enrichment.district;
    return targetCoord.label;
  }, [enrichment, targetCoord.label]);

  return {
    targetCoord,
    panTrigger,
    enrichment,
    enrichmentLoading,
    localEstimate,
    resolvedLocationName,
    selectPreset,
    selectMapCoordinate,
  };
}
