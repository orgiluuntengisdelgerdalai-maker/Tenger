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

function getAqiLevel(aqi) {
  if (aqi <= 50) return 'Сайн';
  if (aqi <= 100) return 'Дунд зэрэг';
  if (aqi <= 150) return 'Мэдрэмтгий бүлэгт';
  if (aqi <= 200) return 'Эрүүл мэндэд муу';
  if (aqi <= 300) return 'Маш муу';
  return 'Аюултай';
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
    const cacheRef = doc(db, 'cache', 'latest');
    const cacheSnap = await getDoc(cacheRef);

    if (cacheSnap.exists()) {
      const cachedData = cacheSnap.data() || {};
      const updatedMs = parseTimestampMs(cachedData.updatedAt);

      if (Number.isFinite(updatedMs) && Date.now() - updatedMs < CACHE_TTL_MS) {
        const stations = Array.isArray(cachedData.stations) ? cachedData.stations : [];
        const avgAqi = typeof cachedData.avgAqi === 'number' ? cachedData.avgAqi : 0;
        const level =
          typeof cachedData.level === 'string' ? cachedData.level : getAqiLevel(avgAqi);
        const { cleanest3, dirtiest3 } = computeTopStations(stations);
        const history = await fetchLast24hReadings();

        res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=120');
        res.status(200).json({
          stations,
          avgAqi,
          level,
          cleanest3,
          dirtiest3,
          updatedAt: new Date(updatedMs).toISOString(),
          history,
          cached: true,
        });
        return;
      }
    }

    if (!waqiToken || !waqiToken.trim()) {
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
      res.status(502).json({ error: 'WAQI үйлчилгээнээс мэдээлэл татахад алдаа гарлаа.' });
      return;
    }

    const waqiJson = await waqiRes.json();
    if (!waqiJson || waqiJson.status !== 'ok' || !Array.isArray(waqiJson.data)) {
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
    });
  } catch (err) {
    console.error('Air API error:', err);
    res.status(500).json({ error: 'Агаарын чанарын мэдээлэл боловсруулахад алдаа гарлаа.' });
  }
}
