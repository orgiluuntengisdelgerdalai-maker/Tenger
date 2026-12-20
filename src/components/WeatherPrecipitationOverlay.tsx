import { useEffect, useRef } from 'react';
import type { WeatherConditionType } from '../types/weather';

interface WeatherPrecipitationOverlayProps {
  mode: WeatherConditionType | null;
  theme: 'dark' | 'light';
  windKmh?: number;
}

interface RainDrop {
  x: number;
  y: number;
  len: number;
  speed: number;
  width: number;
  opacity: number;
  depth: number;
}

interface RainSplash {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
}

interface SnowFlake {
  x: number;
  y: number;
  radius: number;
  speedY: number;
  driftAmp: number;
  driftFreq: number;
  phase: number;
  opacity: number;
  depth: number;
}

interface CloudPuff {
  x: number;
  y: number;
  width: number;
  height: number;
  speed: number;
  opacity: number;
}

interface FogBand {
  x: number;
  yRatio: number;
  widthRatio: number;
  height: number;
  speed: number;
  opacity: number;
  phase: number;
}

interface SunMote {
  x: number;
  y: number;
  radius: number;
  vx: number;
  vy: number;
  phase: number;
  opacity: number;
}

interface WindStreak {
  x: number;
  y: number;
  len: number;
  speed: number;
  amp: number;
  phase: number;
  opacity: number;
  width: number;
}

interface StarDot {
  x: number;
  y: number;
  radius: number;
  phase: number;
  speed: number;
  baseAlpha: number;
}

interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  len: number;
  alpha: number;
}

interface LightningBolt {
  points: { x: number; y: number }[];
  alpha: number;
}

const AMBIENT_GRADIENT: Record<WeatherConditionType, { dark: string; light: string }> = {
  clear: {
    dark: 'bg-gradient-to-bl from-amber-400/18 via-transparent to-sky-950/10',
    light: 'bg-gradient-to-bl from-amber-300/26 via-sky-100/10 to-transparent',
  },
  'partly-cloudy': {
    dark: 'bg-gradient-to-bl from-amber-300/10 via-sky-950/15 to-transparent',
    light: 'bg-gradient-to-bl from-amber-200/18 via-sky-200/18 to-transparent',
  },
  cloudy: {
    dark: 'bg-gradient-to-b from-slate-700/28 via-slate-900/12 to-transparent',
    light: 'bg-gradient-to-b from-slate-400/24 via-slate-200/14 to-transparent',
  },
  fog: {
    dark: 'bg-gradient-to-t from-slate-400/22 via-slate-600/12 to-slate-800/16',
    light: 'bg-gradient-to-t from-slate-300/36 via-slate-200/22 to-slate-100/18',
  },
  rain: {
    dark: 'bg-gradient-to-b from-sky-950/32 via-transparent to-slate-950/24',
    light: 'bg-gradient-to-b from-sky-300/26 via-transparent to-slate-300/18',
  },
  storm: {
    dark: 'bg-gradient-to-b from-slate-950/50 via-indigo-950/22 to-slate-950/35',
    light: 'bg-gradient-to-b from-slate-700/34 via-indigo-900/16 to-slate-500/20',
  },
  snow: {
    dark: 'bg-gradient-to-b from-sky-900/20 via-transparent to-slate-100/6',
    light: 'bg-gradient-to-b from-sky-100/35 via-transparent to-white/25',
  },
  windy: {
    dark: 'bg-gradient-to-r from-cyan-950/20 via-transparent to-sky-950/20',
    light: 'bg-gradient-to-r from-sky-200/20 via-transparent to-slate-200/20',
  },
  night: {
    dark: 'bg-gradient-to-bl from-indigo-900/24 via-slate-950/15 to-transparent',
    light: 'bg-gradient-to-bl from-indigo-300/22 via-sky-200/10 to-transparent',
  },
};

function drawCloudCluster(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  color: string
) {
  const grad = ctx.createRadialGradient(x, y, width * 0.08, x, y, width * 0.55);
  grad.addColorStop(0, color);
  grad.addColorStop(1, 'rgba(148, 163, 184, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(x, y, width * 0.5, height * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.ellipse(x - width * 0.24, y + height * 0.14, width * 0.3, height * 0.38, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.ellipse(x + width * 0.22, y + height * 0.12, width * 0.32, height * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function WeatherPrecipitationOverlay({
  mode,
  theme,
  windKmh = 8,
}: WeatherPrecipitationOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!mode) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let rafId = 0;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const isDark = theme === 'dark';
    const windBias = Math.min(Math.max(windKmh, 0), 42) / 14;
    const isMobile = width < 640;

    // Rain / Storm drops
    const rainCount = mode === 'storm' ? (isMobile ? 110 : 200) : mode === 'rain' ? (isMobile ? 75 : 135) : 0;
    const drops: RainDrop[] = Array.from({ length: rainCount }, () => {
      const depth = 0.35 + Math.random() * 0.65;
      const isStorm = mode === 'storm';
      return {
        x: Math.random() * (width + 200) - 100,
        y: Math.random() * height,
        len: (isStorm ? 18 : 12) + depth * (isStorm ? 28 : 22),
        speed: (isStorm ? 13 : 9) + depth * (isStorm ? 15 : 12),
        width: (isStorm ? 0.9 : 0.7) + depth * (isStorm ? 1.3 : 1.1),
        opacity: isDark ? 0.14 + depth * 0.32 : 0.16 + depth * 0.28,
        depth,
      };
    });
    const splashes: RainSplash[] = [];

    // Snow flakes
    const snowCount = mode === 'snow' ? (isMobile ? 55 : 95) : 0;
    const flakes: SnowFlake[] = Array.from({ length: snowCount }, () => {
      const depth = 0.3 + Math.random() * 0.7;
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        radius: 1.1 + depth * 3.1,
        speedY: 0.55 + depth * 1.65,
        driftAmp: 0.35 + depth * 0.9,
        driftFreq: 0.008 + Math.random() * 0.012,
        phase: Math.random() * Math.PI * 2,
        opacity: isDark ? 0.26 + depth * 0.52 : 0.32 + depth * 0.45,
        depth,
      };
    });

    // Clouds (partly-cloudy, cloudy, storm)
    const cloudCount =
      mode === 'partly-cloudy' ? (isMobile ? 4 : 6) : mode === 'cloudy' ? (isMobile ? 6 : 9) : mode === 'storm' ? 6 : 0;
    const clouds: CloudPuff[] = Array.from({ length: cloudCount }, (_, idx) => {
      const w = (isMobile ? 220 : 320) + Math.random() * (mode === 'cloudy' ? 260 : 180);
      return {
        x: (idx / Math.max(1, cloudCount)) * (width + w) - w * 0.5,
        y: 25 + Math.random() * (mode === 'cloudy' ? height * 0.34 : height * 0.24),
        width: w,
        height: 90 + Math.random() * 110,
        speed: 0.18 + Math.random() * 0.34 + windBias * 0.12,
        opacity:
          mode === 'storm'
            ? isDark
              ? 0.26 + Math.random() * 0.14
              : 0.28 + Math.random() * 0.16
            : mode === 'cloudy'
              ? isDark
                ? 0.16 + Math.random() * 0.12
                : 0.26 + Math.random() * 0.18
              : isDark
                ? 0.12 + Math.random() * 0.1
                : 0.26 + Math.random() * 0.18,
      };
    });

    // Fog bands
    const fogBands: FogBand[] =
      mode === 'fog'
        ? Array.from({ length: isMobile ? 5 : 7 }, (_, i) => ({
            x: Math.random() * width,
            yRatio: 0.18 + (i / (isMobile ? 5 : 7)) * 0.78,
            widthRatio: 0.7 + Math.random() * 0.65,
            height: 110 + Math.random() * 120,
            speed: (i % 2 === 0 ? 1 : -1) * (0.22 + Math.random() * 0.32),
            opacity: isDark ? 0.12 + Math.random() * 0.11 : 0.2 + Math.random() * 0.15,
            phase: Math.random() * Math.PI * 2,
          }))
        : [];

    // Clear sky sunlit dust motes
    const motes: SunMote[] =
      mode === 'clear' || mode === 'partly-cloudy'
        ? Array.from({ length: mode === 'clear' ? (isMobile ? 22 : 36) : 14 }, () => ({
            x: Math.random() * width,
            y: Math.random() * height,
            radius: 1 + Math.random() * 2.4,
            vx: 0.12 + Math.random() * 0.28,
            vy: -0.1 + Math.random() * 0.22,
            phase: Math.random() * Math.PI * 2,
            opacity: isDark ? 0.2 + Math.random() * 0.38 : 0.26 + Math.random() * 0.4,
          }))
        : [];

    // Wind streaks + fast specks
    const windStreaks: WindStreak[] =
      mode === 'windy'
        ? Array.from({ length: isMobile ? 16 : 26 }, () => ({
            x: Math.random() * width,
            y: Math.random() * height,
            len: 90 + Math.random() * 190,
            speed: 7 + Math.random() * 8 + windBias * 2,
            amp: 8 + Math.random() * 16,
            phase: Math.random() * Math.PI * 2,
            opacity: isDark ? 0.1 + Math.random() * 0.2 : 0.14 + Math.random() * 0.2,
            width: 0.8 + Math.random() * 1.4,
          }))
        : [];

    const windSpecks: SunMote[] =
      mode === 'windy'
        ? Array.from({ length: isMobile ? 26 : 45 }, () => ({
            x: Math.random() * width,
            y: Math.random() * height,
            radius: 0.9 + Math.random() * 1.8,
            vx: 4.5 + Math.random() * 5.5 + windBias * 1.4,
            vy: -0.4 + Math.random() * 1.1,
            phase: Math.random() * Math.PI * 2,
            opacity: isDark ? 0.22 + Math.random() * 0.35 : 0.2 + Math.random() * 0.3,
          }))
        : [];

    // Night stars & shooting star
    const stars: StarDot[] =
      mode === 'night'
        ? Array.from({ length: isMobile ? 48 : 85 }, () => ({
            x: Math.random() * width,
            y: Math.random() * height * 0.65,
            radius: 0.6 + Math.random() * 1.7,
            phase: Math.random() * Math.PI * 2,
            speed: 0.02 + Math.random() * 0.045,
            baseAlpha: isDark ? 0.28 + Math.random() * 0.58 : 0.22 + Math.random() * 0.34,
          }))
        : [];

    let shootingStar: ShootingStar | null = null;
    let nextMeteorAt = 240 + Math.random() * 320;

    // Storm lightning state
    let flashAlpha = 0;
    let bolt: LightningBolt | null = null;
    let nextLightningAt = 160 + Math.random() * 240;

    const triggerLightning = () => {
      const startX = width * (0.18 + Math.random() * 0.64);
      const pts: { x: number; y: number }[] = [{ x: startX, y: 0 }];
      let cx = startX;
      let cy = 0;
      const segments = 7 + Math.floor(Math.random() * 4);
      for (let s = 0; s < segments; s += 1) {
        cx += (Math.random() - 0.5) * 65;
        cy += height * (0.06 + Math.random() * 0.05);
        pts.push({ x: cx, y: cy });
      }
      bolt = { points: pts, alpha: isDark ? 0.72 : 0.55 };
      flashAlpha = isDark ? 0.28 : 0.22;
      nextLightningAt = 220 + Math.random() * 360;
    };

    let lastTime = performance.now();
    let elapsed = 0;

    const drawFrame = (dt: number) => {
      ctx.clearRect(0, 0, width, height);

      // 1. Sun rays + glow for clear / partly-cloudy
      if (mode === 'clear' || mode === 'partly-cloudy') {
        const sunX = width * 0.88;
        const sunY = Math.min(height * 0.14, 120);
        const pulse = 1 + Math.sin(elapsed * 0.015) * 0.06;
        const haloRadius = (mode === 'clear' ? Math.max(width, height) * 0.5 : Math.max(width, height) * 0.34) * pulse;

        const sunGrad = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, haloRadius);
        sunGrad.addColorStop(0, isDark ? 'rgba(255, 198, 108, 0.32)' : 'rgba(251, 191, 36, 0.38)');
        sunGrad.addColorStop(0.35, isDark ? 'rgba(255, 185, 95, 0.11)' : 'rgba(253, 224, 71, 0.14)');
        sunGrad.addColorStop(1, 'rgba(255, 185, 95, 0)');
        ctx.fillStyle = sunGrad;
        ctx.fillRect(0, 0, width, height);

        if (mode === 'clear') {
          ctx.save();
          ctx.translate(sunX, sunY);
          const rayCount = 8;
          const baseAngle = elapsed * 0.0018;
          for (let r = 0; r < rayCount; r += 1) {
            const angle = baseAngle + (r / rayCount) * Math.PI * 2;
            const rayLen = Math.max(width, height) * 0.65;
            const spread = 0.08 + (r % 2) * 0.035;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(Math.cos(angle - spread) * rayLen, Math.sin(angle - spread) * rayLen);
            ctx.lineTo(Math.cos(angle + spread) * rayLen, Math.sin(angle + spread) * rayLen);
            ctx.closePath();
            const rGrad = ctx.createRadialGradient(0, 0, 10, 0, 0, rayLen);
            rGrad.addColorStop(0, isDark ? 'rgba(255, 220, 145, 0.09)' : 'rgba(250, 204, 21, 0.13)');
            rGrad.addColorStop(1, 'rgba(255, 220, 145, 0)');
            ctx.fillStyle = rGrad;
            ctx.fill();
          }
          ctx.restore();
        }

        // Sunlit floating motes
        for (let i = 0; i < motes.length; i += 1) {
          const m = motes[i];
          const twinkle = 0.55 + 0.45 * Math.sin(elapsed * 0.035 + m.phase);
          const a = m.opacity * twinkle;
          ctx.fillStyle = isDark
            ? `rgba(255, 224, 150, ${a.toFixed(3)})`
            : `rgba(217, 119, 6, ${(a * 0.72).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.radius, 0, Math.PI * 2);
          ctx.fill();

          if (!prefersReducedMotion) {
            m.x += m.vx * dt;
            m.y += (m.vy + Math.sin(elapsed * 0.02 + m.phase) * 0.15) * dt;
            if (m.x > width + 8) m.x = -8;
            if (m.y < -8) m.y = height + 8;
            if (m.y > height + 8) m.y = -8;
          }
        }
      }

      // 2. Clouds (partly-cloudy, cloudy, storm)
      if (clouds.length > 0) {
        for (let i = 0; i < clouds.length; i += 1) {
          const c = clouds[i];
          const color =
            mode === 'storm'
              ? isDark
                ? `rgba(30, 41, 59, ${c.opacity.toFixed(3)})`
                : `rgba(51, 65, 85, ${c.opacity.toFixed(3)})`
              : isDark
                ? `rgba(148, 163, 184, ${c.opacity.toFixed(3)})`
                : `rgba(255, 255, 255, ${Math.min(0.55, c.opacity + 0.12).toFixed(3)})`;

          drawCloudCluster(ctx, c.x, c.y, c.width, c.height, color);

          if (!prefersReducedMotion) {
            c.x += c.speed * dt;
            if (c.x - c.width * 0.7 > width) {
              c.x = -c.width * 0.7;
            }
          }
        }
      }

      // 3. Fog bands
      if (fogBands.length > 0) {
        for (let i = 0; i < fogBands.length; i += 1) {
          const b = fogBands[i];
          const bw = width * b.widthRatio;
          const by = height * b.yRatio + Math.sin(elapsed * 0.008 + b.phase) * 14;
          const grad = ctx.createRadialGradient(b.x, by, bw * 0.05, b.x, by, bw * 0.52);
          const alpha = b.opacity;
          grad.addColorStop(
            0,
            isDark
              ? `rgba(203, 213, 225, ${alpha.toFixed(3)})`
              : `rgba(148, 163, 184, ${(alpha * 0.85).toFixed(3)})`
          );
          grad.addColorStop(1, 'rgba(148, 163, 184, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.ellipse(b.x, by, bw * 0.5, b.height, 0, 0, Math.PI * 2);
          ctx.fill();

          if (!prefersReducedMotion) {
            b.x += b.speed * dt;
            if (b.speed > 0 && b.x - bw * 0.5 > width) b.x = -bw * 0.45;
            if (b.speed < 0 && b.x + bw * 0.5 < 0) b.x = width + bw * 0.45;
          }
        }
      }

      // 4. Rain & Storm drops + splashes
      if (mode === 'rain' || mode === 'storm') {
        const slopeX = (mode === 'storm' ? 0.24 : 0.12) + windBias * 0.16;
        ctx.lineCap = 'round';

        for (let i = 0; i < drops.length; i += 1) {
          const d = drops[i];
          const dx = d.len * slopeX;
          const dy = d.len;

          ctx.strokeStyle =
            mode === 'storm'
              ? isDark
                ? `rgba(186, 230, 253, ${d.opacity.toFixed(3)})`
                : `rgba(3, 105, 161, ${d.opacity.toFixed(3)})`
              : isDark
                ? `rgba(142, 213, 255, ${d.opacity.toFixed(3)})`
                : `rgba(2, 132, 199, ${d.opacity.toFixed(3)})`;
          ctx.lineWidth = d.width;
          ctx.beginPath();
          ctx.moveTo(d.x, d.y);
          ctx.lineTo(d.x + dx, d.y + dy);
          ctx.stroke();

          if (!prefersReducedMotion) {
            d.x += d.speed * slopeX * dt * 1.4;
            d.y += d.speed * dt * 1.4;

            if (d.y > height - 8) {
              if (splashes.length < 34 && Math.random() < 0.24 && d.depth > 0.62) {
                splashes.push({
                  x: d.x,
                  y: height - 4 - Math.random() * 14,
                  radius: 1,
                  maxRadius: 6 + Math.random() * 8,
                  alpha: isDark ? 0.42 : 0.34,
                });
              }
              d.y = -d.len - Math.random() * 90;
              d.x = Math.random() * (width + 200) - 100;
            }
          }
        }

        for (let i = splashes.length - 1; i >= 0; i -= 1) {
          const s = splashes[i];
          ctx.strokeStyle = isDark
            ? `rgba(186, 230, 253, ${s.alpha.toFixed(3)})`
            : `rgba(3, 105, 161, ${s.alpha.toFixed(3)})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.ellipse(s.x, s.y, s.radius * 1.8, s.radius * 0.45, 0, 0, Math.PI * 2);
          ctx.stroke();

          if (!prefersReducedMotion) {
            s.radius += 0.35 * dt;
            s.alpha -= 0.024 * dt;
            if (s.alpha <= 0 || s.radius >= s.maxRadius) {
              splashes.splice(i, 1);
            }
          }
        }

        // Lightning flash & bolt on storm
        if (mode === 'storm' && !prefersReducedMotion) {
          nextLightningAt -= dt;
          if (nextLightningAt <= 0) {
            triggerLightning();
          }
        }
        if (flashAlpha > 0.01) {
          ctx.fillStyle = `rgba(224, 242, 254, ${flashAlpha.toFixed(3)})`;
          ctx.fillRect(0, 0, width, height);
          flashAlpha *= Math.pow(0.84, dt);
        }
        if (bolt && bolt.alpha > 0.02) {
          ctx.save();
          ctx.strokeStyle = `rgba(254, 249, 195, ${bolt.alpha.toFixed(3)})`;
          ctx.shadowColor = '#93C5FD';
          ctx.shadowBlur = 16;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          bolt.points.forEach((p, idx) => {
            if (idx === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          });
          ctx.stroke();
          ctx.restore();
          bolt.alpha *= Math.pow(0.86, dt);
          if (bolt.alpha <= 0.02) bolt = null;
        }
      }

      // 5. Snow flakes
      if (mode === 'snow') {
        for (let i = 0; i < flakes.length; i += 1) {
          const f = flakes[i];
          if (f.radius > 2.6) {
            const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.radius * 1.9);
            grad.addColorStop(
              0,
              isDark
                ? `rgba(255, 255, 255, ${Math.min(0.85, f.opacity + 0.1).toFixed(3)})`
                : `rgba(255, 255, 255, ${(f.opacity * 0.92).toFixed(3)})`
            );
            grad.addColorStop(1, 'rgba(186, 230, 253, 0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(f.x, f.y, f.radius * 1.9, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = isDark
              ? `rgba(226, 240, 255, ${f.opacity.toFixed(3)})`
              : `rgba(14, 116, 144, ${(f.opacity * 0.52).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
            ctx.fill();
          }

          if (!prefersReducedMotion) {
            const sway = Math.sin(elapsed * f.driftFreq + f.phase) * f.driftAmp;
            f.x += (sway + windBias * 0.35 * f.depth) * dt;
            f.y += f.speedY * dt;
            if (f.y > height + 10) {
              f.y = -10 - Math.random() * 40;
              f.x = Math.random() * width;
            }
            if (f.x > width + 16) f.x = -16;
            if (f.x < -16) f.x = width + 16;
          }
        }
      }

      // 6. Windy streaks & specks
      if (mode === 'windy') {
        ctx.lineCap = 'round';
        for (let i = 0; i < windStreaks.length; i += 1) {
          const w = windStreaks[i];
          const midY = w.y + Math.sin(elapsed * 0.04 + w.phase) * w.amp;
          const grad = ctx.createLinearGradient(w.x, w.y, w.x + w.len, midY);
          const strokeRgb = isDark ? '186, 230, 253' : '2, 132, 199';
          grad.addColorStop(0, `rgba(${strokeRgb}, 0)`);
          grad.addColorStop(0.5, `rgba(${strokeRgb}, ${w.opacity.toFixed(3)})`);
          grad.addColorStop(1, `rgba(${strokeRgb}, 0)`);

          ctx.strokeStyle = grad;
          ctx.lineWidth = w.width;
          ctx.beginPath();
          ctx.moveTo(w.x, w.y);
          ctx.quadraticCurveTo(w.x + w.len * 0.5, midY, w.x + w.len, w.y + Math.cos(elapsed * 0.03 + w.phase) * (w.amp * 0.4));
          ctx.stroke();

          if (!prefersReducedMotion) {
            w.x += w.speed * dt;
            if (w.x > width + 40) {
              w.x = -w.len - Math.random() * 120;
              w.y = Math.random() * height;
            }
          }
        }

        for (let i = 0; i < windSpecks.length; i += 1) {
          const sp = windSpecks[i];
          ctx.fillStyle = isDark
            ? `rgba(226, 232, 240, ${sp.opacity.toFixed(3)})`
            : `rgba(100, 116, 139, ${(sp.opacity * 0.7).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.radius, 0, Math.PI * 2);
          ctx.fill();

          if (!prefersReducedMotion) {
            sp.x += sp.vx * dt;
            sp.y += (sp.vy + Math.sin(elapsed * 0.06 + sp.phase) * 0.7) * dt;
            if (sp.x > width + 12) {
              sp.x = -12;
              sp.y = Math.random() * height;
            }
            if (sp.y < -10) sp.y = height + 10;
            if (sp.y > height + 10) sp.y = -10;
          }
        }
      }

      // 7. Night sky: moonlight halo + twinkling stars + occasional shooting star
      if (mode === 'night') {
        const moonX = width * 0.86;
        const moonY = Math.min(height * 0.14, 118);
        const moonGrad = ctx.createRadialGradient(moonX, moonY, 8, moonX, moonY, Math.max(width, height) * 0.28);
        moonGrad.addColorStop(0, isDark ? 'rgba(186, 230, 253, 0.22)' : 'rgba(99, 102, 241, 0.2)');
        moonGrad.addColorStop(0.45, isDark ? 'rgba(129, 140, 248, 0.07)' : 'rgba(129, 140, 248, 0.08)');
        moonGrad.addColorStop(1, 'rgba(129, 140, 248, 0)');
        ctx.fillStyle = moonGrad;
        ctx.fillRect(0, 0, width, height);

        for (let i = 0; i < stars.length; i += 1) {
          const st = stars[i];
          const twinkle = 0.5 + 0.5 * Math.sin(elapsed * st.speed + st.phase);
          const alpha = st.baseAlpha * twinkle;
          ctx.fillStyle = isDark
            ? `rgba(226, 240, 255, ${alpha.toFixed(3)})`
            : `rgba(67, 56, 202, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(st.x, st.y, st.radius, 0, Math.PI * 2);
          ctx.fill();
        }

        if (!prefersReducedMotion) {
          nextMeteorAt -= dt;
          if (!shootingStar && nextMeteorAt <= 0) {
            shootingStar = {
              x: width * (0.2 + Math.random() * 0.6),
              y: Math.random() * height * 0.25,
              vx: -9 - Math.random() * 5,
              vy: 4 + Math.random() * 3,
              len: 65 + Math.random() * 45,
              alpha: 0.85,
            };
            nextMeteorAt = 320 + Math.random() * 420;
          }
          if (shootingStar) {
            const norm = Math.hypot(shootingStar.vx, shootingStar.vy);
            const tx = shootingStar.x - (shootingStar.vx / norm) * shootingStar.len;
            const ty = shootingStar.y - (shootingStar.vy / norm) * shootingStar.len;
            const sGrad = ctx.createLinearGradient(shootingStar.x, shootingStar.y, tx, ty);
            sGrad.addColorStop(0, `rgba(255, 255, 255, ${shootingStar.alpha.toFixed(3)})`);
            sGrad.addColorStop(1, 'rgba(142, 213, 255, 0)');
            ctx.strokeStyle = sGrad;
            ctx.lineWidth = 1.8;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(shootingStar.x, shootingStar.y);
            ctx.lineTo(tx, ty);
            ctx.stroke();

            shootingStar.x += shootingStar.vx * dt;
            shootingStar.y += shootingStar.vy * dt;
            shootingStar.alpha -= 0.022 * dt;
            if (shootingStar.alpha <= 0 || shootingStar.x < -120 || shootingStar.y > height * 0.75) {
              shootingStar = null;
            }
          }
        }
      }
    };

    if (prefersReducedMotion) {
      drawFrame(1);
    } else {
      const tick = (now: number) => {
        const dt = Math.min(2.5, Math.max(0.5, (now - lastTime) / 16.6667));
        lastTime = now;
        elapsed += dt;
        drawFrame(dt);
        rafId = window.requestAnimationFrame(tick);
      };
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      window.removeEventListener('resize', resize);
      if (rafId) window.cancelAnimationFrame(rafId);
      ctx.clearRect(0, 0, width, height);
    };
  }, [mode, theme, windKmh]);

  if (!mode) return null;

  const gradientClass = isValidAmbientGradient(mode, theme);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-20 overflow-hidden"
    >
      <div className={`absolute inset-0 transition-opacity duration-500 ${gradientClass}`} />
      <canvas ref={canvasRef} className="block w-full h-full" />
    </div>
  );
}

function isValidAmbientGradient(mode: WeatherConditionType, theme: 'dark' | 'light'): string {
  return AMBIENT_GRADIENT[mode]?.[theme] ?? '';
}
