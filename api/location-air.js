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
  if (!mapsKey || !mapsKey.trim()) {
    res.status(200).json({
      address: null,
      district: null,
      googleAir: null,
      quotaExceeded: false,
      configured: false,
    });
    return;
  }

  const key = mapsKey.trim();
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 6500);

  let quotaExceeded = false;
  let address = null;
  let district = null;
  let googleAir = null;

  try {
    const geocodeUrl = new URL('https://geocode.googleapis.com/v4/geocode/location');
    geocodeUrl.searchParams.set('location.latitude', lat.toFixed(6));
    geocodeUrl.searchParams.set('location.longitude', lng.toFixed(6));
    geocodeUrl.searchParams.set('languageCode', 'mn');

    const aqUrl = `https://airquality.googleapis.com/v1/currentConditions:lookup?key=${encodeURIComponent(
      key
    )}`;

    const [geoRes, aqRes] = await Promise.allSettled([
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
          location: {
            latitude: lat,
            longitude: lng,
          },
          extraComputations: ['LOCAL_AQI', 'POLLUTANT_CONCENTRATION'],
          languageCode: 'en',
        }),
      }),
    ]);

    if (geoRes.status === 'fulfilled') {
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

    if (aqRes.status === 'fulfilled') {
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

    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
    res.status(200).json({
      address,
      district,
      googleAir,
      quotaExceeded,
      configured: true,
    });
  } catch {
    res.status(200).json({
      address: null,
      district: null,
      googleAir: null,
      quotaExceeded,
      configured: true,
    });
  } finally {
    clearTimeout(timeoutId);
  }
}
