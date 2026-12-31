import { Fragment } from 'react';
import * as THREE from 'three';
import { RoundedBox } from '@react-three/drei';
import type { FurnitureItem } from '../types';
import { getCatalogItem } from '../data/catalog';
import { clamp } from '../lib/format';

type Vec3 = [number, number, number];

interface BoxProps {
  p: Vec3;
  s: Vec3;
  c: string;
  rough?: number;
  metal?: number;
  rot?: Vec3;
  cast?: boolean;
}

function B({ p, s, c, rough = 0.72, metal = 0, rot, cast = true }: BoxProps) {
  return (
    <mesh position={p} rotation={rot} castShadow={cast} receiveShadow>
      <boxGeometry args={s} />
      <meshStandardMaterial color={c} roughness={rough} metalness={metal} />
    </mesh>
  );
}

function RB({
  p,
  s,
  c,
  rad = 0.04,
  rough = 0.78,
  metal = 0,
  rot,
  cast = true,
}: BoxProps & { rad?: number }) {
  const radius = Math.max(0.004, Math.min(rad, Math.min(s[0], s[1], s[2]) * 0.42));
  return (
    <RoundedBox
      args={s}
      radius={radius}
      smoothness={2}
      position={p}
      rotation={rot}
      castShadow={cast}
      receiveShadow
    >
      <meshStandardMaterial color={c} roughness={rough} metalness={metal} />
    </RoundedBox>
  );
}

function Cyl({
  p,
  rt,
  rb,
  h,
  c,
  seg = 24,
  rough = 0.65,
  metal = 0,
  rot,
  scale,
  cast = true,
}: {
  p: Vec3;
  rt: number;
  rb?: number;
  h: number;
  c: string;
  seg?: number;
  rough?: number;
  metal?: number;
  rot?: Vec3;
  scale?: Vec3;
  cast?: boolean;
}) {
  return (
    <mesh position={p} rotation={rot} scale={scale} castShadow={cast} receiveShadow>
      <cylinderGeometry args={[rt, rb ?? rt, h, seg]} />
      <meshStandardMaterial color={c} roughness={rough} metalness={metal} />
    </mesh>
  );
}

function Ball({
  p,
  r,
  c,
  scale,
  rough = 0.7,
  metal = 0,
  rot,
}: {
  p: Vec3;
  r: number;
  c: string;
  scale?: Vec3;
  rough?: number;
  metal?: number;
  rot?: Vec3;
}) {
  return (
    <mesh position={p} rotation={rot} scale={scale} castShadow receiveShadow>
      <sphereGeometry args={[r, 18, 12]} />
      <meshStandardMaterial color={c} roughness={rough} metalness={metal} />
    </mesh>
  );
}

function Glass({ p, s, opacity = 0.22 }: { p: Vec3; s: Vec3; opacity?: number }) {
  return (
    <mesh position={p}>
      <boxGeometry args={s} />
      <meshPhysicalMaterial
        color="#B9DDE3"
        transparent
        opacity={opacity}
        roughness={0.04}
        metalness={0.08}
        side={THREE.DoubleSide}
        depthWrite={false}
      />
    </mesh>
  );
}

function shade(hex: string, delta: number): string {
  const color = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  color.getHSL(hsl);
  color.setHSL(hsl.h, clamp(hsl.s + (delta < 0 ? 0.03 : -0.02), 0, 1), clamp(hsl.l + delta, 0.04, 0.96));
  return `#${color.getHexString()}`;
}

const STEEL = '#C4CCCE';
const DARK_STEEL = '#7E898B';
const LINEN = '#F5F0E7';
const WOOD = '#9A7653';
const GLASS_TINT = '#B9DDE3';

function legs(w: number, d: number, height: number, thick: number, color: string, inset = 0.06) {
  const x = w / 2 - thick / 2 - inset;
  const z = d / 2 - thick / 2 - inset;
  return (
    <>
      {[-1, 1].map((sx) =>
        [-1, 1].map((sz) => (
          <B key={`${sx}-${sz}`} p={[sx * x, height / 2, sz * z]} s={[thick, height, thick]} c={color} rough={0.55} />
        )),
      )}
    </>
  );
}

function FurnitureShape({ item }: { item: FurnitureItem }) {
  const def = getCatalogItem(item.catalogId);
  const w = item.width / 100;
  const d = item.depth / 100;
  const h = item.height / 100;
  const c = item.color;
  const dark = shade(c, -0.09);
  const deeper = shade(c, -0.17);
  const light = shade(c, 0.08);

  switch (def.model) {
    case 'sofa':
    case 'armchair': {
      const n = w > 1.8 ? 3 : w > 1.3 ? 2 : 1;
      const seatW = (w - 0.28) / n;
      const armW = 0.14;
      return (
        <>
          <RB p={[0, 0.24, 0.03]} s={[w - 0.04, 0.3, d * 0.8]} c={dark} rad={0.07} />
          <RB p={[0, 0.6, -d / 2 + 0.11]} s={[w - 0.06, 0.58, 0.22]} c={c} rad={0.09} />
          {[-1, 1].map((sx) => (
            <RB key={sx} p={[sx * (w / 2 - armW / 2), 0.42, 0.03]} s={[armW, 0.52, d * 0.86]} c={c} rad={0.065} />
          ))}
          {Array.from({ length: n }).map((_, i) => {
            const x = -w / 2 + armW + seatW * (i + 0.5);
            return (
              <Fragment key={i}>
                <RB p={[x, 0.445, 0.13]} s={[seatW - 0.02, 0.17, d * 0.56]} c={light} rad={0.07} />
                <RB p={[x, 0.7, -d / 2 + 0.24]} s={[seatW - 0.03, 0.36, 0.14]} c={light} rad={0.065} rot={[-0.13, 0, 0]} />
              </Fragment>
            );
          })}
          {legs(w - 0.08, d * 0.7, 0.09, 0.045, WOOD, 0.02)}
        </>
      );
    }
    case 'sectional': {
      const mainD = d * 0.56;
      const chaiseW = w * 0.36;
      const mainCz = -d / 2 + mainD / 2;
      const n = 3;
      const seatW = (w - 0.26) / n;
      return (
        <>
          <RB p={[0, 0.24, mainCz]} s={[w - 0.04, 0.3, mainD - 0.04]} c={dark} rad={0.07} />
          <RB p={[w / 2 - chaiseW / 2, 0.24, d / 2 - mainD + 0.05]} s={[chaiseW - 0.03, 0.3, d - mainD + 0.05]} c={dark} rad={0.07} />
          <RB p={[0, 0.6, -d / 2 + 0.11]} s={[w - 0.06, 0.58, 0.22]} c={c} rad={0.09} />
          <RB p={[-w / 2 + 0.07, 0.42, mainCz + 0.02]} s={[0.14, 0.52, mainD * 0.95]} c={c} rad={0.065} />
          <RB p={[w / 2 - 0.07, 0.42, -d / 2 + mainD * 0.55]} s={[0.14, 0.52, mainD * 0.95]} c={c} rad={0.065} />
          {Array.from({ length: n }).map((_, i) => {
            const x = -w / 2 + 0.14 + seatW * (i + 0.5);
            return (
              <Fragment key={i}>
                <RB p={[x, 0.445, mainCz + 0.08]} s={[seatW - 0.02, 0.17, mainD * 0.6]} c={light} rad={0.07} />
                <RB p={[x, 0.7, -d / 2 + 0.24]} s={[seatW - 0.03, 0.36, 0.14]} c={light} rad={0.065} rot={[-0.13, 0, 0]} />
              </Fragment>
            );
          })}
          <RB p={[w / 2 - chaiseW / 2, 0.445, d / 2 - 0.34]} s={[chaiseW - 0.17, 0.17, 0.72]} c={light} rad={0.07} />
          {legs(w - 0.12, 0.3, 0.09, 0.045, WOOD, 0.02)}
        </>
      );
    }
    case 'coffee-table': {
      return (
        <>
          <RB p={[0, h - 0.025, 0]} s={[w, 0.05, d]} c={c} rad={0.025} rough={0.5} />
          <RB p={[0, 0.14, 0]} s={[w * 0.84, 0.03, d * 0.72]} c={dark} rad={0.012} />
          {legs(w - 0.06, d - 0.06, h - 0.05, 0.055, dark, 0.02)}
        </>
      );
    }
    case 'coffee-table-round': {
      const r = Math.min(w, d) / 2;
      return (
        <>
          <Cyl p={[0, h - 0.022, 0]} rt={r} h={0.045} c={c} seg={40} rough={0.48} />
          <Cyl p={[0, (h - 0.045) / 2, 0]} rt={0.07} rb={0.09} h={h - 0.045} c={dark} rough={0.55} />
          <Cyl p={[0, 0.025, 0]} rt={r * 0.5} rb={r * 0.56} h={0.05} c={dark} seg={36} rough={0.55} />
        </>
      );
    }
    case 'media-console': {
      const tvH = Math.min(0.92, Math.max(0.55, h - 0.72));
      const tvW = w * 0.84;
      const consoleH = 0.5;
      const topY = 0.16 + consoleH;
      return (
        <>
          <RB p={[0, 0.16 + consoleH / 2, 0]} s={[w, consoleH, d]} c={c} rad={0.025} rough={0.58} />
          <RB p={[0, topY + 0.018, 0]} s={[w + 0.04, 0.04, d + 0.03]} c={shade(c, 0.06)} rad={0.015} rough={0.46} />
          <B p={[-w * 0.25, 0.33, d / 2 + 0.006]} s={[w * 0.44, 0.3, 0.012]} c={dark} rough={0.55} />
          <B p={[w * 0.25, 0.33, d / 2 + 0.006]} s={[w * 0.44, 0.3, 0.012]} c={dark} rough={0.55} />
          <Cyl p={[-0.06, 0.4, d / 2 + 0.025]} rt={0.016} h={0.14} c="#8B8A82" metal={0.8} rough={0.3} rot={[Math.PI / 2, 0, 0]} />
          <Cyl p={[0.06, 0.4, d / 2 + 0.025]} rt={0.016} h={0.14} c="#8B8A82" metal={0.8} rough={0.3} rot={[Math.PI / 2, 0, 0]} />
          {legs(w - 0.08, d - 0.08, 0.16, 0.045, WOOD, 0.02)}
          {/* TV */}
          <Cyl p={[0, topY + 0.06, -d / 2 + 0.09]} rt={0.035} h={0.11} c="#2D383B" rough={0.4} metal={0.4} />
          <B p={[0, topY + 0.055, -d / 2 + 0.1]} s={[0.34, 0.022, 0.19]} c="#2D383B" rough={0.4} metal={0.4} />
          <B p={[0, topY + 0.07 + tvH / 2, -d / 2 + 0.12]} s={[tvW, tvH, 0.045]} c="#222C2F" rough={0.36} metal={0.35} />
          <B p={[0, topY + 0.07 + tvH / 2, -d / 2 + 0.146]} s={[tvW - 0.05, tvH - 0.05, 0.012]} c="#263A43" rough={0.18} metal={0.3} cast={false} />
        </>
      );
    }
    case 'bookshelf': {
      const shelves = 4;
      const shelfEvery = (h - 0.12) / shelves;
      const bookColors = ['#B86545', '#5E7F8C', '#8B9A8E', '#D9C7A7', '#8FA6B2', '#A9825E', '#E4D7C3'];
      return (
        <>
          <B p={[-w / 2 + 0.02, h / 2, 0]} s={[0.04, h, d]} c={c} rough={0.55} />
          <B p={[w / 2 - 0.02, h / 2, 0]} s={[0.04, h, d]} c={c} rough={0.55} />
          <B p={[0, h / 2, -d / 2 + 0.015]} s={[w - 0.04, h, 0.025]} c={dark} rough={0.65} />
          {Array.from({ length: shelves + 1 }).map((_, i) => (
            <B key={i} p={[0, 0.04 + i * shelfEvery, 0]} s={[w - 0.04, 0.035, d]} c={c} rough={0.55} />
          ))}
          {Array.from({ length: shelves }).map((_, row) => {
            const yBase = 0.058 + row * shelfEvery;
            const books = 5 + (row % 3);
            return (
              <Fragment key={row}>
                {Array.from({ length: books }).map((__, i) => {
                  const bw = 0.025 + ((i * 7 + row * 3) % 5) * 0.006;
                  const bh = shelfEvery * (0.48 + ((i + row) % 4) * 0.08);
                  const bx = -w / 2 + 0.06 + i * 0.052 + (i > 0 ? 0.01 : 0);
                  if (bx + bw > w / 2 - 0.05) return null;
                  return (
                    <B
                      key={i}
                      p={[bx, yBase + bh / 2, 0.02]}
                      s={[bw, bh, d * 0.58]}
                      c={bookColors[(i + row) % bookColors.length]}
                      rough={0.85}
                      cast={false}
                    />
                  );
                })}
              </Fragment>
            );
          })}
        </>
      );
    }
    case 'fireplace': {
      return (
        <>
          <B p={[0, 0.025, 0.04]} s={[w * 0.92, 0.05, d + 0.16]} c="#BEB5A6" rough={0.6} />
          <B p={[0, h / 2, -d * 0.08]} s={[w, h, d * 0.82]} c={c} rough={0.86} />
          <RB p={[0, h - 0.04, -d * 0.02]} s={[w + 0.14, 0.085, d + 0.08]} c={light} rad={0.025} rough={0.6} />
          <B p={[0, 0.08 + (h * 0.56) / 2, d * 0.235]} s={[w * 0.56, h * 0.56, 0.06]} c="#30393A" rough={0.6} />
          <B p={[0, 0.09, d * 0.26]} s={[w * 0.5, 0.03, 0.05]} c="#4A4C49" rough={0.8} cast={false} />
          <Ball p={[-0.1, 0.25, d * 0.27]} r={0.16} c="#F09A4A" scale={[0.75, 1.25, 0.25]} rough={0.6} />
          <Ball p={[0.1, 0.21, d * 0.27]} r={0.13} c="#E8B766" scale={[0.75, 1.05, 0.25]} rough={0.6} />
          <Ball p={[0, 0.3, d * 0.28]} r={0.1} c="#F7D48A" scale={[0.7, 1.4, 0.2]} rough={0.6} />
          <B p={[0, 0.1, d * 0.2]} s={[w * 0.56, 0.03, 0.2]} c="#766B5F" rough={0.9} />
        </>
      );
    }
    case 'builtin-fireplace': {
      const breast = d * 0.72;
      const rows = Math.max(6, Math.round(h / 0.085));
      const brickH = h / rows;
      const mortar = '#D8C7B4';
      const mantelY = Math.min(h * 0.56, 1.42);
      const fireH = Math.min(0.78, h * 0.34);
      const fireW = Math.min(w * 0.52, 0.78);
      const bricks: React.ReactNode[] = [];
      for (let r = 0; r < rows; r += 1) {
        const offset = r % 2 === 0 ? 0 : 1;
        const y = (r + 0.5) * brickH;
        if (y > mantelY - 0.06 && y < mantelY + 0.06) continue;
        const cols = Math.max(3, Math.round(w / 0.24));
        const bw = w / cols;
        for (let i = -1; i <= cols; i += 1) {
          const bx = -w / 2 + (i + 0.5 + offset * 0.5) * bw;
          if (bx < -w / 2 + 0.02 || bx > w / 2 - 0.02) continue;
          const inFirebox = bx > -fireW / 2 - 0.02 && bx < fireW / 2 + 0.02 && y < fireH + 0.16;
          if (inFirebox) continue;
          const tone = (r * 7 + i * 3) % 5;
          const color = tone === 0 ? light : tone === 1 ? dark : tone === 2 ? deeper : c;
          bricks.push(
            <B
              key={`${r}-${i}`}
              p={[bx, y, breast / 2 + 0.014]}
              s={[bw - 0.014, brickH - 0.012, 0.03]}
              c={color}
              rough={0.92}
              cast={false}
            />,
          );
        }
      }
      return (
        <>
          <B p={[0, 0.03, 0.02]} s={[w + 0.08, 0.06, d + 0.12]} c="#B7A897" rough={0.7} />
          <B p={[0, h / 2, -d * 0.13]} s={[w, h, breast]} c={c} rough={0.94} />
          <mesh position={[0, h / 2, breast / 2 + 0.018]} receiveShadow>
            <boxGeometry args={[w - 0.03, h - 0.03, 0.012]} />
            <meshStandardMaterial color={mortar} roughness={0.95} />
          </mesh>
          {bricks}
          <RB p={[0, mantelY, d * 0.24]} s={[w + 0.14, 0.09, d * 0.58]} c="#E7DAC7" rad={0.02} rough={0.55} />
          <RB p={[0, mantelY - 0.07, d * 0.2]} s={[w * 0.82, 0.06, d * 0.42]} c="#CEBDA8" rad={0.015} rough={0.6} />
          <B p={[0, 0.1 + fireH / 2, breast / 2 + 0.06]} s={[fireW, fireH, 0.06]} c="#262C2C" rough={0.8} />
          <B p={[0, 0.1 + fireH + 0.03, breast / 2 + 0.075]} s={[fireW + 0.14, 0.06, 0.07]} c="#8E8275" rough={0.7} />
          {[-1, 1].map((sx) => (
            <B key={sx} p={[sx * (fireW / 2 + 0.035), 0.1 + fireH / 2, breast / 2 + 0.075]} s={[0.07, fireH, 0.07]} c="#8E8275" rough={0.7} />
          ))}
          <B p={[0, 0.11, breast / 2 + 0.04]} s={[fireW * 0.86, 0.04, 0.16]} c="#3E3D38" rough={0.9} cast={false} />
          <Ball p={[-0.09, 0.18, breast / 2 + 0.08]} r={0.12} c="#F09A4A" scale={[0.75, 1.2, 0.22]} rough={0.6} />
          <Ball p={[0.09, 0.16, breast / 2 + 0.08]} r={0.1} c="#E8B766" scale={[0.75, 1.05, 0.22]} rough={0.6} />
          <Ball p={[0, 0.22, breast / 2 + 0.09]} r={0.08} c="#F7D48A" scale={[0.7, 1.3, 0.2]} rough={0.6} />
        </>
      );
    }
    case 'plant': {
      const tall = h > 1.1;
      const potH = tall ? 0.34 : 0.22;
      const potR = Math.min(w, d) * (tall ? 0.24 : 0.36);
      const green = c;
      const greenLight = shade(c, 0.08);
      const greenDark = shade(c, -0.07);
      const leaves: React.ReactNode[] = [];
      if (tall) {
        const trunkTop = h - 0.16;
        for (let i = 0; i < 3; i += 1) {
          leaves.push(
            <Cyl
              key={`trunk-${i}`}
              p={[0.02 * (i - 1), potH + (trunkTop - potH) * (0.425 + i * 0.17), 0.01 * i]}
              rt={0.018 - i * 0.003}
              h={(trunkTop - potH) * (0.45 + i * 0.15)}
              c="#7A6248"
              rough={0.9}
              seg={8}
            />,
          );
        }
        for (let i = 0; i < 13; i += 1) {
          const a = (i / 13) * Math.PI * 2 + i * 0.37;
          const yy = potH + 0.38 + (i / 13) * (h - potH - 0.55);
          const rr = 0.16 + ((i * 5) % 4) * 0.055;
          const lx = Math.cos(a) * rr;
          const lz = Math.sin(a) * rr * 0.8;
          const tilt = 0.35 + (i % 3) * 0.17;
          leaves.push(
            <mesh
              key={`leaf-${i}`}
              position={[lx, yy, lz]}
              rotation={[tilt * Math.sin(a) * 0.7, a, tilt * Math.cos(a) * 0.7]}
              scale={[0.27 - (i % 3) * 0.02, 0.035, 0.18]}
              castShadow
            >
              <sphereGeometry args={[1, 12, 8]} />
              <meshStandardMaterial color={i % 3 === 0 ? greenLight : i % 3 === 1 ? green : greenDark} roughness={0.82} />
            </mesh>,
          );
        }
      } else {
        for (let i = 0; i < 9; i += 1) {
          const a = (i / 9) * Math.PI * 2 + 0.4;
          const rr = 0.07 + (i % 3) * 0.025;
          leaves.push(
            <mesh
              key={`blade-${i}`}
              position={[Math.cos(a) * rr, potH + (h - potH) * 0.5, Math.sin(a) * rr]}
              rotation={[Math.sin(a) * 0.16, a, -Math.cos(a) * 0.16]}
              scale={[0.075, (h - potH) * 0.55, 0.028]}
              castShadow
            >
              <coneGeometry args={[1, 2, 5]} />
              <meshStandardMaterial color={i % 2 === 0 ? green : greenLight} roughness={0.85} />
            </mesh>,
          );
        }
      }
      return (
        <>
          <Cyl p={[0, potH / 2, 0]} rt={potR} rb={potR * 0.78} h={potH} c="#D8C7B2" seg={28} rough={0.86} />
          <Cyl p={[0, potH - 0.02, 0]} rt={potR * 1.03} rb={potR * 1.03} h={0.045} c="#E6D8C6" seg={28} rough={0.8} />
          <Cyl p={[0, potH - 0.004, 0]} rt={potR * 0.85} rb={potR * 0.85} h={0.02} c="#4B4036" seg={24} rough={1} cast={false} />
          {leaves}
        </>
      );
    }
    case 'floor-lamp': {
      const r = Math.min(w, d) / 2;
      return (
        <>
          <Cyl p={[0, 0.025, 0]} rt={r * 0.62} h={0.05} c="#6B6258" rough={0.4} metal={0.5} />
          <Cyl p={[0, h * 0.5 + 0.1, 0]} rt={0.022} h={h - 0.25} c="#8A7C6A" rough={0.35} metal={0.65} seg={12} />
          <Cyl p={[0, h - 0.16, 0]} rt={r * 0.72} rb={r} h={0.32} c="#F0E2C8" rough={0.85} seg={30} />
          <Cyl p={[0, h - 0.32, 0]} rt={r * 0.73} rb={r * 0.73} h={0.02} c="#FFF4DA" rough={0.5} seg={30} cast={false} />
        </>
      );
    }
    case 'rug': {
      const border = Math.min(0.09, w * 0.06);
      return (
        <>
          <B p={[0, 0.009, 0]} s={[w, 0.016, d]} c={c} rough={0.98} cast={false} />
          <B p={[0, 0.019, 0]} s={[w - border * 2, 0.006, 0.025]} c={light} rough={0.98} cast={false} />
          <B p={[0, 0.019, 0]} s={[w - border * 2, 0.006, 0.025]} c={light} rough={0.98} cast={false} />
          <B p={[0, 0.019, 0]} s={[0.025, 0.006, d - border * 2]} c={light} rough={0.98} cast={false} />
          <B p={[0, 0.019, 0]} s={[0.025, 0.006, d - border * 2]} c={light} rough={0.98} cast={false} />
          <B p={[0, 0.019, 0]} s={[w - border * 2, 0.006, 0.012]} c={dark} rough={0.98} cast={false} />
        </>
      );
    }
    case 'dining-table': {
      return (
        <>
          <RB p={[0, h - 0.025, 0]} s={[w, 0.05, d]} c={c} rad={0.025} rough={0.5} />
          <B p={[0, h - 0.085, 0]} s={[w - 0.25, 0.07, d - 0.22]} c={dark} rough={0.6} />
          {legs(w - 0.06, d - 0.06, h - 0.05, 0.075, dark, 0.02)}
        </>
      );
    }
    case 'dining-chair': {
      return (
        <>
          <RB p={[0, 0.47, 0]} s={[w * 0.9, 0.075, d * 0.86]} c={c} rad={0.035} rough={0.7} />
          <RB p={[0, 0.74, -d / 2 + 0.065]} s={[w * 0.88, 0.46, 0.055]} c={light} rad={0.045} rough={0.75} rot={[-0.1, 0, 0]} />
          {[-1, 1].map((sx) => (
            <Fragment key={sx}>
              <B p={[sx * w * 0.38, 0.24, d * 0.34]} s={[0.04, 0.48, 0.04]} c={dark} rough={0.55} />
              <B p={[sx * w * 0.38, 0.57, -d / 2 + 0.09]} s={[0.04, 0.62, 0.04]} c={dark} rough={0.55} rot={[-0.1, 0, 0]} />
            </Fragment>
          ))}
        </>
      );
    }
    case 'sideboard': {
      const bodyH = Math.min(0.64, h - 0.16);
      const yBase = 0.14;
      return (
        <>
          <RB p={[0, yBase + bodyH / 2, 0]} s={[w, bodyH, d]} c={c} rad={0.02} rough={0.56} />
          <B p={[0, yBase + bodyH + 0.015, 0]} s={[w + 0.035, 0.035, d + 0.025]} c={dark} rough={0.48} />
          {[-1, 1].map((sx) => (
            <B key={sx} p={[sx * w * 0.24, yBase + bodyH / 2, d / 2 + 0.006]} s={[w * 0.44, bodyH - 0.06, 0.012]} c={light} rough={0.55} />
          ))}
          {[-1, 1].map((sx) => (
            <Ball key={`k${sx}`} p={[sx * 0.055, yBase + bodyH * 0.55, d / 2 + 0.028]} r={0.022} c="#8D8679" metal={0.8} rough={0.3} />
          ))}
          {legs(w - 0.1, d - 0.1, yBase, 0.045, dark, 0.02)}
        </>
      );
    }
    case 'kitchen-run':
    case 'kitchen-island': {
      const isIsland = def.model === 'kitchen-island';
      const cabinetsH = 0.84;
      const topY = cabinetsH + 0.04;
      const counterOverhang = isIsland ? 0.045 : 0;
      return (
        <>
          <B p={[0, 0.055, -d * 0.03]} s={[w - 0.04, 0.11, d * 0.78]} c={deeper} rough={0.8} />
          <RB p={[0, 0.11 + (cabinetsH - 0.11) / 2, -0.01]} s={[w, cabinetsH - 0.11, d - 0.02]} c={c} rad={0.018} rough={0.62} />
          <B p={[0, topY, 0.012]} s={[w + counterOverhang * 2, 0.05, d + 0.035]} c="#EDE9E0" rough={0.34} metal={0.03} />
          {/* cabinet door lines and handles */}
          {Array.from({ length: Math.max(2, Math.round(w / 0.6)) }).map((_, i, arr) => {
            const gapX = -w / 2 + (w / arr.length) * (i + 1);
            const doorCx = -w / 2 + (w / arr.length) * (i + 0.5);
            return (
              <Fragment key={i}>
                {i < arr.length - 1 && <B p={[gapX, 0.11 + (cabinetsH - 0.11) / 2, d / 2 - 0.002]} s={[0.012, cabinetsH - 0.2, 0.014]} c={deeper} rough={0.75} cast={false} />}
                <B p={[doorCx, 0.71, d / 2 + 0.02]} s={[0.16, 0.022, 0.025]} c="#B7B0A3" rough={0.32} metal={0.65} cast={false} />
              </Fragment>
            );
          })}
          {/* sink and faucet */}
          <B p={[0, topY + 0.027, 0.035]} s={[w * 0.32, 0.012, d * 0.42]} c="#AEB8BA" rough={0.28} metal={0.7} />
          <B p={[0, topY + 0.032, 0.035]} s={[w * 0.27, 0.01, d * 0.34]} c="#8B9A9D" rough={0.3} metal={0.65} />
          <Cyl p={[0, topY + 0.15, -d * 0.25]} rt={0.018} h={0.26} c={STEEL} metal={0.85} rough={0.22} seg={14} />
          <Cyl p={[0, topY + 0.28, -d * 0.17]} rt={0.017} h={0.17} c={STEEL} metal={0.85} rough={0.22} seg={14} rot={[Math.PI / 2, 0, 0]} />
          <Cyl p={[0, topY + 0.24, -d * 0.09]} rt={0.016} h={0.08} c={STEEL} metal={0.85} rough={0.22} seg={14} />
          {!isIsland && (
            <>
              <B p={[0, 1.23, -d / 2 + 0.03]} s={[w, 0.6, 0.03]} c="#E9E4DA" rough={0.5} />
              {Array.from({ length: Math.round(w / 0.15) }).map((_, i) => (
                <B key={`tile-v-${i}`} p={[-w / 2 + i * 0.15, 1.23, -d / 2 + 0.048]} s={[0.012, 0.6, 0.006]} c="#D4CDC0" rough={0.6} cast={false} />
              ))}
              {[1.05, 1.2, 1.35].map((y) => (
                <B key={`tile-h-${y}`} p={[0, y, -d / 2 + 0.048]} s={[w, 0.012, 0.006]} c="#D4CDC0" rough={0.6} cast={false} />
              ))}
            </>
          )}
        </>
      );
    }
    case 'fridge': {
      const bodyD = d;
      return (
        <>
          <B p={[0, 0.04, 0]} s={[w - 0.06, 0.08, bodyD - 0.08]} c="#424A4C" rough={0.8} />
          <RB p={[0, 0.08 + (h - 0.08) / 2, 0]} s={[w, h - 0.08, bodyD]} c={c} rad={0.025} rough={0.32} metal={0.55} />
          <B p={[0, 0.08 + (h - 0.08) * 0.69, bodyD / 2 + 0.005]} s={[0.012, (h - 0.08) * 0.58, 0.012]} c="#7E8889" rough={0.4} metal={0.5} />
          {[-1, 1].map((sx) => (
            <Cyl key={sx} p={[sx * 0.075, 0.08 + (h - 0.08) * 0.6, bodyD / 2 + 0.035]} rt={0.014} h={0.45} c={DARK_STEEL} metal={0.8} rough={0.25} seg={10} />
          ))}
          <B p={[0, 0.08 + (h - 0.08) * 0.36, bodyD / 2 + 0.006]} s={[w - 0.07, 0.512, 0.012]} c={dark} rough={0.36} metal={0.45} />
          <B p={[0, 0.08 + (h - 0.08) * 0.36 + 0.23, bodyD / 2 + 0.035]} s={[w - 0.18, 0.022, 0.03]} c={DARK_STEEL} metal={0.8} rough={0.25} />
        </>
      );
    }
    case 'range': {
      const bodyH = 0.9;
      return (
        <>
          <B p={[0, 0.03, 0]} s={[w - 0.05, 0.06, d - 0.07]} c="#424A4C" rough={0.8} />
          <RB p={[0, 0.06 + (bodyH - 0.06) / 2, 0]} s={[w, bodyH - 0.06, d]} c={c} rad={0.02} rough={0.36} metal={0.5} />
          <B p={[0, bodyH + 0.012, 0]} s={[w, 0.025, d]} c="#273033" rough={0.22} metal={0.3} />
          {[-1, 1].map((sx) =>
            [-1, 1].map((sz) => (
              <Cyl key={`${sx}-${sz}`} p={[sx * w * 0.24, bodyH + 0.032, sz * d * 0.23]} rt={Math.min(w, d) * 0.105} h={0.012} c="#3F4A4C" rough={0.35} metal={0.45} seg={22} />
            )),
          )}
          <B p={[0, 0.48, d / 2 + 0.008]} s={[w * 0.82, 0.44, 0.02]} c="#2E383B" rough={0.2} metal={0.3} />
          <B p={[0, 0.73, d / 2 + 0.045]} s={[w * 0.84, 0.03, 0.035]} c={DARK_STEEL} metal={0.85} rough={0.25} />
          <B p={[0, bodyH + 0.06, -d / 2 + 0.035]} s={[w, 0.1, 0.05]} c={c} rough={0.36} metal={0.5} />
          {[-0.25, 0, 0.25].map((f) => (
            <Cyl key={f} p={[w * f, bodyH + 0.07, d / 2 - 0.04]} rt={0.022} h={0.025} c={DARK_STEEL} metal={0.8} rough={0.25} rot={[Math.PI / 2, 0, 0]} seg={14} />
          ))}
        </>
      );
    }
    case 'vanity': {
      const cabinetH = 0.74;
      const topY = 0.83;
      return (
        <>
          <B p={[0, 0.05, -d * 0.03]} s={[w - 0.05, 0.1, d * 0.8]} c={deeper} rough={0.8} />
          <RB p={[0, 0.1 + (cabinetH - 0.1) / 2, -0.01]} s={[w, cabinetH - 0.1, d - 0.02]} c={c} rad={0.02} rough={0.62} />
          <B p={[0, 0.1 + (cabinetH - 0.1) / 2, d / 2 - 0.002]} s={[0.012, cabinetH - 0.14, 0.012]} c={deeper} rough={0.75} cast={false} />
          {[-1, 1].map((sx) => (
            <B key={sx} p={[sx * w * 0.075, 0.56, d / 2 + 0.02]} s={[0.02, 0.16, 0.024]} c="#B7B0A3" rough={0.32} metal={0.65} cast={false} />
          ))}
          <B p={[0, topY, 0]} s={[w + 0.04, 0.045, d + 0.03]} c="#EFEBE2" rough={0.28} metal={0.03} />
          <Cyl p={[0, topY + 0.04, 0.02]} rt={w * 0.28} rb={w * 0.22} h={0.075} c="#FAF8F3" seg={32} rough={0.2} scale={[1, 1, d * 0.72 / (w * 0.56)]} />
          <Cyl p={[0, topY + 0.065, 0.02]} rt={w * 0.23} rb={w * 0.18} h={0.02} c="#DDEAEC" seg={28} rough={0.15} scale={[1, 1, d * 0.72 / (w * 0.56)]} cast={false} />
          <Cyl p={[0, topY + 0.15, -d * 0.3]} rt={0.017} h={0.24} c={STEEL} metal={0.85} rough={0.22} seg={14} />
          <Cyl p={[0, topY + 0.27, -d * 0.21]} rt={0.016} h={0.18} c={STEEL} metal={0.85} rough={0.22} seg={14} rot={[Math.PI / 2, 0, 0]} />
          <Cyl p={[0, topY + 0.23, -d * 0.12]} rt={0.015} h={0.09} c={STEEL} metal={0.85} rough={0.22} seg={14} />
          {/* mirror */}
          <B p={[0, 1.55, -d / 2 + 0.025]} s={[w * 0.8, 0.88, 0.035]} c="#8C7A63" rough={0.5} />
          <B p={[0, 1.55, -d / 2 + 0.047]} s={[w * 0.8 - 0.06, 0.82, 0.012]} c="#C9DADB" rough={0.08} metal={0.9} />
        </>
      );
    }
    case 'toilet': {
      return (
        <>
          <Cyl p={[0, 0.2, 0.04]} rt={w * 0.3} rb={w * 0.38} h={0.4} c="#F7F5F0" seg={24} rough={0.22} scale={[1, 1, 1.2]} />
          <mesh position={[0, 0.41, 0.05]} scale={[w * 0.5, 0.36, d * 0.4]} castShadow receiveShadow>
            <sphereGeometry args={[1, 24, 16]} />
            <meshStandardMaterial color="#F8F6F1" roughness={0.2} />
          </mesh>
          <mesh position={[0, 0.43, 0.05]} scale={[w * 0.37, 0.2, d * 0.27]} receiveShadow>
            <sphereGeometry args={[1, 24, 16]} />
            <meshStandardMaterial color="#DDE9EA" roughness={0.18} />
          </mesh>
          <RB p={[0, 0.6, -d / 2 + 0.11]} s={[w * 0.82, 0.56, 0.22]} c="#F8F6F1" rad={0.04} rough={0.22} />
          <B p={[0, 0.89, -d / 2 + 0.11]} s={[w * 0.86, 0.03, 0.24]} c="#F8F6F1" rough={0.2} />
          <Cyl p={[w * 0.22, 0.9, -d / 2 + 0.11]} rt={0.02} h={0.02} c={STEEL} metal={0.8} rough={0.25} />
        </>
      );
    }
    case 'bathtub': {
      return (
        <>
          <RB p={[0, h / 2, 0]} s={[w, h, d]} c="#F8F6F1" rad={0.12} rough={0.22} />
          <RB p={[0, h - 0.012, 0]} s={[w - 0.17, 0.05, d - 0.16]} c="#D6E7E9" rad={0.09} rough={0.12} cast={false} />
          <RB p={[0, h - 0.018, 0]} s={[w - 0.26, 0.03, d - 0.25]} c="#C4DDE0" rad={0.085} rough={0.1} cast={false} />
          <Cyl p={[w / 2 - 0.16, h + 0.035, -d / 2 + 0.07]} rt={0.045} h={0.03} c={STEEL} metal={0.85} rough={0.22} seg={18} />
          <Cyl p={[w / 2 - 0.16, h + 0.1, -d / 2 + 0.07]} rt={0.018} h={0.16} c={STEEL} metal={0.85} rough={0.22} seg={14} />
          <Cyl p={[w / 2 - 0.21, h + 0.16, -d / 2 + 0.12]} rt={0.016} h={0.15} c={STEEL} metal={0.85} rough={0.22} seg={14} rot={[Math.PI / 2, 0, 0]} />
          <Cyl p={[w / 2 - 0.16, h - 0.008, 0]} rt={0.024} h={0.01} c="#8E9B9D" metal={0.7} rough={0.3} seg={16} />
        </>
      );
    }
    case 'shower': {
      const gh = 2.0;
      return (
        <>
          <RB p={[0, 0.045, 0]} s={[w, 0.09, d]} c="#F2EFE8" rad={0.02} rough={0.35} />
          <B p={[0, 0.095, 0]} s={[w - 0.14, 0.012, d - 0.14]} c="#C9D9D7" rough={0.5} cast={false} />
          <B p={[0, 0.65, -d / 2 + 0.02]} s={[w, 1.35, 0.03]} c={light} rough={0.55} />
          <Glass p={[0, gh / 2 + 0.05, -d / 2 + 0.025]} s={[w, gh, 0.022]} opacity={0.2} />
          <Glass p={[-w / 2 + 0.025, gh / 2 + 0.05, 0]} s={[0.022, gh, d]} opacity={0.2} />
          <Glass p={[-w / 2 + w * 0.27, gh / 2 + 0.05, d / 2 - 0.02]} s={[w * 0.52, gh, 0.022]} opacity={0.2} />
          <B p={[-w / 2 + w * 0.27, gh + 0.06, d / 2 - 0.02]} s={[w * 0.52, 0.035, 0.035]} c={DARK_STEEL} metal={0.8} rough={0.25} />
          <B p={[-w / 2 + 0.03, gh + 0.06, d / 2 - 0.02]} s={[0.035, gh, 0.035]} c={DARK_STEEL} metal={0.8} rough={0.25} />
          <B p={[w / 2 - 0.03, gh + 0.06, d / 2 - 0.02]} s={[0.035, gh, 0.035]} c={DARK_STEEL} metal={0.8} rough={0.25} />
          <B p={[w / 2 - 0.16, gh + 0.06, d / 2 - 0.02]} s={[0.035, gh, 0.035]} c={DARK_STEEL} metal={0.8} rough={0.25} />
          <Cyl p={[0, 1.64, -d / 2 + 0.08]} rt={0.018} h={0.62} c={STEEL} metal={0.85} rough={0.22} seg={14} />
          <Cyl p={[0, 1.96, -d / 2 + 0.2]} rt={0.016} h={0.26} c={STEEL} metal={0.85} rough={0.22} seg={14} rot={[Math.PI / 2, 0, 0]} />
          <Cyl p={[0, 1.93, -d / 2 + 0.32]} rt={0.13} rb={0.11} h={0.035} c={STEEL} metal={0.85} rough={0.2} seg={30} />
          <B p={[w * 0.18, 1.2, -d / 2 + 0.08]} s={[0.07, 0.16, 0.07]} c={STEEL} metal={0.8} rough={0.25} />
          <Cyl p={[w * 0.18, 1.26, -d / 2 + 0.125]} rt={0.02} h={0.08} c={STEEL} metal={0.8} rough={0.25} seg={12} rot={[Math.PI / 2, 0, 0]} />
        </>
      );
    }
    case 'bed': {
      const baseH = 0.24;
      const mattressY = 0.42;
      const pillows = w > 1.3 ? 2 : 1;
      const pillowW = w * (pillows === 2 ? 0.38 : 0.56);
      return (
        <>
          <RB p={[0, baseH / 2 + 0.06, 0]} s={[w + 0.06, baseH, d]} c={dark} rad={0.045} rough={0.76} />
          <RB p={[0, h / 2, -d / 2 + 0.07]} s={[w + 0.1, h, 0.15]} c={c} rad={0.07} rough={0.82} />
          {[-1, 1].map((sx) => (
            <B key={sx} p={[sx * (w / 2 - 0.19), h * 0.82, -d / 2 + 0.148]} s={[0.012, h * 0.5, 0.012]} c={deeper} rough={0.8} cast={false} />
          ))}
          <RB p={[0, mattressY, 0.03]} s={[w - 0.05, 0.27, d - 0.2]} c={LINEN} rad={0.08} rough={0.92} />
          <RB p={[0, 0.57, d * 0.17]} s={[w - 0.02, 0.12, d * 0.6]} c={shade(c, 0.04)} rad={0.07} rough={0.92} />
          <RB p={[0, 0.6, -d * 0.13]} s={[w - 0.03, 0.11, 0.2]} c={LINEN} rad={0.05} rough={0.92} />
          {Array.from({ length: pillows }).map((_, i) => {
            const px = pillows === 2 ? (i === 0 ? -w * 0.22 : w * 0.22) : 0;
            return <RB key={i} p={[px, 0.64, -d / 2 + 0.44]} s={[pillowW, 0.15, 0.42]} c="#FBF8F2" rad={0.075} rough={0.95} rot={[-0.08, 0, 0]} />;
          })}
          {legs(w - 0.15, d - 0.2, 0.06, 0.05, WOOD, 0.02)}
        </>
      );
    }
    case 'nightstand':
    case 'dresser': {
      const legH = 0.13;
      const bodyH = h - legH;
      const drawers = def.model === 'dresser' ? 3 : 2;
      return (
        <>
          <RB p={[0, legH + bodyH / 2, 0]} s={[w, bodyH, d]} c={c} rad={0.02} rough={0.55} />
          <B p={[0, legH + bodyH + 0.012, 0]} s={[w + 0.03, 0.028, d + 0.025]} c={dark} rough={0.48} />
          {Array.from({ length: drawers }).map((_, i) => {
            const dh = (bodyH - 0.06) / drawers;
            const cy = legH + 0.03 + dh * (i + 0.5);
            return (
              <Fragment key={i}>
                <B p={[0, cy, d / 2 + 0.006]} s={[w - 0.07, dh - 0.025, 0.012]} c={light} rough={0.52} />
                <B p={[0, cy, d / 2 + 0.025]} s={[Math.min(0.18, w * 0.32), 0.022, 0.025]} c="#9A9386" metal={0.75} rough={0.3} />
              </Fragment>
            );
          })}
          {legs(w - 0.08, d - 0.08, legH, 0.045, dark, 0.02)}
        </>
      );
    }
    case 'wardrobe': {
      return (
        <>
          <RB p={[0, h / 2, 0]} s={[w, h, d]} c={c} rad={0.025} rough={0.58} />
          <B p={[0, 0.07, d / 2] as Vec3} s={[w - 0.06, 0.1, 0.03]} c={dark} rough={0.7} />
          {[-1, 0, 1].map((i) => {
            if (i === 0) return null;
            const x = i * (w / 3);
            return <B key={i} p={[x, h / 2, d / 2 + 0.006]} s={[0.012, h - 0.12, 0.012]} c={deeper} rough={0.75} cast={false} />;
          })}
          {[-1, 0, 1].map((i) => (
            <Fragment key={`door-${i}`}>
              <B p={[i * (w / 3), h / 2, d / 2 + 0.008]} s={[w / 3 - 0.045, h - 0.17, 0.016]} c={light} rough={0.56} />
              <Cyl p={[i * (w / 3) + (i === 2 ? -0.08 : 0.08), h * 0.52, d / 2 + 0.04]} rt={0.016} h={0.34} c="#8E877A" metal={0.75} rough={0.3} seg={12} />
            </Fragment>
          ))}
        </>
      );
    }
    case 'desk': {
      return (
        <>
          <RB p={[0, h - 0.025, 0]} s={[w, 0.05, d]} c={c} rad={0.022} rough={0.5} />
          <B p={[-w / 2 + 0.045, h / 2, 0]} s={[0.05, h, d - 0.06]} c={dark} rough={0.55} />
          <B p={[w / 2 - 0.045, h / 2, 0]} s={[0.05, h, d - 0.06]} c={dark} rough={0.55} />
          <B p={[w * 0.22, h - 0.24, 0]} s={[w * 0.32, 0.36, d - 0.14]} c={dark} rough={0.55} />
          {[0.15, 0.33].map((f) => (
            <Fragment key={f}>
              <B p={[w * 0.22, h - 0.3 - f, d / 2 - 0.062]} s={[w * 0.27, 0.012, 0.012]} c={deeper} rough={0.75} cast={false} />
              <Ball p={[w * 0.22, h - 0.3 - f, d / 2 - 0.05]} r={0.018} c="#9A9386" metal={0.75} rough={0.3} />
            </Fragment>
          ))}
          {/* open laptop */}
          <B p={[-w * 0.18, h + 0.012, 0.02]} s={[0.34, 0.018, 0.24]} c="#3A4447" rough={0.32} metal={0.4} />
          <B p={[-w * 0.18, h + 0.11, -0.115] as Vec3} s={[0.34, 0.22, 0.016]} c="#303A3D" rough={0.28} metal={0.4} rot={[-0.25, 0, 0]} />
          <B p={[-w * 0.18, h + 0.112, -0.129] as Vec3} s={[0.315, 0.19, 0.008]} c="#4D6B75" rough={0.18} metal={0.2} rot={[-0.25, 0, 0]} cast={false} />
        </>
      );
    }
    case 'office-chair': {
      return (
        <>
          <Cyl p={[0, 0.07, 0]} rt={0.05} h={0.14} c="#596467" metal={0.6} rough={0.35} />
          {[0, 1, 2, 3, 4].map((i) => {
            const a = (i / 5) * Math.PI * 2;
            const len = w * 0.42;
            return (
              <B
                key={i}
                p={[Math.cos(a) * len * 0.5, 0.07, Math.sin(a) * len * 0.5]}
                s={[len, 0.035, 0.045]}
                c="#3C4548"
                rough={0.4}
                metal={0.4}
                rot={[0, -a, 0]}
              />
            );
          })}
          <Cyl p={[0, 0.34, 0]} rt={0.032} h={0.44} c={DARK_STEEL} metal={0.75} rough={0.28} seg={14} />
          <RB p={[0, 0.57, 0]} s={[w * 0.78, 0.1, d * 0.78]} c={c} rad={0.065} rough={0.8} />
          <RB p={[0, 1.02, -d / 2 + 0.16]} s={[w * 0.76, 0.56, 0.1]} c={c} rad={0.065} rough={0.8} rot={[-0.12, 0, 0]} />
          {[-1, 1].map((sx) => (
            <Fragment key={sx}>
              <B p={[sx * w * 0.45, 0.74, 0.02]} s={[0.045, 0.2, 0.045]} c="#3C4548" rough={0.4} metal={0.4} />
              <RB p={[sx * w * 0.45, 0.86, 0.04]} s={[0.06, 0.045, 0.34]} c="#3C4548" rad={0.02} rough={0.45} metal={0.3} />
            </Fragment>
          ))}
        </>
      );
    }
    case 'washer-dryer': {
      return (
        <>
          <B p={[0, 0.04, 0]} s={[w - 0.05, 0.08, d - 0.06]} c="#424A4C" rough={0.8} />
          <RB p={[0, 0.08 + (h - 0.08) / 2, 0]} s={[w, h - 0.08, d]} c={c} rad={0.025} rough={0.34} metal={0.5} />
          {[0.36, 0.725].map((f) => (
            <Fragment key={f}>
              <B p={[0, 0.08 + (h - 0.08) * f, d / 2 + 0.004]} s={[w - 0.03, 0.012, 0.012]} c="#7E8889" rough={0.45} metal={0.5} />
              <Cyl p={[0, 0.08 + (h - 0.08) * (f + 0.14), d / 2 + 0.018]} rt={w * 0.27} h={0.045} c="#DCE4E6" rough={0.3} metal={0.45} seg={30} rot={[Math.PI / 2, 0, 0]} />
              <Cyl p={[0, 0.08 + (h - 0.08) * (f + 0.14), d / 2 + 0.045]} rt={w * 0.21} h={0.02} c="#3E4B50" rough={0.18} metal={0.35} seg={30} rot={[Math.PI / 2, 0, 0]} />
              <B p={[w * 0.27, 0.08 + (h - 0.08) * (f + 0.36), d / 2 + 0.012]} s={[w * 0.3, 0.07, 0.02]} c="#6E7A7D" rough={0.4} metal={0.4} />
            </Fragment>
          ))}
        </>
      );
    }
    case 'water-heater': {
      const r = Math.min(w, d) * 0.44;
      return (
        <>
          <Cyl p={[0, 0.05, 0]} rt={r * 0.9} h={0.1} c="#6D7779" rough={0.5} metal={0.4} seg={28} />
          <Cyl p={[0, 0.1 + (h - 0.1) / 2, 0]} rt={r} h={h - 0.1} c={c} seg={36} rough={0.38} metal={0.5} />
          <Cyl p={[0, h - 0.02, 0]} rt={r * 0.98} rb={r * 0.98} h={0.06} c="#8E9899" rough={0.35} metal={0.55} seg={36} />
          <Cyl p={[0, h + 0.015, 0]} rt={r * 0.78} h={0.035} c="#6D7779" rough={0.4} metal={0.5} seg={32} />
          {[-r * 0.3, r * 0.3].map((x) => (
            <Cyl key={x} p={[x, h + 0.11, 0]} rt={0.025} h={0.16} c="#B58C62" metal={0.75} rough={0.3} seg={12} />
          ))}
          <B p={[0, 0.45, r - 0.01] as Vec3} s={[0.14, 0.1, 0.05]} c="#DCE2E2" rough={0.4} metal={0.3} />
          <Cyl p={[0, 0.45, r + 0.03] as Vec3} rt={0.045} h={0.025} c="#B0B8B9" metal={0.7} rough={0.3} seg={18} rot={[Math.PI / 2, 0, 0]} />
        </>
      );
    }
    default:
      return <RB p={[0, h / 2, 0]} s={[w, h, d]} c={c} rad={0.04} />;
  }
}

export function Furniture3D({ item }: { item: FurnitureItem }) {
  return (
    <group position={[item.x / 100, 0, item.y / 100]} rotation={[0, (-item.rotation * Math.PI) / 180, 0]}>
      <FurnitureShape item={item} />
    </group>
  );
}

export { GLASS_TINT };
