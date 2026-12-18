"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import type { Category, Entry } from "@/lib/data";
import type { Locale } from "@/messages/dictionaries";

export const ORBIT_FOCUS_EVENT = "bureau:orbit-focus";

export function emitOrbitFocus(category: Category | null) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent<Category | null>(ORBIT_FOCUS_EVENT, { detail: category }));
  }
}

const CATEGORY_RGB: Record<Category, [number, number, number]> = {
  habit: [255, 107, 74],
  expense: [79, 209, 235],
  todo: [233, 185, 73],
};

const RING_RADII: Record<Category, number> = {
  habit: 148,
  expense: 226,
  todo: 306,
};

const RING_TILT: Record<Category, { rx: number; rz: number; speed: number }> = {
  habit: { rx: 0.16, rz: -0.11, speed: 0.34 },
  expense: { rx: -0.13, rz: 0.14, speed: -0.24 },
  todo: { rx: 0.09, rz: -0.07, speed: 0.17 },
};

interface Keyframe {
  t: number;
  camX: number;
  camY: number;
  camZ: number;
  pitch: number;
  yaw: number;
  roll: number;
  gateAlpha: number;
  originX: number;
  originY: number;
  mobileOriginY: number;
}

const KEYFRAMES: Keyframe[] = [
  { t: 0.0, camX: 0, camY: 0, camZ: -425, pitch: 0.56, yaw: 0.46, roll: -0.1, gateAlpha: 0.36, originX: 0.63, originY: 0.45, mobileOriginY: 0.29 },
  { t: 0.36, camX: 0, camY: 0, camZ: -188, pitch: 0.12, yaw: 1.32, roll: 0.06, gateAlpha: 1.0, originX: 0.5, originY: 0.48, mobileOriginY: 0.44 },
  { t: 0.68, camX: 70, camY: -28, camZ: -415, pitch: 0.66, yaw: 2.34, roll: 0.1, gateAlpha: 0.38, originX: 0.54, originY: 0.5, mobileOriginY: 0.48 },
  { t: 1.0, camX: 0, camY: 0, camZ: -555, pitch: 1.24, yaw: 3.25, roll: 0.0, gateAlpha: 0.28, originX: 0.5, originY: 0.5, mobileOriginY: 0.5 },
];

interface OrbitalNode {
  id: number;
  label: string;
  category: Category;
  angle: number;
  yOffset: number;
  size: number;
}

interface StreamParticle {
  seed: number;
  x: number;
  y: number;
  zOffset: number;
  accepted: boolean;
  category: Category;
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function smoothstep(t: number) {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function sampleCamera(progress: number, isMobile: boolean): Omit<Keyframe, "t"> {
  const p = Math.max(0, Math.min(1, progress));
  let i = 0;
  while (i < KEYFRAMES.length - 2 && p > KEYFRAMES[i + 1].t) i++;
  const a = KEYFRAMES[i];
  const b = KEYFRAMES[i + 1];
  const local = smoothstep((p - a.t) / Math.max(0.0001, b.t - a.t));
  const mobileScaleX = isMobile ? 0.2 : 1;
  const mobileBackZ = isMobile ? -135 : 0;
  return {
    camX: lerp(a.camX, b.camX, local) * mobileScaleX,
    camY: lerp(a.camY, b.camY, local),
    camZ: lerp(a.camZ, b.camZ, local) + mobileBackZ,
    pitch: lerp(a.pitch, b.pitch, local),
    yaw: lerp(a.yaw, b.yaw, local),
    roll: lerp(a.roll, b.roll, local),
    gateAlpha: lerp(a.gateAlpha, b.gateAlpha, local),
    originX: isMobile ? 0.5 : lerp(a.originX, b.originX, local),
    originY: isMobile ? lerp(a.mobileOriginY, b.mobileOriginY, local) : lerp(a.originY, b.originY, local),
    mobileOriginY: lerp(a.mobileOriginY, b.mobileOriginY, local),
  };
}

function rotatePoint(
  x: number,
  y: number,
  z: number,
  pitch: number,
  yaw: number,
  roll: number,
): [number, number, number] {
  // Yaw around Y
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const x1 = x * cy + z * sy;
  const z1 = -x * sy + z * cy;

  // Pitch around X
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const y2 = y * cp - z1 * sp;
  const z2 = y * sp + z1 * cp;

  // Roll around Z
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);
  const x3 = x1 * cr - y2 * sr;
  const y3 = x1 * sr + y2 * cr;

  return [x3, y3, z2];
}

function buildNodes(rows: Entry[]): OrbitalNode[] {
  const cats: Category[] = ["habit", "expense", "todo"];
  const fallbackNames: Record<Category, string[]> = {
    habit: ["streak-forge", "daily-ritual", "habit-pulse", "atomic-loop", "zen-streak", "routine-os"],
    expense: ["pocket-ledger", "spend-radar", "budget-flow", "coin-trail", "split-vault", "fin-pulse"],
    todo: ["task-matrix", "focus-queue", "zero-inbox", "check-craft", "day-planner", "next-action"],
  };

  const nodes: OrbitalNode[] = [];
  const targetTotal = 42;

  for (let i = 0; i < targetTotal; i++) {
    const row = rows[i];
    const category = row ? row.category : cats[i % 3];
    const names = fallbackNames[category];
    const label = row ? row.full_name : `github/${names[Math.floor(i / 3) % names.length]}`;
    const angle = (i / targetTotal) * Math.PI * 2 + ((i % 7) * 0.21);
    const yOffset = ((i % 5) - 2) * 5.5;
    const size = row ? 3.8 : 2.6;
    nodes.push({ id: i, label, category, angle, yOffset, size });
  }
  return nodes;
}

function buildStream(): StreamParticle[] {
  const cats: Category[] = ["habit", "expense", "todo"];
  return Array.from({ length: 28 }, (_, i) => {
    const theta = i * 2.39996;
    const rad = 18 + (i % 6) * 11;
    return {
      seed: i,
      x: Math.cos(theta) * rad,
      y: Math.sin(theta) * rad,
      zOffset: i / 28,
      accepted: i % 5 !== 0,
      category: cats[i % 3],
    };
  });
}

function buildDust() {
  return Array.from({ length: 110 }, (_, i) => {
    const a = i * 1.6180339 * Math.PI * 2;
    const r = 160 + ((i * 37) % 380);
    const y = ((i * 53) % 440) - 220;
    return {
      x: Math.cos(a) * r,
      y,
      z: Math.sin(a) * r,
      alpha: 0.14 + ((i % 5) * 0.06),
    };
  });
}

const STREAM_PARTICLES = buildStream();
const SPACE_DUST = buildDust();

export interface ChapterItem {
  id: string;
  code: string;
  label: string;
}

export function OrbitalStage({
  rows,
  initialCategory = null,
  showHud = false,
  chapters = [],
  lockedLabel = "NODE",
  categoriesMap,
}: {
  rows: Entry[];
  locale?: Locale;
  initialCategory?: Category | null;
  showHud?: boolean;
  chapters?: ChapterItem[];
  lockedLabel?: string;
  categoriesMap: Record<Category, string>;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const focusRef = useRef<Category | null>(initialCategory);
  const [activeChapter, setActiveChapter] = useState(0);
  const [altitudeZ, setAltitudeZ] = useState(-525);

  useEffect(() => {
    focusRef.current = initialCategory;
  }, [initialCategory]);

  useEffect(() => {
    function onFocus(e: Event) {
      const custom = e as CustomEvent<Category | null>;
      focusRef.current = custom.detail ?? null;
    }
    window.addEventListener(ORBIT_FOCUS_EVENT, onFocus);
    return () => window.removeEventListener(ORBIT_FOCUS_EVENT, onFocus);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const nodes = buildNodes(rows);
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(2, window.devicePixelRatio || 1);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    };
    resize();

    let targetScroll = 0;
    let smoothScroll = 0;
    let targetPtrX = 0;
    let targetPtrY = 0;
    let smoothPtrX = 0;
    let smoothPtrY = 0;
    let mouseScreenX = -9999;
    let mouseScreenY = -9999;
    let pointerActive = false;

    const updateScroll = () => {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      targetScroll = Math.max(0, Math.min(1, window.scrollY / maxScroll));
    };
    updateScroll();

    const onPointerMove = (e: PointerEvent) => {
      mouseScreenX = e.clientX;
      mouseScreenY = e.clientY;
      pointerActive = true;
      targetPtrX = (e.clientX / Math.max(1, width)) * 2 - 1;
      targetPtrY = (e.clientY / Math.max(1, height)) * 2 - 1;
    };

    const onPointerLeave = () => {
      pointerActive = false;
      targetPtrX = 0;
      targetPtrY = 0;
    };

    window.addEventListener("resize", resize, { passive: true });
    window.addEventListener("scroll", updateScroll, { passive: true });
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerleave", onPointerLeave, { passive: true });

    let raf = 0;
    const startTime = performance.now();
    let lastHudChapter = -1;
    let lastHudZ = -525;

    const renderFrame = (now: number) => {
      const elapsed = reducedMotion ? 2.4 : (now - startTime) * 0.001;
      smoothScroll = reducedMotion ? targetScroll : lerp(smoothScroll, targetScroll, 0.075);
      smoothPtrX = reducedMotion ? 0 : lerp(smoothPtrX, targetPtrX, 0.06);
      smoothPtrY = reducedMotion ? 0 : lerp(smoothPtrY, targetPtrY, 0.06);

      const isMobile = width < 760;
      const cam = sampleCamera(smoothScroll, isMobile);
      const yaw = cam.yaw + elapsed * 0.085 + smoothPtrX * 0.16;
      const pitch = cam.pitch + smoothPtrY * 0.12;
      const roll = cam.roll - smoothPtrX * 0.04;

      if (showHud) {
        const chap = smoothScroll < 0.24 ? 0 : smoothScroll < 0.54 ? 1 : smoothScroll < 0.8 ? 2 : 3;
        const roundedZ = Math.round(cam.camZ);
        if (chap !== lastHudChapter) {
          lastHudChapter = chap;
          setActiveChapter(chap);
        }
        if (Math.abs(roundedZ - lastHudZ) >= 6) {
          lastHudZ = roundedZ;
          setAltitudeZ(roundedZ);
        }
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const cx = width * (showHud ? cam.originX : 0.5);
      const cy = height * (showHud ? cam.originY : 0.46);
      const fov = Math.min(width, height) * (isMobile ? 0.82 : 0.8);

      const project = (wx: number, wy: number, wz: number): [number, number, number, number] | null => {
        const [rx, ry, rz] = rotatePoint(wx, wy, wz, pitch, yaw, roll);
        const cz = rz - cam.camZ;
        if (cz < 28) return null;
        const scale = fov / cz;
        return [cx + (rx - cam.camX) * scale, cy + (ry - cam.camY) * scale, scale, cz];
      };

      // Subtle atmospheric core nebula glow
      const coreProj = project(0, 0, 0);
      if (coreProj) {
        const [gx, gy, gScale] = coreProj;
        const gradRadius = Math.max(160, Math.min(640, 340 * gScale));
        const glow = ctx.createRadialGradient(gx, gy, 0, gx, gy, gradRadius);
        glow.addColorStop(0, "rgba(255, 83, 56, 0.19)");
        glow.addColorStop(0.38, "rgba(79, 209, 235, 0.11)");
        glow.addColorStop(0.72, "rgba(233, 185, 73, 0.045)");
        glow.addColorStop(1, "rgba(6, 7, 10, 0)");
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, width, height);

        // Central 3D AI Core Pulse Sphere
        const coreR = Math.max(8, Math.min(34, 18 * gScale));
        const coreHalo = ctx.createRadialGradient(gx, gy, 0, gx, gy, coreR * 2.8);
        coreHalo.addColorStop(0, "rgba(255, 255, 255, 0.85)");
        coreHalo.addColorStop(0.3, "rgba(255, 83, 56, 0.55)");
        coreHalo.addColorStop(1, "rgba(255, 83, 56, 0)");
        ctx.fillStyle = coreHalo;
        ctx.beginPath();
        ctx.arc(gx, gy, coreR * 2.8, 0, Math.PI * 2);
        ctx.fill();
      }

      // 1. Deep-space telemetry dust (gives vivid velocity feel during scroll fly-through)
      for (const d of SPACE_DUST) {
        const p = project(d.x, d.y, d.z);
        if (!p) continue;
        const [sx, sy, sc, cz] = p;
        if (sx < -20 || sx > width + 20 || sy < -20 || sy > height + 20) continue;
        const depthFade = Math.max(0.05, Math.min(1, 520 / cz));
        ctx.fillStyle = `rgba(210, 220, 240, ${(d.alpha * depthFade).toFixed(3)})`;
        const r = Math.max(0.7, Math.min(2.2, sc * 1.15));
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }

      const activeFocus = focusRef.current;

      // 2. Three 3D Tilted Orbital Rings
      const categories: Category[] = ["habit", "expense", "todo"];
      for (const cat of categories) {
        const [r, g, b] = CATEGORY_RGB[cat];
        const radius = RING_RADII[cat];
        const tilt = RING_TILT[cat];
        const isDimmed = activeFocus !== null && activeFocus !== cat;
        const isHighlighted = activeFocus === cat;
        const baseAlpha = isDimmed ? 0.1 : isHighlighted ? 0.68 : 0.36;

        const segments = 84;
        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${baseAlpha})`;
        ctx.lineWidth = isHighlighted ? 2.1 : 1.3;
        ctx.beginPath();
        let penDown = false;
        for (let s = 0; s <= segments; s++) {
          const a = (s / segments) * Math.PI * 2;
          const lx = Math.cos(a) * radius;
          const lz = Math.sin(a) * radius;
          const [wx, wy, wz] = rotatePoint(lx, 0, lz, tilt.rx, 0, tilt.rz);
          const pt = project(wx, wy, wz);
          if (!pt) {
            penDown = false;
            continue;
          }
          if (!penDown) {
            ctx.moveTo(pt[0], pt[1]);
            penDown = true;
          } else {
            ctx.lineTo(pt[0], pt[1]);
          }
        }
        ctx.stroke();

        // Traveling energy arc along each ring
        if (!isDimmed) {
          const head = elapsed * tilt.speed * 1.8;
          ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${isHighlighted ? 0.92 : 0.62})`;
          ctx.lineWidth = isHighlighted ? 2.6 : 1.8;
          ctx.beginPath();
          let arcDown = false;
          for (let s = 0; s <= 14; s++) {
            const a = head + (s / 14) * 0.55;
            const lx = Math.cos(a) * radius;
            const lz = Math.sin(a) * radius;
            const [wx, wy, wz] = rotatePoint(lx, 0, lz, tilt.rx, 0, tilt.rz);
            const pt = project(wx, wy, wz);
            if (!pt) {
              arcDown = false;
              continue;
            }
            if (!arcDown) {
              ctx.moveTo(pt[0], pt[1]);
              arcDown = true;
            } else {
              ctx.lineTo(pt[0], pt[1]);
            }
          }
          ctx.stroke();
        }
      }

      // 3. 3D Octagonal AI Sorting Gate Frames (prominent during Chapter 02 fly-through!)
      const gateFrames = [
        { z: -92, r: 74, alpha: 0.55 * cam.gateAlpha, color: "255, 83, 56" },
        { z: 0, r: 56, alpha: 0.85 * cam.gateAlpha, color: "79, 209, 235" },
        { z: 88, r: 74, alpha: 0.5 * cam.gateAlpha, color: "52, 211, 153" },
      ];
      for (const gf of gateFrames) {
        if (gf.alpha < 0.05) continue;
        ctx.strokeStyle = `rgba(${gf.color}, ${gf.alpha.toFixed(3)})`;
        ctx.lineWidth = 1.15;
        ctx.beginPath();
        let down = false;
        for (let k = 0; k <= 8; k++) {
          const a = (k / 8) * Math.PI * 2 + elapsed * 0.22 * (gf.z === 0 ? -1 : 1);
          const gx = Math.cos(a) * gf.r;
          const gy = Math.sin(a) * gf.r;
          const pt = project(gx, gy, gf.z);
          if (!pt) {
            down = false;
            continue;
          }
          if (!down) {
            ctx.moveTo(pt[0], pt[1]);
            down = true;
          } else {
            ctx.lineTo(pt[0], pt[1]);
          }
        }
        ctx.stroke();
      }

      // Intake Z-stream candidate particles flying through the AI Gate
      if (cam.gateAlpha > 0.18) {
        for (const sp of STREAM_PARTICLES) {
          const cycle = (sp.zOffset + elapsed * 0.24) % 1;
          const wz = -220 + cycle * 360;
          const pastGate = wz > 0;
          const deflect = !sp.accepted && pastGate ? (wz / 140) * 2.4 : 1;
          const wx = sp.x * deflect;
          const wy = sp.y * deflect;
          const pt = project(wx, wy, wz);
          if (!pt) continue;
          const [sx, sy, sc] = pt;
          const rgb = !pastGate
            ? [220, 228, 242]
            : sp.accepted
              ? CATEGORY_RGB[sp.category]
              : [255, 83, 56];
          const alpha = Math.sin(cycle * Math.PI) * cam.gateAlpha * 0.85;
          ctx.fillStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, Math.max(1.1, Math.min(3.6, sc * 1.9)), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 4. Project & depth-sort real Repository 3D Nodes
      interface ProjectedNode {
        node: OrbitalNode;
        sx: number;
        sy: number;
        scale: number;
        cz: number;
      }
      const projectedNodes: ProjectedNode[] = [];
      for (const node of nodes) {
        const radius = RING_RADII[node.category];
        const tilt = RING_TILT[node.category];
        const speedBoost = activeFocus === node.category ? 1.55 : 1;
        const a = node.angle + elapsed * tilt.speed * speedBoost;
        const lx = Math.cos(a) * radius;
        const lz = Math.sin(a) * radius;
        const [wx, wy, wz] = rotatePoint(lx, node.yOffset, lz, tilt.rx, 0, tilt.rz);
        const pt = project(wx, wy, wz);
        if (!pt) continue;
        projectedNodes.push({ node, sx: pt[0], sy: pt[1], scale: pt[2], cz: pt[3] });
      }

      projectedNodes.sort((a, b) => b.cz - a.cz);

      // Find locked node (cursor hover OR calm auto-cycled specimen)
      let locked: ProjectedNode | null = null;
      if (pointerActive) {
        let bestDist = 115;
        for (const pn of projectedNodes) {
          if (activeFocus && pn.node.category !== activeFocus) continue;
          const dist = Math.hypot(pn.sx - mouseScreenX, pn.sy - mouseScreenY);
          if (dist < bestDist) {
            bestDist = dist;
            locked = pn;
          }
        }
      }
      if (!locked && projectedNodes.length > 0) {
        const candidates = activeFocus
          ? projectedNodes.filter((p) => p.node.category === activeFocus)
          : projectedNodes;
        if (candidates.length > 0) {
          const featuredIdx = Math.floor(elapsed * 0.28) % Math.max(1, Math.min(8, candidates.length));
          const frontSlice = [...candidates].sort((a, b) => a.cz - b.cz);
          const minX = isMobile ? 28 : width * 0.48;
          const maxX = isMobile ? width - 175 : width - 220;
          const maxY = isMobile ? height * 0.42 : height - 130;
          const picked = frontSlice.find(
            (c, idx) =>
              idx >= (featuredIdx % Math.min(4, frontSlice.length)) &&
              c.sx > minX &&
              c.sx < maxX &&
              c.sy > 96 &&
              c.sy < maxY,
          );
          if (picked) locked = picked;
        }
      }

      // Connect nearby same-category nodes with fine constellation filaments
      for (let i = 0; i < projectedNodes.length; i++) {
        const a = projectedNodes[i];
        if (activeFocus && a.node.category !== activeFocus) continue;
        for (let j = i + 1; j < projectedNodes.length; j++) {
          const b = projectedNodes[j];
          if (a.node.category !== b.node.category) continue;
          const dist = Math.hypot(a.sx - b.sx, a.sy - b.sy);
          if (dist < 105) {
            const [cr, cg, cb] = CATEGORY_RGB[a.node.category];
            const lineAlpha = (1 - dist / 105) * 0.22;
            ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${lineAlpha.toFixed(3)})`;
            ctx.lineWidth = 0.85;
            ctx.beginPath();
            ctx.moveTo(a.sx, a.sy);
            ctx.lineTo(b.sx, b.sy);
            ctx.stroke();
          }
        }
      }

      // Draw nodes with radial bloom
      for (const pn of projectedNodes) {
        const { node, sx, sy, scale, cz } = pn;
        if (sx < -40 || sx > width + 40 || sy < -40 || sy > height + 40) continue;
        const [r, g, b] = CATEGORY_RGB[node.category];
        const isDimmed = activeFocus !== null && activeFocus !== node.category;
        const isLocked = locked?.node.id === node.id;
        const depthAlpha = Math.max(0.18, Math.min(1, 560 / cz));
        const alpha = (isDimmed ? 0.14 : 0.88) * depthAlpha;
        const coreR = Math.max(1.5, Math.min(7.5, node.size * scale * (isLocked ? 1.45 : 1)));

        if (!isDimmed) {
          const haloR = coreR * (isLocked ? 4.4 : 2.9);
          const halo = ctx.createRadialGradient(sx, sy, 0, sx, sy, haloR);
          halo.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${(alpha * 0.5).toFixed(3)})`);
          halo.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(sx, sy, haloR, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.fillStyle = isLocked
          ? "#FFFFFF"
          : `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, coreR, 0, Math.PI * 2);
        ctx.fill();
      }

      // 5. AI Microscope Target Lock Reticle
      if (locked) {
        const { sx, sy, node } = locked;
        const [r, g, b] = CATEGORY_RGB[node.category];
        const box = 15;
        const corner = 5;
        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.92)`;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        // 4 corner brackets
        ctx.moveTo(sx - box, sy - box + corner);
        ctx.lineTo(sx - box, sy - box);
        ctx.lineTo(sx - box + corner, sy - box);

        ctx.moveTo(sx + box - corner, sy - box);
        ctx.lineTo(sx + box, sy - box);
        ctx.lineTo(sx + box, sy - box + corner);

        ctx.moveTo(sx - box, sy + box - corner);
        ctx.lineTo(sx - box, sy + box);
        ctx.lineTo(sx - box + corner, sy + box);

        ctx.moveTo(sx + box - corner, sy + box);
        ctx.lineTo(sx + box, sy + box);
        ctx.lineTo(sx + box, sy + box - corner);
        ctx.stroke();

        // Leader line & HUD tag
        const shortRepo = node.label.length > 28 ? node.label.slice(0, 27) + "…" : node.label;
        const catTag = categoriesMap[node.category].toUpperCase();
        ctx.font = "600 10.5px ui-monospace, SFMono-Regular, Menlo, monospace";
        const w1 = ctx.measureText(shortRepo).width;
        const subText = `${lockedLabel} · ${catTag}`;
        const w2 = ctx.measureText(subText).width;
        const pillW = Math.max(w1, w2) + 18;

        const flipLeft = sx + box + 36 + pillW > width - 14 && sx - box - 36 - pillW >= 12;
        const dir = flipLeft ? -1 : 1;
        const lx1 = sx + dir * (box + 4);
        const lx2 = sx + dir * (box + 20);
        const ly2 = sy - 12;
        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.65)`;
        ctx.beginPath();
        ctx.moveTo(lx1, sy - 4);
        ctx.lineTo(lx2, ly2);
        ctx.lineTo(lx2 + dir * 12, ly2);
        ctx.stroke();

        const rawPillX = flipLeft ? lx2 - 12 - pillW : lx2 + 12;
        const pillX = Math.max(12, Math.min(width - pillW - 12, rawPillX));
        const pillY = Math.max(12, Math.min(height - 46, ly2 - 16));

        ctx.fillStyle = "rgba(8, 10, 15, 0.86)";
        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.45)`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(pillX, pillY, pillW, 34, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
        ctx.fillText(subText, pillX + 9, pillY + 13);
        ctx.fillStyle = "#F2F4F8";
        ctx.fillText(shortRepo, pillX + 9, pillY + 26);
      }

      if (!reducedMotion) {
        raf = window.requestAnimationFrame(renderFrame);
      }
    };

    raf = window.requestAnimationFrame(renderFrame);

    const onScrollStatic = () => {
      if (reducedMotion) {
        updateScroll();
        window.requestAnimationFrame(renderFrame);
      }
    };
    window.addEventListener("scroll", onScrollStatic, { passive: true });

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", updateScroll);
      window.removeEventListener("scroll", onScrollStatic);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerleave", onPointerLeave);
    };
  }, [rows, showHud, lockedLabel, categoriesMap]);

  return (
    <>
      <div className="orbital-backdrop" aria-hidden="true">
        <canvas ref={canvasRef} className="orbital-canvas" />
        <div className="orbital-vignette" />
      </div>
      {showHud && chapters.length > 0 && (
        <aside className="flight-hud" aria-label="Scroll chapters">
          <div className="flight-hud-alt">Z {altitudeZ}m</div>
          <ol className="flight-hud-list">
            {chapters.map((ch, idx) => (
              <li key={ch.id} className={idx === activeChapter ? "is-active" : undefined}>
                <a href={`#chapter-${ch.id}`}>
                  <span className="flight-code">{ch.code}</span>
                  <span className="flight-label">{ch.label}</span>
                </a>
              </li>
            ))}
          </ol>
        </aside>
      )}
    </>
  );
}

export function TiltCard({
  children,
  className = "",
  accentColor,
}: {
  children: ReactNode;
  className?: string;
  accentColor?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  function onMove(e: ReactMouseEvent<HTMLDivElement>) {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / Math.max(1, rect.width);
    const py = (e.clientY - rect.top) / Math.max(1, rect.height);
    const rx = (0.5 - py) * 5.5;
    const ry = (px - 0.5) * 5.5;
    el.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
    el.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
    el.style.setProperty("--rx", `${rx.toFixed(2)}deg`);
    el.style.setProperty("--ry", `${ry.toFixed(2)}deg`);
  }

  function onLeave() {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
  }

  const style = accentColor ? ({ "--card-accent": accentColor } as CSSProperties) : undefined;

  return (
    <div
      ref={ref}
      className={`tilt-card ${className}`.trim()}
      style={style}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
    >
      {children}
    </div>
  );
}

export function ScrollReveal({
  children,
  className = "",
  delayMs = 0,
}: {
  children: ReactNode;
  className?: string;
  delayMs?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"ssr" | "pending" | "visible">("ssr");

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.94) {
      return;
    }
    const rafId = window.requestAnimationFrame(() => setState("pending"));
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setState("visible");
          observer.disconnect();
        }
      },
      { threshold: 0.02, rootMargin: "0px 0px 90px 0px" },
    );
    observer.observe(el);
    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, []);

  const revealClass =
    state === "pending" ? "scroll-reveal is-pending" : state === "visible" ? "scroll-reveal is-visible" : "scroll-reveal";

  return (
    <div
      ref={ref}
      className={`${revealClass} ${className}`.trim()}
      style={delayMs ? ({ transitionDelay: `${delayMs}ms` } as CSSProperties) : undefined}
    >
      {children}
    </div>
  );
}
