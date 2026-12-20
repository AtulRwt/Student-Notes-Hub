import { useEffect, useRef } from 'react';

interface DotsSphereProps {
  className?: string;
}

interface Point3D {
  x: number;
  y: number;
  z: number;
}

/**
 * A 3D sphere built from dots, rendered on a transparent canvas.
 * The sphere slowly rotates, and dots near the cursor are gently pulled
 * toward it (with a subtle size boost) for a magnetic "hover pull" feel.
 *
 * Theme-aware: dots use the gold / indigo palette, with depth-based alpha.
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

    // Evenly distributed points on a unit sphere (Fibonacci lattice).
    const COUNT = 230;
    const points: Point3D[] = [];
    for (let i = 0; i < COUNT; i++) {
      const y = 1 - ((i + 0.5) / COUNT) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = i * Math.PI * (3 - Math.sqrt(5));
      points.push({ x: Math.cos(theta) * r, y, z: Math.sin(theta) * r });
    }

    const mouse = { x: -9999, y: -9999 };
    let rotation = 0;
    let tilt = 0.45;
    let raf = 0;

    // Per-dot spring state (position + velocity) driving a damped oscillator,
    // so dots overshoot and wobble organically instead of easing rigidly.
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

    const INFLUENCE = 140;
    const PULL = 16;

    const draw = () => {
      raf = requestAnimationFrame(draw);
      ctx.clearRect(0, 0, width, height);

      rotation += 0.0032;
      tilt += 0.0006;

      const cosR = Math.cos(rotation);
      const sinR = Math.sin(rotation);
      const cosT = Math.cos(tilt);
      const sinT = Math.sin(tilt);

      const cx = width / 2;
      const cy = height / 2;
      const scale = Math.min(width, height) * 0.48;

      const projected: { sx: number; sy: number; depth: number; idx: number }[] = [];

      points.forEach((p, i) => {
        // Rotate around Y, then tilt around X.
        const x1 = p.x * cosR - p.z * sinR;
        const z1 = p.x * sinR + p.z * cosR;
        const y2 = p.y * cosT - z1 * sinT;
        const z2 = p.y * sinT + z1 * cosT;

        projected.push({
          sx: cx + x1 * scale,
          sy: cy + y2 * scale,
          depth: (z2 + 1) / 2, // 0 = far, 1 = near
          idx: i,
        });
      });

      // Painter's algorithm: draw back dots first.
      projected.sort((a, b) => a.depth - b.depth);

      for (const pt of projected) {
        let dx = 0;
        let dy = 0;
        let sizeBoost = 0;

        const dMouse = Math.hypot(pt.sx - mouse.x, pt.sy - mouse.y);
        if (dMouse < INFLUENCE) {
          const t = 1 - dMouse / INFLUENCE;
          const e = t * t * (3 - 2 * t); // smoothstep
          const inv = dMouse || 1;
          dx = ((pt.sx - mouse.x) / inv) * PULL * e;
          dy = ((pt.sy - mouse.y) / inv) * PULL * e;
          sizeBoost = e * 1.6;
        }

        // Underdamped spring toward the cursor target. Each dot rings with
        // its own slightly varied stiffness so the sphere feels wobbly and
        // jelly-like rather than moving as one rigid blob.
        const sp = springs[pt.idx];
        const stiff = 0.08 + (pt.idx % 5) * 0.004;
        const damp = 0.88;

        sp.vx += (dx - sp.x) * stiff;
        sp.vy += (dy - sp.y) * stiff;
        sp.vx *= damp;
        sp.vy *= damp;
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.s += (sizeBoost - sp.s) * 0.07;

        const x = pt.sx + sp.x;
        const y = pt.sy + sp.y;

        const alphaBase = 0.25 + pt.depth * 0.75;
        const r = (1.1 + pt.depth * 1.7) * (1 + sp.s * 0.4);

        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle =
          pt.depth > 0.55
            ? `rgba(212, 178, 106, ${alphaBase})` // gold (front)
            : `rgba(127, 139, 232, ${alphaBase * 0.8})`; // indigo (back)
        ctx.fill();
      }
    };

    resize();
    draw();

    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerleave', onLeave);
    window.addEventListener('resize', resize);

    return () => {
      cancelAnimationFrame(raf);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
};

export default DotsSphere;
