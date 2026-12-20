import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const MODEL_NAME = 'gemini-4-hydrogen';

function parseBody(rawBody) {
  if (!rawBody) return {};
  if (typeof rawBody === 'string') {
    try {
      return JSON.parse(rawBody);
    } catch {
      return {};
    }
  }
  if (typeof rawBody === 'object') {
    return rawBody;
  }
  return {};
}

function readStreamBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (chunk) => {
      if (data.length < 256 * 1024) {
        data += chunk;
      }
    });
    req.on('end', () => resolve(parseBody(data)));
    req.on('error', () => resolve({}));
  });
}

function safeStr(val, maxLen = 120) {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function safeNum(val, fallback = null) {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function buildContextSummary(ctx) {
  if (!ctx || typeof ctx !== 'object') {
    return 'Байршил: Улаанбаатар хот (ерөнхий мэдээлэл).';
  }

  const lines = [];
  const cityName = safeStr(ctx.cityName, 80) || 'Улаанбаатар';
  const regionName = safeStr(ctx.regionName, 80);
  lines.push(`Сонгосон байршил: ${cityName}${regionName ? ` (${regionName})` : ''}`);

  const tempC = safeNum(ctx.tempC);
  const feelsLikeC = safeNum(ctx.feelsLikeC);
  const highC = safeNum(ctx.highC);
  const lowC = safeNum(ctx.lowC);
  if (tempC !== null) {
    lines.push(
      `Одоогийн температур: ${tempC}°C${
        feelsLikeC !== null ? `, мэдрэгдэх нь ${feelsLikeC}°C` : ''
      }${highC !== null && lowC !== null ? ` (Өдөртөө их ${highC}°C / бага ${lowC}°C)` : ''}`
    );
  }

  const cond = safeStr(ctx.conditionLabel, 60);
  const precip = safeNum(ctx.precipProb);
  const windKmh = safeNum(ctx.windKmh);
  const windGustKmh = safeNum(ctx.windGustKmh);
  const windDir = safeStr(ctx.windDirMn, 30);
  const humidity = safeNum(ctx.humidity);
  const pressure = safeNum(ctx.pressureHpa);
  const snowDepth = safeNum(ctx.snowDepthCm);
  const uv = safeNum(ctx.uvIndex);

  lines.push(
    `Цаг агаарын нөхцөл: ${cond || 'Тодорхойгүй'}` +
      `${precip !== null ? `, хур тунадасны магадлал ${precip}%` : ''}` +
      `${windKmh !== null ? `, салхи ${windDir ? windDir + ' ' : ''}${windKmh} км/ц` : ''}` +
      `${windGustKmh !== null ? ` (ширүүсэлт ${windGustKmh} км/ц)` : ''}` +
      `${humidity !== null ? `, чийгшил ${humidity}%` : ''}` +
      `${pressure !== null ? `, даралт ${pressure} гПа` : ''}` +
      `${snowDepth !== null ? `, цасны зузаан ${snowDepth} см` : ''}` +
      `${uv !== null ? `, хэт ягаан туяа (UV) ${uv}` : ''}`
  );

  const aqi = safeNum(ctx.aqi);
  const pm25 = safeNum(ctx.pm25);
  const pm10 = safeNum(ctx.pm10);
  const so2 = safeNum(ctx.so2);
  const no2 = safeNum(ctx.no2);
  const co = safeNum(ctx.co);
  if (aqi !== null) {
    lines.push(
      `Агаарын чанар: ${aqi} AQI` +
        `${pm25 !== null ? `, PM2.5 = ${pm25} µg/m³` : ''}` +
        `${pm10 !== null ? `, PM10 = ${pm10} µg/m³` : ''}` +
        `${so2 !== null ? `, SO2 = ${so2} µg/m³` : ''}` +
        `${no2 !== null ? `, NO2 = ${no2} µg/m³` : ''}` +
        `${co !== null ? `, CO = ${co} мг/м³` : ''}`
    );
  }

  if (Array.isArray(ctx.hourlySummary) && ctx.hourlySummary.length > 0) {
    const slots = ctx.hourlySummary
      .slice(0, 6)
      .map((h) => `${safeStr(h?.time, 10)}: ${safeNum(h?.tempC, 0)}°C, ${safeStr(h?.conditionLabel, 30)}`)
      .join(' | ');
    lines.push(`Өнөөдрийн цаг тутмын төлөв: ${slots}`);
  }

  if (Array.isArray(ctx.dailySummary) && ctx.dailySummary.length > 0) {
    const days = ctx.dailySummary
      .slice(0, 5)
      .map(
        (d) =>
          `${safeStr(d?.dayName, 20)} (${safeStr(d?.dateStr, 20)}): ${safeNum(d?.lowC, 0)}°C..${safeNum(
            d?.maxC,
            0
          )}°C, ${safeStr(d?.conditionLabel, 30)}`
      )
      .join(' | ');
    lines.push(`Ойрын өдрүүдийн төлөв: ${days}`);
  }

  if (ctx.ubSpot && typeof ctx.ubSpot === 'object') {
    const spotName = safeStr(ctx.ubSpot.name, 80);
    const spotAqi = safeNum(ctx.ubSpot.aqi);
    const spotPm25 = safeNum(ctx.ubSpot.pm25);
    if (spotName && spotAqi !== null) {
      lines.push(
        `Улаанбаатарын сонгосон цэг: ${spotName} — ${spotAqi} AQI${
          spotPm25 !== null ? ` (PM2.5 ~${spotPm25} µg/m³)` : ''
        }`
      );
    }
  }

  const ubAvgAqi = safeNum(ctx.ubAvgAqi);
  const dirtiest = safeStr(ctx.dirtiestStation, 80);
  const cleanest = safeStr(ctx.cleanestStation, 80);
  if (ubAvgAqi !== null) {
    lines.push(
      `Улаанбаатар хотын дундаж утаа: ${ubAvgAqi} AQI` +
        `${cleanest ? ` · Хамгийн цэвэр: ${cleanest}` : ''}` +
        `${dirtiest ? ` · Хамгийн их утаатай: ${dirtiest}` : ''}`
    );
  }

  return lines.join('\n');
}

function buildSystemInstruction(contextSummary) {
  return (
    `Та бол "Weterar Цаг агаар" цаг агаар, агаарын чанарын аппын Монгол хэлтэй ухаалаг зөвлөгч (AI Зөвлөгч) юм. ` +
    `Та зөвхөн доорх бодит хэмжилтийн өгөгдөл болон Монголын цаг уур, өвлийн утаа (PM2.5), эрүүл мэндийн зөвлөмжид тулгуурлан ` +
    `нарийвчилсан, практик, найрсаг, товч тодорхой зөвлөгөө өгнө. ` +
    `Зөвхөн байгалийн цэвэр монгол кирилл бичгээр хариулна уу (код, markdown хүснэгт эсвэл илүүц техникийн тэмдэглэгээ битгий ашигла). ` +
    `Хэрэв хэрэглэгч тоо баримт асуувал доорх бодит үзүүлэлтээс иш тат.\n\n` +
    `[ОДООГИЙН БОДИТ МЭДЭЭЛЭЛ]\n${contextSummary}`
  );
}

async function generateWithRetry(ai, params, maxAttempts = 2) {
  let lastErr;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await ai.models.generateContent(params);
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isAuthOrBadReq =
        msg.includes('400') ||
        msg.includes('403') ||
        msg.includes('PERMISSION_DENIED') ||
        msg.includes('API_KEY_INVALID');
      if (isAuthOrBadReq || attempt >= maxAttempts) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 450 * attempt));
    }
  }
  throw lastErr;
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Зөвхөн POST хүсэлт зөвшөөрөгдөнө.' });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    res.status(503).json({
      error: 'GEMINI_API_KEY орчны хувьсагч сервер дээр тохируулаагүй тул AI зөвлөгч ажиллах боломжгүй байна.',
      configured: false,
    });
    return;
  }

  const body =
    req.body && (typeof req.body === 'object' || typeof req.body === 'string')
      ? parseBody(req.body)
      : await readStreamBody(req);

  const mode = body.mode === 'brief' ? 'brief' : 'chat';
  const contextSummary = buildContextSummary(body.context);
  const systemInstruction = buildSystemInstruction(contextSummary);

  const ai = new GoogleGenAI({
    apiKey: apiKey.trim(),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  try {
    if (mode === 'brief') {
      const response = await generateWithRetry(ai, {
        model: MODEL_NAME,
        contents:
          'Сонгосон байршлын одоогийн цаг агаар болон агаарын чанарын (PM2.5/AQI) мэдээлэлд үндэслэн өнөөдрийн практик зөвлөмжийг бүтэцлэн гаргаж өгнө үү.',
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              headline: {
                type: Type.STRING,
                description: 'Өнөөдрийн нөхцөл байдлыг нэг өгүүлбэрээр дүгнэсэн гарчиг (монгол хэлээр).',
              },
              outdoorWindow: {
                type: Type.STRING,
                description: 'Гадаа гарах, алхах эсвэл гэр агааржуулах хамгийн тохиромжтой цагийн зөвлөгөө.',
              },
              clothing: {
                type: Type.STRING,
                description: 'Одоогийн температур, мэдрэгдэх хүйтэн болон салхинд тохирсон хувцаслалтын зөвлөмж.',
              },
              airProtection: {
                type: Type.STRING,
                description: 'AQI болон PM2.5-д тохирсон маск, агаар цэвэршүүлэгч, дасгал хөдөлгөөний зөвлөмж.',
              },
              travelSafety: {
                type: Type.STRING,
                description: 'Зам тээвэр, салхи, халтиргаа, хөдөө орон нутгийн аяллын аюулгүй байдлын анхааруулга.',
              },
              tips: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3 товч бөгөөд хэрэгжүүлэхэд хялбар өдрийн зөвлөмж.',
              },
            },
            required: [
              'headline',
              'outdoorWindow',
              'clothing',
              'airProtection',
              'travelSafety',
              'tips',
            ],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      let brief;
      try {
        brief = JSON.parse(rawText);
      } catch {
        brief = {
          headline: rawText || 'Өнөөдрийн цаг агаар ба утааны тойм бэлэн боллоо.',
          outdoorWindow: 'Өдрийн дулаан цагаар агааржуулалт хийхийг зөвлөнө.',
          clothing: 'Дулаан, салхи нэвтэрдэггүй гадуур хувцас өмсөөрэй.',
          airProtection: 'Агаарын чанарын үзүүлэлтээ хянаж, шаардлагатай бол маск зүүнэ үү.',
          travelSafety: 'Замын үзэгдэх орчин болон салхины хурдыг анхаарна уу.',
          tips: [],
        };
      }

      res.status(200).json({ mode: 'brief', brief });
      return;
    }

    const rawMessages = Array.isArray(body.messages) ? body.messages : [];
    const sanitizedContents = rawMessages
      .slice(-12)
      .map((m) => {
        const text = safeStr(m?.text, 1500);
        if (!text) return null;
        return {
          role: m?.role === 'model' ? 'model' : 'user',
          parts: [{ text }],
        };
      })
      .filter(Boolean);

    if (sanitizedContents.length === 0) {
      res.status(400).json({ error: 'Асуултын текст хоосон байна.' });
      return;
    }

    const response = await generateWithRetry(ai, {
      model: MODEL_NAME,
      contents: sanitizedContents,
      config: {
        systemInstruction:
          `${systemInstruction}\n\nХариултаа 3–6 өгүүлбэрт багтаан тодорхой, ойлгомжтой бичээрэй.`,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const reply = (response.text ?? '').trim();
    if (!reply) {
      res.status(502).json({ error: 'AI зөвлөгчөөс хоосон хариу ирлээ. Дахин оролдоно уу.' });
      return;
    }

    res.status(200).json({ mode: 'chat', reply });
  } catch (err) {
    console.error('AI Advisor Gemini error:', err);
    const msg = err instanceof Error ? err.message : String(err);
    const statusCode =
      msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')
        ? 429
        : msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')
        ? 403
        : 502;

    res.status(statusCode).json({
      error:
        statusCode === 429
          ? 'AI зөвлөгчийн хүсэлтийн хязгаар түр хэтэрлээ. Хэсэг хүлээгээд дахин оролдоно уу.'
          : statusCode === 403
          ? 'AI үйлчилгээний эрх эсвэл түлхүүрийн тохиргоо хүчингүй байна.'
          : 'AI зөвлөгчөөс хариу авахад алдаа гарлаа. Дахин оролдоно уу.',
    });
  }
}
