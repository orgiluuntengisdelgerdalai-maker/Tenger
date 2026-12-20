const ATTRIBUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';

function extractDistrict(addressComponents) {
  if (!Array.isArray(addressComponents)) return null;
  const preferredOrder = [
    'sublocality_level_1',
    'sublocality',
    'administrative_area_level_2',
    'locality',
  ];
  for (const targetType of preferredOrder) {
    const found = addressComponents.find(
      (comp) => Array.isArray(comp?.types) && comp.types.includes(targetType)
    );
    if (found && typeof found.longText === 'string' && found.longText.trim()) {
      return found.longText.trim();
    }
  }
  return null;
}

function pm25ToUsAqi(pm25) {
  const c = Math.max(0, Number(pm25) || 0);
  const breakpoints = [
    [0, 12.0, 0, 50],
    [12.1, 35.4, 51, 100],
    [35.5, 55.4, 101, 150],
    [55.5, 150.4, 151, 200],
    [150.5, 250.4, 201, 300],
    [250.5, 500.4, 301, 500],
  ];
  for (const [cLow, cHigh, iLow, iHigh] of breakpoints) {
    if (c <= cHigh) {
      return Math.round(((iHigh - iLow) / (cHigh - cLow)) * (c - cLow) + iLow);
    }
  }
  return 500;
}

async function fetchNominatimPlace(lat, lng, signal) {
  try {
    const url = new URL('https://nominatim.openstreetmap.org/reverse');
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('lat', lat.toFixed(6));
    url.searchParams.set('lon', lng.toFixed(6));
    url.searchParams.set('zoom', '16');
    url.searchParams.set('addressdetails', '1');
    url.searchParams.set('accept-language', 'mn');

    const res = await fetch(url.toString(), {
      method: 'GET',
      signal,
      headers: {
        'User-Agent': 'WeterarTsagAgaar/1.0',
      },
    });
    if (!res.ok) return { address: null, district: null };
    const json = await res.json().catch(() => null);
    if (!json || typeof json !== 'object') return { address: null, district: null };

    const a = json.address || {};
    const district =
      a.city_district ||
      a.suburb ||
      a.borough ||
      a.municipality ||
      a.county ||
      a.state_district ||
      a.city ||
      a.town ||
      a.village ||
      null;

    const parts = [a.road, a.neighbourhood, a.suburb || a.city_district, a.city || a.county]
      .filter((v) => typeof v === 'string' && v.trim())
      .filter((v, idx, arr) => arr.indexOf(v) === idx);

    const address =
      parts.length > 0
        ? parts.join(', ')
        : typeof json.display_name === 'string' && json.display_name.trim()
          ? json.display_name.split(',').slice(0, 3).join(',').trim()
          : null;

    return {
      address,
      district: typeof district === 'string' && district.trim() ? district.trim() : null,
    };
  } catch {
    return { address: null, district: null };
  }
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.status(405).json({ error: 'Зөвхөн GET хүсэлт зөвшөөрөгдөнө.' });
    return;
  }

  const lat = Number(req.query?.lat);
  const lng = Number(req.query?.lng);

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    res.status(400).json({ error: 'Координат (lat, lng) буруу байна.' });
    return;
  }

  const mapsKey = process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY;
  const hasMapsKey = Boolean(mapsKey && mapsKey.trim());
  const key = hasMapsKey ? mapsKey.trim() : '';

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 7500);

  let quotaExceeded = false;
  let address = null;
  let district = null;
  let googleAir = null;
  let openMeteoAir = null;
  let openMeteoWeather = null;

  try {
    const omAqUrl =
      `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat.toFixed(5)}` +
      `&longitude=${lng.toFixed(5)}&current=us_aqi,pm2_5,pm10&timezone=Asia%2FUlaanbaatar&forecast_days=1`;
    const omWxUrl =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(5)}` +
      `&longitude=${lng.toFixed(5)}&current=temperature_2m,relative_humidity_2m,wind_speed_10m&timezone=Asia%2FUlaanbaatar&forecast_days=1`;

    const tasks = [
      fetch(omAqUrl, { signal: controller.signal }),
      fetch(omWxUrl, { signal: controller.signal }),
    ];

    if (hasMapsKey) {
      const geocodeUrl = new URL('https://geocode.googleapis.com/v4/geocode/location');
      geocodeUrl.searchParams.set('location.latitude', lat.toFixed(6));
      geocodeUrl.searchParams.set('location.longitude', lng.toFixed(6));
      geocodeUrl.searchParams.set('languageCode', 'mn');

      const aqUrl = `https://airquality.googleapis.com/v1/currentConditions:lookup?key=${encodeURIComponent(
        key
      )}`;

      tasks.push(
        fetch(geocodeUrl.toString(), {
          method: 'GET',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': key,
            'X-Goog-FieldMask': 'results.placeId,results.formattedAddress,results.addressComponents',
            'X-Goog-Maps-Solution-ID': ATTRIBUTION_ID,
          },
        }),
        fetch(aqUrl, {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Maps-Solution-ID': ATTRIBUTION_ID,
          },
          body: JSON.stringify({
            universalAqi: true,
            location: { latitude: lat, longitude: lng },
            extraComputations: ['LOCAL_AQI', 'POLLUTANT_CONCENTRATION'],
            languageCode: 'en',
          }),
        })
      );
    }

    const settled = await Promise.allSettled(tasks);
    const omAqRes = settled[0];
    const omWxRes = settled[1];
    const geoRes = hasMapsKey ? settled[2] : null;
    const aqRes = hasMapsKey ? settled[3] : null;

    if (omAqRes.status === 'fulfilled' && omAqRes.value.ok) {
      const aqJson = await omAqRes.value.json().catch(() => null);
      const curr = aqJson?.current;
      if (curr && (typeof curr.us_aqi === 'number' || typeof curr.pm2_5 === 'number')) {
        const pm25 = typeof curr.pm2_5 === 'number' ? Number(curr.pm2_5.toFixed(1)) : null;
        const aqi =
          typeof curr.us_aqi === 'number' && curr.us_aqi > 0
            ? Math.round(curr.us_aqi)
            : pm25 !== null
              ? pm25ToUsAqi(pm25)
              : null;
        if (aqi !== null) {
          openMeteoAir = {
            aqi,
            pm25,
            pm10: typeof curr.pm10 === 'number' ? Number(curr.pm10.toFixed(1)) : null,
            time: typeof curr.time === 'string' ? curr.time : null,
          };
        }
      }
    }

    if (omWxRes.status === 'fulfilled' && omWxRes.value.ok) {
      const wxJson = await omWxRes.value.json().catch(() => null);
      const curr = wxJson?.current;
      if (curr && typeof curr.temperature_2m === 'number') {
        openMeteoWeather = {
          tempC: Math.round(curr.temperature_2m),
          humidity:
            typeof curr.relative_humidity_2m === 'number'
              ? Math.round(curr.relative_humidity_2m)
              : null,
          windKmh:
            typeof curr.wind_speed_10m === 'number' ? Math.round(curr.wind_speed_10m) : null,
        };
      }
    }

    if (geoRes && geoRes.status === 'fulfilled') {
      if (geoRes.value.status === 429) {
        quotaExceeded = true;
      } else {
        const geoJson = await geoRes.value.json().catch(() => null);
        if (geoJson?.error?.status === 'RESOURCE_EXHAUSTED') {
          quotaExceeded = true;
        } else if (geoRes.value.ok && Array.isArray(geoJson?.results) && geoJson.results[0]) {
          const top = geoJson.results[0];
          address =
            typeof top.formattedAddress === 'string' && top.formattedAddress.trim()
              ? top.formattedAddress.trim()
              : null;
          district = extractDistrict(top.addressComponents);
        }
      }
    }

    if (aqRes && aqRes.status === 'fulfilled') {
      if (aqRes.value.status === 429) {
        quotaExceeded = true;
      } else {
        const aqJson = await aqRes.value.json().catch(() => null);
        if (aqJson?.error?.status === 'RESOURCE_EXHAUSTED') {
          quotaExceeded = true;
        } else if (aqRes.value.ok && Array.isArray(aqJson?.indexes) && aqJson.indexes.length > 0) {
          const localIdx =
            aqJson.indexes.find((idx) => idx.code !== 'uaqi') || aqJson.indexes[0];
          const pm25Pollutant = Array.isArray(aqJson.pollutants)
            ? aqJson.pollutants.find((p) => p.code === 'pm25')
            : null;
          if (typeof localIdx?.aqi === 'number') {
            googleAir = {
              aqi: Math.round(localIdx.aqi),
              displayName:
                typeof localIdx.displayName === 'string' ? localIdx.displayName : 'AQI',
              category: typeof localIdx.category === 'string' ? localIdx.category : null,
              dominantPollutant:
                typeof localIdx.dominantPollutant === 'string'
                  ? localIdx.dominantPollutant
                  : null,
              pm25:
                typeof pm25Pollutant?.concentration?.value === 'number'
                  ? Number(pm25Pollutant.concentration.value.toFixed(1))
                  : null,
            };
          }
        }
      }
    }

    if (!address && !district) {
      const osmPlace = await fetchNominatimPlace(lat, lng, controller.signal);
      address = osmPlace.address;
      district = osmPlace.district;
    }

    res.setHeader('Cache-Control', 'public, s-maxage=180, stale-while-revalidate=300');
    res.status(200).json({
      address,
      district,
      googleAir,
      openMeteoAir,
      openMeteoWeather,
      quotaExceeded,
      configured: hasMapsKey,
    });
  } catch {
    res.status(200).json({
      address,
      district,
      googleAir,
      openMeteoAir,
      openMeteoWeather,
      quotaExceeded,
      configured: hasMapsKey,
    });
  } finally {
    clearTimeout(timeoutId);
  }
}
