import { useEffect, useRef } from 'react';

interface DotsSphereProps {
  className?: string;
}

interface Point3D {
  x: number;
  y: number;
  z: number;
}

interface Link {
  a: number;
  b: number;
}

// Theme tokens (match tailwind.config.js).
const DARK_THEME_COLORS = {
  gold: [212, 178, 106],
  goldAccent: [226, 200, 140],
  indigo: [127, 139, 232],
  indigoAccent: [154, 164, 240],
  coreInner: 'rgba(127, 139, 232, 0.10)',
  coreMid: 'rgba(212, 178, 106, 0.045)',
  linkBaseAlpha: 0.06,
  linkDepthAlpha: 0.12,
};

const LIGHT_THEME_COLORS = {
  gold: [180, 83, 9],      // amber-700
  goldAccent: [217, 119, 6], // amber-600
  indigo: [67, 56, 202],   // indigo-700
  indigoAccent: [99, 102, 241], // indigo-500
  coreInner: 'rgba(99, 102, 241, 0.10)',
  coreMid: 'rgba(217, 119, 6, 0.07)',
  linkBaseAlpha: 0.14,
  linkDepthAlpha: 0.20,
};

/**
 * A 3D sphere built from dots, rendered on a transparent canvas.
 *
 * Aesthetic pass:
 *  - Constellation links: dots that are neighbours in 3D are joined by faint
 *    lines that fade with on-screen distance, giving the sphere a web-like,
 *    "constellation" structure instead of a flat cloud.
 *  - Twinkle: each dot breathes on its own phase, so the surface shimmers.
 *  - Core glow: a soft radial ember sits at the heart of the sphere.
 *  - Colour grade: warm gold toward the front, cooler indigo at the back,
 *    blended by depth so the sphere reads as lit from the viewer.
 *  - Interaction: dots near the cursor are gently pulled with a damped
 *    spring wobble (overshoot + jello), plus a slight size boost.
 */
const DotsSphere = ({ className }: DotsSphereProps) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const DPR = Math.min(window.devicePixelRatio || 1, 2);
    let width = 0;
    let height = 0;

    // ── Points: Fibonacci lattice on the unit sphere ──
    const COUNT = 250;
    const points: Point3D[] = [];
    for (let i = 0; i < COUNT; i++) {
      const y = 1 - ((i + 0.5) / COUNT) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = i * Math.PI * (3 - Math.sqrt(5));
      points.push({ x: Math.cos(theta) * r, y, z: Math.sin(theta) * r });
    }

    // ── Constellation links: near neighbours in 3D (computed once) ──
    const LINK_RADIUS = 0.3; // unit-sphere distance threshold
    const links: Link[] = [];
    for (let i = 0; i < COUNT; i++) {
      for (let j = i + 1; j < COUNT; j++) {
        const dx = points[i].x - points[j].x;
        const dy = points[i].y - points[j].y;
        const dz = points[i].z - points[j].z;
        if (dx * dx + dy * dy + dz * dz < LINK_RADIUS * LINK_RADIUS) {
          links.push({ a: i, b: j });
        }
      }
    }

    const mouse = { x: -9999, y: -9999 };
    let rotation = 0;
    let tilt = 0.42;
    let raf = 0;
    const t0 = performance.now();

    // Per-dot spring state (jello wobble toward cursor).
    const springs = points.map(() => ({ x: 0, y: 0, vx: 0, vy: 0, s: 0 }));

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      canvas.width = Math.max(1, Math.round(width * DPR));
      canvas.height = Math.max(1, Math.round(height * DPR));
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    };

    const onMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      mouse.x = e.clientX - rect.left;
      mouse.y = e.clientY - rect.top;
    };

    const onLeave = () => {
      mouse.x = -9999;
      mouse.y = -9999;
    };

    const INFLUENCE = 170;
    const PULL = 26;

    const mix = (a: number[], b: number[], t: number) => [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t,
    ];

    const draw = () => {
      raf = requestAnimationFrame(draw);
      const t = (performance.now() - t0) / 1000;

      ctx.clearRect(0, 0, width, height);

      rotation += 0.0032;
      tilt += 0.0006;
      // Gentle breathing of the whole sphere.
      const breathe = 1 + Math.sin(t * 0.6) * 0.02;

      const cosR = Math.cos(rotation);
      const sinR = Math.sin(rotation);
      const cosT = Math.cos(tilt);
      const sinT = Math.sin(tilt);

      const cx = width / 2;
      const cy = height / 2;
      const scale = Math.min(width, height) * 0.40 * breathe;

      const projected: { sx: number; sy: number; depth: number; idx: number }[] = [];

      points.forEach((p, i) => {
        const x1 = p.x * cosR - p.z * sinR;
        const z1 = p.x * sinR + p.z * cosR;
        const y2 = p.y * cosT - z1 * sinT;
        const z2 = p.y * sinT + z1 * cosT;
        projected.push({
          sx: cx + x1 * scale,
          sy: cy + y2 * scale,
          depth: (z2 + 1) / 2,
          idx: i,
        });
      });

      const isLight = document.documentElement.classList.contains('light-theme');
      const palette = isLight ? LIGHT_THEME_COLORS : DARK_THEME_COLORS;

      // ── Core glow (drawn first, beneath everything) ──
      const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, scale * 1.1);
      core.addColorStop(0, palette.coreInner);
      core.addColorStop(0.45, palette.coreMid);
      core.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = core;
      ctx.fillRect(0, 0, width, height);

      // Sort painter's algorithm: back first.
      projected.sort((a, b) => a.depth - b.depth);

      // ── Constellation links ──
      const LINK_MAX = 95; // max on-screen px for a visible link
      for (const { a, b } of links) {
        const pa = projected[a];
        const pb = projected[b];
        const d = Math.hypot(pa.sx - pb.sx, pa.sy - pb.sy);
        if (d > LINK_MAX) continue;

        const depth = (pa.depth + pb.depth) / 2;
        const fade = 1 - d / LINK_MAX;
        const alpha = fade * (palette.linkBaseAlpha + depth * palette.linkDepthAlpha);
        if (alpha <= 0.01) continue;

        const col = mix(palette.indigoAccent, palette.goldAccent, depth);
        ctx.strokeStyle = `rgba(${col[0] | 0}, ${col[1] | 0}, ${col[2] | 0}, ${alpha})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(pa.sx + springs[a].x, pa.sy + springs[a].y);
        ctx.lineTo(pb.sx + springs[b].x, pb.sy + springs[b].y);
        ctx.stroke();
      }

      // ── Dots ──
      for (const pt of projected) {
        let dx = 0;
        let dy = 0;
        let sizeBoost = 0;

        const dMouse = Math.hypot(pt.sx - mouse.x, pt.sy - mouse.y);
        if (dMouse < INFLUENCE) {
          const tt = 1 - dMouse / INFLUENCE;
          const e = tt * tt * (3 - 2 * tt); // smoothstep
          const inv = dMouse || 1;
          dx = ((pt.sx - mouse.x) / inv) * PULL * e;
          dy = ((pt.sy - mouse.y) / inv) * PULL * e;
          sizeBoost = e * 1.5;
        }

        const sp = springs[pt.idx];
        const stiff = 0.16 + (pt.idx % 7) * 0.009;
        const damp = 0.82;

        // Tiny per-dot jitter, amplified near the cursor so the hover
        // feels fizzy and alive rather than purely magnetic.
        const jitter = (sizeBoost > 0.05 ? 1 : 0.25) * 0.5;
        const jx = (Math.sin(t * 6 + pt.idx * 3.1) + Math.sin(t * 11 + pt.idx)) * 0.5;
        const jy = (Math.cos(t * 7 + pt.idx * 1.7) + Math.cos(t * 13 + pt.idx * 2.3)) * 0.5;

        sp.vx += (dx + jx * jitter - sp.x) * stiff;
        sp.vy += (dy + jy * jitter - sp.y) * stiff;
        sp.vx *= damp;
        sp.vy *= damp;
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.s += (sizeBoost - sp.s) * 0.07;

        const x = pt.sx + sp.x;
        const y = pt.sy + sp.y;

        // Twinkle: each dot flickers on its own slow phase.
        const twinkle = 0.82 + 0.18 * Math.sin(t * 1.4 + pt.idx * 1.7);

        const alphaBase = (0.22 + pt.depth * 0.78) * twinkle;
        const r = (1.0 + pt.depth * 1.9) * (1 + sp.s * 0.4);
        const front = pt.depth > 0.55;

        const col = front ? mix(palette.gold, palette.goldAccent, pt.depth) : palette.indigo;

        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${col[0] | 0}, ${col[1] | 0}, ${col[2] | 0}, ${alphaBase})`;
        ctx.fill();

        // Soft halo on the nearest front dots.
        if (front && pt.depth > 0.78) {
          ctx.beginPath();
          ctx.arc(x, y, r * 2.6, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${col[0] | 0}, ${col[1] | 0}, ${col[2] | 0}, ${alphaBase * 0.08})`;
          ctx.fill();
        }
      }
    };

    resize();
    draw();

    const resizeObserver = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => resize())
      : null;
    resizeObserver?.observe(canvas);

    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerleave', onLeave);
    window.addEventListener('resize', resize);

    return () => {
      cancelAnimationFrame(raf);
      resizeObserver?.disconnect();
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
};

export default DotsSphere;
