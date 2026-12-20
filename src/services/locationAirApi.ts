export interface LocationEnrichment {
  address: string | null;
  district: string | null;
  googleAir: {
    aqi: number;
    displayName: string;
    category: string | null;
    dominantPollutant: string | null;
    pm25: number | null;
  } | null;
  openMeteoAir: {
    aqi: number;
    pm25: number | null;
    pm10: number | null;
    time: string | null;
  } | null;
  openMeteoWeather: {
    tempC: number;
    humidity: number | null;
    windKmh: number | null;
  } | null;
  quotaExceeded: boolean;
}

const locationCache: Record<string, LocationEnrichment> = {};

export async function fetchLocationEnrichment(
  lat: number,
  lng: number
): Promise<LocationEnrichment> {
  const key = `${lat.toFixed(3)},${lng.toFixed(3)}`;
  if (locationCache[key]) {
    return locationCache[key];
  }

  const empty: LocationEnrichment = {
    address: null,
    district: null,
    googleAir: null,
    openMeteoAir: null,
    openMeteoWeather: null,
    quotaExceeded: false,
  };

  try {
    const res = await fetch(
      `/api/location-air?lat=${encodeURIComponent(lat.toFixed(6))}&lng=${encodeURIComponent(
        lng.toFixed(6)
      )}`
    );

    if (res.status === 429) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      return { ...empty, quotaExceeded: true };
    }

    const json = await res.json().catch(() => null);
    if (!res.ok || !json) {
      return empty;
    }

    if (json.quotaExceeded || json?.error?.status === 'RESOURCE_EXHAUSTED') {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    }

    const result: LocationEnrichment = {
      address: typeof json.address === 'string' ? json.address : null,
      district: typeof json.district === 'string' ? json.district : null,
      googleAir: json.googleAir ?? null,
      openMeteoAir: json.openMeteoAir ?? null,
      openMeteoWeather: json.openMeteoWeather ?? null,
      quotaExceeded: Boolean(json.quotaExceeded),
    };

    locationCache[key] = result;
    return result;
  } catch {
    return empty;
  }
}
