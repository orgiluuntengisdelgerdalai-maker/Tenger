import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
} from 'firebase/firestore';
import { db } from './_firebase.js';

const CACHE_TTL_MS = 10 * 60 * 1000;
const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;
const UB_BOUNDS = '47.80,106.70,48.00,107.10';
const MAX_STATIONS = 50;

const UB_OPEN_METEO_POINTS = [
  { uid: 9101, name: 'Зайсан · Богд хан', lat: 47.8825, lon: 106.9122, factor: 0.65 },
  { uid: 9102, name: 'Сүхбаатарын талбай', lat: 47.9188, lon: 106.9177, factor: 1.0 },
  { uid: 9103, name: '100 Айл · Чингэлтэй', lat: 47.9329, lon: 106.9214, factor: 1.25 },
  { uid: 9104, name: 'Баянгол · Баруун 4 зам', lat: 47.9159, lon: 106.895, factor: 1.3 },
  { uid: 9105, name: 'Амгалан · Баянзүрх', lat: 47.9122, lon: 107.0189, factor: 1.2 },
  { uid: 9106, name: 'Толгойт · Сонгинохайрхан', lat: 47.9347, lon: 106.8089, factor: 1.65 },
  { uid: 9107, name: 'Баянхошуу · Хайлааст', lat: 47.9636, lon: 106.8264, factor: 1.8 },
  { uid: 9108, name: 'Нисэх · Яармаг', lat: 47.8781, lon: 106.8211, factor: 0.85 },
];

function getAqiLevel(aqi) {
  if (aqi <= 50) return 'Сайн';
  if (aqi <= 100) return 'Дунд зэрэг';
  if (aqi <= 150) return 'Мэдрэмтгий бүлэгт';
  if (aqi <= 200) return 'Эрүүл мэндэд муу';
  if (aqi <= 300) return 'Маш муу';
  return 'Аюултай';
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

function parseTimestampMs(value) {
  if (!value) return NaN;
  if (typeof value === 'number') return value;
  if (typeof value === 'object') {
    if (typeof value.toMillis === 'function') {
      return value.toMillis();
    }
    if (typeof value.seconds === 'number') {
      return value.seconds * 1000 + Math.floor((Number(value.nanoseconds) || 0) / 1e6);
    }
  }
  return Date.parse(String(value));
}

function toIsoString(value, fallbackIso) {
  const ms = parseTimestampMs(value);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : fallbackIso;
}

function computeTopStations(stations) {
  const list = Array.isArray(stations) ? stations : [];
  const cleanest3 = [...list].sort((a, b) => a.aqi - b.aqi).slice(0, 3);
  const dirtiest3 = [...list].sort((a, b) => b.aqi - a.aqi).slice(0, 3);
  return { cleanest3, dirtiest3 };
}

async function fetchLast24hReadings() {
  try {
    const sinceTs = Timestamp.fromMillis(Date.now() - TWENTY_FOUR_HOURS_MS);
    const q = query(
      collection(db, 'readings'),
      where('at', '>=', sinceTs),
      orderBy('at', 'asc'),
      limit(144)
    );
    const snap = await getDocs(q);
    const fallbackIso = new Date().toISOString();

    return snap.docs.map((docSnap) => {
      const d = docSnap.data() || {};
      const avg = typeof d.avgAqi === 'number' ? d.avgAqi : 0;
      return {
        avgAqi: avg,
        level: typeof d.level === 'string' ? d.level : getAqiLevel(avg),
        stationCount: typeof d.stationCount === 'number' ? d.stationCount : 0,
        at: toIsoString(d.at, fallbackIso),
      };
    });
  } catch {
    return [];
  }
}

async function fetchOpenMeteoUbFallback() {
  const lats = UB_OPEN_METEO_POINTS.map((p) => p.lat.toFixed(4)).join(',');
  const lons = UB_OPEN_METEO_POINTS.map((p) => p.lon.toFixed(4)).join(',');
  const url =
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lats}&longitude=${lons}` +
    `&current=us_aqi,pm2_5&timezone=Asia%2FUlaanbaatar&forecast_days=1`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 7000);

  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    const json = await res.json();
    const arr = Array.isArray(json) ? json : [json];
    const nowIso = new Date().toISOString();

    const stations = UB_OPEN_METEO_POINTS.map((pt, idx) => {
      const item = arr[idx];
      const rawPm25 = item?.current?.pm2_5;
      const rawAqi = item?.current?.us_aqi;
      const baseAqi =
        typeof rawAqi === 'number' && rawAqi > 0
          ? rawAqi
          : pm25ToUsAqi(typeof rawPm25 === 'number' ? rawPm25 : 22);
      const aqi = Math.min(1000, Math.max(5, Math.round(baseAqi * pt.factor)));
      return {
        uid: pt.uid,
        name: pt.name,
        lat: pt.lat,
        lon: pt.lon,
        aqi,
        level: getAqiLevel(aqi),
        time: nowIso,
      };
    });

    const avgAqi = Math.round(
      stations.reduce((sum, s) => sum + s.aqi, 0) / Math.max(1, stations.length)
    );
    const { cleanest3, dirtiest3 } = computeTopStations(stations);

    return {
      stations,
      avgAqi,
      level: getAqiLevel(avgAqi),
      cleanest3,
      dirtiest3,
      updatedAt: nowIso,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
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

  const waqiToken = process.env.WAQI_TOKEN;

  try {
    let staleCachePayload = null;
    const cacheRef = doc(db, 'cache', 'latest');

    try {
      const cacheSnap = await getDoc(cacheRef);
      if (cacheSnap.exists()) {
        const cachedData = cacheSnap.data() || {};
        const updatedMs = parseTimestampMs(cachedData.updatedAt);
        const stations = Array.isArray(cachedData.stations) ? cachedData.stations : [];
        const avgAqi = typeof cachedData.avgAqi === 'number' ? cachedData.avgAqi : 0;
        const level =
          typeof cachedData.level === 'string' ? cachedData.level : getAqiLevel(avgAqi);
        const { cleanest3, dirtiest3 } = computeTopStations(stations);

        if (Number.isFinite(updatedMs)) {
          staleCachePayload = {
            stations,
            avgAqi,
            level,
            cleanest3,
            dirtiest3,
            updatedAt: new Date(updatedMs).toISOString(),
          };

          if (Date.now() - updatedMs < CACHE_TTL_MS) {
            const history = await fetchLast24hReadings();
            res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=120');
            res.status(200).json({
              ...staleCachePayload,
              history,
              cached: true,
              waqiConfigured: Boolean(waqiToken && waqiToken.trim()),
            });
            return;
          }
        }
      }
    } catch {
      // Proceed to live fetch if Firestore read fails
    }

    if (!waqiToken || !waqiToken.trim()) {
      const history = await fetchLast24hReadings();
      const openMeteo = await fetchOpenMeteoUbFallback();

      if (openMeteo) {
        res.setHeader('Cache-Control', 'public, s-maxage=120, stale-while-revalidate=300');
        res.status(200).json({
          ...openMeteo,
          history,
          cached: false,
          waqiConfigured: false,
          source: 'open-meteo',
          notice:
            'WAQI_TOKEN тохируулаагүй тул Open-Meteo шууд хэмжилт харуулж байна.',
        });
        return;
      }

      if (staleCachePayload && staleCachePayload.stations.length > 0) {
        res.status(200).json({
          ...staleCachePayload,
          history,
          cached: true,
          waqiConfigured: false,
          source: 'firestore-stale',
        });
        return;
      }

      res.status(503).json({
        error: 'WAQI_TOKEN орчны хувьсагч тохируулаагүй байна.',
        configured: false,
      });
      return;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);

    const waqiUrl = `https://api.waqi.info/map/bounds/?latlng=${UB_BOUNDS}&token=${encodeURIComponent(
      waqiToken.trim()
    )}`;

    let waqiRes;
    try {
      waqiRes = await fetch(waqiUrl, { signal: controller.signal });
    } finally {
      clearTimeout(timeoutId);
    }

    if (!waqiRes.ok) {
      const openMeteo = await fetchOpenMeteoUbFallback();
      if (openMeteo || staleCachePayload) {
        const history = await fetchLast24hReadings();
        res.status(200).json({
          ...(openMeteo || staleCachePayload),
          history,
          cached: !openMeteo,
          waqiConfigured: true,
          source: openMeteo ? 'open-meteo' : 'firestore-stale',
        });
        return;
      }
      res.status(502).json({ error: 'WAQI үйлчилгээнээс мэдээлэл татахад алдаа гарлаа.' });
      return;
    }

    const waqiJson = await waqiRes.json();
    if (!waqiJson || waqiJson.status !== 'ok' || !Array.isArray(waqiJson.data)) {
      const openMeteo = await fetchOpenMeteoUbFallback();
      if (openMeteo || staleCachePayload) {
        const history = await fetchLast24hReadings();
        res.status(200).json({
          ...(openMeteo || staleCachePayload),
          history,
          cached: !openMeteo,
          waqiConfigured: true,
          source: openMeteo ? 'open-meteo' : 'firestore-stale',
        });
        return;
      }
      res.status(502).json({ error: 'WAQI хариу буруу бүтэцтэй байна.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const stations = [];
    for (const item of waqiJson.data) {
      if (stations.length >= MAX_STATIONS) break;
      if (!item || item.aqi === '-' || item.aqi === null || item.aqi === undefined) {
        continue;
      }
      const aqiNum = Number(item.aqi);
      const latNum = Number(item.lat);
      const lonNum = Number(item.lon);
      if (
        !Number.isFinite(aqiNum) ||
        aqiNum < 0 ||
        !Number.isFinite(latNum) ||
        !Number.isFinite(lonNum)
      ) {
        continue;
      }
      const roundedAqi = Math.min(1000, Math.round(aqiNum));
      const rawName =
        typeof item.station?.name === 'string' && item.station.name.trim()
          ? item.station.name.trim()
          : `Станц #${item.uid ?? stations.length + 1}`;
      const rawTime =
        typeof item.station?.time === 'string' && item.station.time.trim()
          ? item.station.time.trim()
          : nowIso;

      stations.push({
        uid: Math.round(Number(item.uid) || stations.length + 1),
        name: rawName.slice(0, 120),
        lat: latNum,
        lon: lonNum,
        aqi: roundedAqi,
        level: getAqiLevel(roundedAqi),
        time: rawTime.slice(0, 64),
      });
    }

    const avgAqi =
      stations.length > 0
        ? Math.min(
            1000,
            Math.round(stations.reduce((sum, st) => sum + st.aqi, 0) / stations.length)
          )
        : 0;
    const level = getAqiLevel(avgAqi);
    const { cleanest3, dirtiest3 } = computeTopStations(stations);

    try {
      await Promise.all([
        setDoc(cacheRef, {
          stations,
          avgAqi,
          level,
          updatedAt: serverTimestamp(),
        }),
        addDoc(collection(db, 'readings'), {
          avgAqi,
          level,
          stationCount: stations.length,
          at: serverTimestamp(),
        }),
      ]);
    } catch (writeErr) {
      console.error('Firestore write warning:', writeErr);
    }

    const history = await fetchLast24hReadings();

    res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=120');
    res.status(200).json({
      stations,
      avgAqi,
      level,
      cleanest3,
      dirtiest3,
      updatedAt: nowIso,
      history,
      cached: false,
      waqiConfigured: true,
      source: 'waqi',
    });
  } catch (err) {
    console.error('Air API error:', err);
    res.status(500).json({ error: 'Агаарын чанарын мэдээлэл боловсруулахад алдаа гарлаа.' });
  }
}
