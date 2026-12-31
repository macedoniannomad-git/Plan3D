import { Fragment, memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Environment, Lightformer, OrbitControls, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { Opening, Project, Room, Wall } from '../types';
import { getFlooringProduct } from '../data/products';
import { getFloorTexture } from '../lib/floorTextures';
import { clamp } from '../lib/format';
import {
  boundsOf,
  distToSegment,
  isDoorLike,
  isWindowLike,
  pointOnWall,
  solidIntervals,
  wallAngle,
  wallExtension,
  wallLength,
} from '../lib/geometry';
import { Furniture3D } from './Furniture3D';
import { Compass } from './Compass';

export type CameraPreset = 'orbit' | 'top' | 'front' | 'corner' | 'walk';

interface Scene3DProps {
  project: Project;
  cameraPreset: CameraPreset;
  cameraNonce: number;
  onExitWalk?: () => void;
}

interface SceneBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  cx: number;
  cz: number;
  width: number;
  depth: number;
  span: number;
}

const TRIM = '#F6F1E8';
const DOOR = '#EDE5D8';
const BRASS = '#B6A78D';
const GLASS = '#BFE0E5';
const STEEL = '#C4CCCE';

function computeBounds(project: Project): SceneBounds {
  const pts: { x: number; y: number }[] = [];
  for (const w of project.walls) pts.push({ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 });
  if (project.plan) {
    pts.push({ x: 0, y: 0 }, { x: project.plan.widthCm, y: project.plan.heightCm });
  }
  if (pts.length === 0) {
    return { minX: -600, minY: -400, maxX: 600, maxY: 400, cx: 0, cz: 0, width: 12, depth: 8, span: 12 };
  }
  const b = boundsOf(pts);
  const minX = b.minX - 80;
  const minY = b.minY - 80;
  const maxX = b.maxX + 80;
  const maxY = b.maxY + 80;
  const width = Math.max(1, (maxX - minX) / 100);
  const depth = Math.max(1, (maxY - minY) / 100);
  return {
    minX,
    minY,
    maxX,
    maxY,
    cx: (minX + maxX) / 200,
    cz: (minY + maxY) / 200,
    width,
    depth,
    span: Math.max(width, depth, 6),
  };
}

function cameraForPreset(preset: CameraPreset, b: SceneBounds): { pos: [number, number, number]; target: [number, number, number] } {
  const dist = b.span * 1.05 + 3.5;
  switch (preset) {
    case 'top':
      return { pos: [b.cx, dist * 1.55 + 5, b.cz + 0.02], target: [b.cx, 0.1, b.cz] };
    case 'front':
      return { pos: [b.cx, Math.min(3.4, 1.6 + b.span * 0.12), b.cz + dist * 1.14], target: [b.cx, 1.25, b.cz] };
    case 'corner':
      return {
        pos: [b.cx + dist * 0.7, dist * 0.46 + 1.4, b.cz + dist * 0.84],
        target: [b.cx, 1.05, b.cz],
      };
    case 'orbit':
    default:
      return {
        pos: [b.cx + dist * 0.58, dist * 0.56 + 2.2, b.cz + dist * 0.78],
        target: [b.cx, 1.0, b.cz],
      };
  }
}

/* ------------------------------------------------------------------ */
/* Camera rig                                                          */
/* ------------------------------------------------------------------ */

function CameraRig({
  preset,
  nonce,
  bounds,
  controlsRef,
}: {
  preset: CameraPreset;
  nonce: number;
  bounds: SceneBounds;
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
}) {
  const { camera } = useThree();
  const boundsKey = `${bounds.cx.toFixed(2)}-${bounds.cz.toFixed(2)}-${bounds.span.toFixed(2)}`;

  useEffect(() => {
    if (preset === 'walk') return;
    const controls = controlsRef.current;
    const cfg = cameraForPreset(preset, bounds);
    camera.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
    camera.up.set(0, 1, 0);
    const perspective = camera as THREE.PerspectiveCamera;
    perspective.fov = 42;
    perspective.updateProjectionMatrix();
    if (controls) {
      controls.target.set(cfg.target[0], cfg.target[1], cfg.target[2]);
      controls.update();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset, nonce, boundsKey, camera, controlsRef]);

  return null;
}

/* ------------------------------------------------------------------ */
/* Walls, fences and openings                                          */
/* ------------------------------------------------------------------ */

function Fence3D({ wall, openings }: { wall: Wall; openings: Opening[] }) {
  const h = wall.height / 100;
  const color = wall.color === '#EFE9DE' ? '#B89E7C' : wall.color;
  const railsY = [h * 0.3, h * 0.76];
  const gates = openings.filter((o) => o.type === 'fence-door');
  const runs = solidIntervals(wall, gates).map(([a, b]) => ({ a: a / 100, b: b / 100 }));
  return (
    <group position={[wall.x1 / 100, 0, wall.y1 / 100]} rotation={[0, -wallAngle(wall), 0]}>
      {runs.map((run, runIndex) => {
        const runLen = run.b - run.a;
        if (runLen < 0.01) return null;
        const postCount = Math.max(2, Math.ceil(runLen / 1.9) + 1);
        const picketCount = clamp(Math.round(runLen / 0.16), 2, 120);
        return (
          <Fragment key={`run-${runIndex}`}>
            {Array.from({ length: postCount }).map((_, i) => (
              <RoundedBox
                key={i}
                args={[0.11, h + 0.06, 0.11]}
                radius={0.015}
                smoothness={2}
                position={[run.a + (runLen * i) / (postCount - 1), (h + 0.06) / 2, 0]}
                castShadow
                receiveShadow
              >
                <meshStandardMaterial color={color} roughness={0.86} />
              </RoundedBox>
            ))}
            {railsY.map((y, i) => (
              <mesh key={i} position={[run.a + runLen / 2, y, 0]} castShadow receiveShadow>
                <boxGeometry args={[runLen, 0.075, 0.055]} />
                <meshStandardMaterial color={color} roughness={0.86} />
              </mesh>
            ))}
            {Array.from({ length: picketCount }).map((_, i) => {
              const x = run.a + (runLen * i) / Math.max(1, picketCount - 1);
              return (
                <mesh key={i} position={[x, h * 0.52, 0]} receiveShadow>
                  <boxGeometry args={[0.04, h * 0.84, 0.024]} />
                  <meshStandardMaterial color={color} roughness={0.9} />
                </mesh>
              );
            })}
          </Fragment>
        );
      })}
      {gates.map((gate) => {
        const gw = gate.width / 100;
        const gh = Math.max(0.5, Math.min(h, gate.height / 100));
        const pickets = clamp(Math.round(gw / 0.14), 3, 40);
        const frame = 0.055;
        return (
          <group key={gate.id} position={[gate.pos / 100, 0, 0]}>
            {[-1, 1].map((sx) => (
              <mesh key={`stile-${sx}`} position={[sx * (gw / 2 - frame / 2), gh / 2 + 0.03, 0]} castShadow receiveShadow>
                <boxGeometry args={[frame, gh, 0.06]} />
                <meshStandardMaterial color={color} roughness={0.86} />
              </mesh>
            ))}
            {railsY.map((y, i) => (
              <mesh key={`gate-rail-${i}`} position={[0, (y / h) * gh, 0]} castShadow receiveShadow>
                <boxGeometry args={[gw - frame, 0.075, 0.055]} />
                <meshStandardMaterial color={color} roughness={0.86} />
              </mesh>
            ))}
            {Array.from({ length: pickets }).map((_, i) => {
              const x = -gw / 2 + (gw * (i + 0.5)) / pickets;
              return (
                <mesh key={`gate-picket-${i}`} position={[x, gh * 0.5 + 0.03, 0.012]} castShadow receiveShadow>
                  <boxGeometry args={[0.04, gh * 0.86, 0.024]} />
                  <meshStandardMaterial color={color} roughness={0.9} />
                </mesh>
              );
            })}
            <mesh position={[0, gh / 2 + 0.03, 0.03]} rotation={[0, 0, Math.atan2(gh * 0.62, gw * 0.72)]} castShadow>
              <boxGeometry args={[Math.hypot(gw * 0.72, gh * 0.62), 0.06, 0.03]} />
              <meshStandardMaterial color={shadeDoor(color, -0.04)} roughness={0.88} />
            </mesh>
            {[-1, 1].map((sx) => (
              <mesh key={`hinge-${sx}`} position={[sx * (gw / 2 - 0.01), gh * 0.72, 0.04]} castShadow>
                <boxGeometry args={[0.05, 0.1, 0.03]} />
                <meshStandardMaterial color="#5B6465" roughness={0.4} metalness={0.6} />
              </mesh>
            ))}
          </group>
        );
      })}
    </group>
  );
}

function ArchSpandrel({
  width,
  top,
  spring,
  depth,
  color,
}: {
  width: number;
  top: number;
  spring: number;
  depth: number;
  color: string;
}) {
  const geometry = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(-width / 2, top);
    shape.lineTo(width / 2, top);
    shape.lineTo(width / 2, spring);
    shape.quadraticCurveTo(0, 2 * top - spring, -width / 2, spring);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 24 });
    geo.translate(0, 0, -depth / 2);
    return geo;
  }, [width, top, spring, depth]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} castShadow receiveShadow>
      <meshStandardMaterial color={color} roughness={0.93} />
    </mesh>
  );
}

function ArchTrim({
  width,
  height,
  sill,
  depth,
}: {
  width: number;
  height: number;
  sill: number;
  depth: number;
}) {
  const rise = Math.min(width / 2, height * 0.45);
  const geometry = useMemo(() => {
    const spring = sill + height - rise;
    const points: THREE.Vector3[] = [];
    for (let i = 0; i <= 20; i += 1) {
      const t = i / 20;
      const x = -width / 2 + width * t;
      const yy = spring + rise * (4 * t * (1 - t));
      points.push(new THREE.Vector3(x, yy, depth / 2 + 0.04));
    }
    const curve = new THREE.CatmullRomCurve3(points);
    return new THREE.TubeGeometry(curve, 32, 0.04, 8, false);
  }, [width, height, sill, rise, depth]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} castShadow>
      <meshStandardMaterial color={TRIM} roughness={0.55} />
    </mesh>
  );
}

function Wall3D({
  wall,
  walls,
  openings,
  openDoors,
  onToggleDoor,
  interactive,
}: {
  wall: Wall;
  walls: Wall[];
  openings: Opening[];
  openDoors: Record<string, boolean>;
  onToggleDoor: (id: string) => void;
  interactive: boolean;
}) {
  if (wall.kind === 'fence') return <Fence3D wall={wall} openings={openings} />;
  const len = wallLength(wall);
  const ext = wallExtension(wall, walls);
  const intervals = solidIntervals(wall, openings);
  if (intervals.length === 0) return null;
  const t = wall.thickness;
  const wallH = wall.height;
  return (
    <group position={[wall.x1 / 100, 0, wall.y1 / 100]} rotation={[0, -wallAngle(wall), 0]}>
      {intervals.map(([a, b], index) => {
        const start = a - (a <= 0.01 ? ext.start : 0);
        const end = b + (b >= len - 0.01 ? ext.end : 0);
        const width = Math.max(0.01, (end - start) / 100);
        return (
          <Fragment key={index}>
            <mesh position={[(start + end) / 200, wallH / 200, 0]} castShadow receiveShadow>
              <boxGeometry args={[width, wallH / 100, t / 100]} />
              <meshStandardMaterial color={wall.color} roughness={0.93} />
            </mesh>
            {/* Baseboard on both faces */}
            <mesh position={[(start + end) / 200, 0.05, 0]} receiveShadow>
              <boxGeometry args={[width, 0.1, t / 100 + 0.028]} />
              <meshStandardMaterial color="#F8F4EC" roughness={0.62} />
            </mesh>
          </Fragment>
        );
      })}

      {openings.map((opening) => {
        const left = (opening.pos - opening.width / 2) / 100;
        const right = (opening.pos + opening.width / 2) / 100;
        const wM = Math.max(0.05, right - left);
        const sillM = clamp(opening.sill / 100, 0, wallH / 100);
        const topM = clamp((opening.sill + opening.height) / 100, sillM, wallH / 100);
        const centreX = (left + right) / 2;
        const isArch = opening.arched === true && opening.type === 'opening';
        const archRise = Math.min(wM / 2, (topM - sillM) * 0.45);
        return (
          <Fragment key={`infill-${opening.id}`}>
            {sillM > 0.01 && (
              <mesh position={[centreX, sillM / 2, 0]} castShadow receiveShadow>
                <boxGeometry args={[wM, sillM, t / 100]} />
                <meshStandardMaterial color={wall.color} roughness={0.93} />
              </mesh>
            )}
            {topM < wallH / 100 - 0.01 && (
              <mesh position={[centreX, (topM + wallH / 100) / 2, 0]} castShadow receiveShadow>
                <boxGeometry args={[wM, wallH / 100 - topM, t / 100]} />
                <meshStandardMaterial color={wall.color} roughness={0.93} />
              </mesh>
            )}
            {isArch && archRise > 0.02 && (
              <group position={[centreX, 0, 0]}>
                <ArchSpandrel width={wM} top={topM} spring={topM - archRise} depth={t / 100} color={wall.color} />
              </group>
            )}
            <OpeningAssembly
              opening={opening}
              wall={wall}
              open={!!openDoors[opening.id]}
              onToggle={() => onToggleDoor(opening.id)}
              interactive={interactive}
            />
          </Fragment>
        );
      })}
    </group>
  );
}

function DoorLeaf({
  width,
  height,
  direction,
  color,
  glass = false,
}: {
  width: number;
  height: number;
  direction: 1 | -1;
  color: string;
  glass?: boolean;
}) {
  const cx = direction * (width / 2);
  const leafT = 0.045;
  const knobX = direction * (width - 0.13);
  const knobY = height * 0.47;
  return (
    <group>
      <RoundedBox args={[width - 0.02, height - 0.035, leafT]} radius={0.014} smoothness={2} position={[cx, height / 2, 0]} castShadow receiveShadow>
        <meshStandardMaterial color={glass ? '#D9E9EB' : color} roughness={glass ? 0.35 : 0.58} transparent={glass} opacity={glass ? 0.85 : 1} />
      </RoundedBox>
      {!glass && (
        <>
          {[1, -1].map((sz) => (
            <Fragment key={sz}>
              <mesh position={[cx, height * 0.27, sz * (leafT / 2 + 0.004)]} castShadow>
                <boxGeometry args={[width * 0.66, height * 0.34, 0.01]} />
                <meshStandardMaterial color={shadeDoor(color, -0.045)} roughness={0.62} />
              </mesh>
              <mesh position={[cx, height * 0.71, sz * (leafT / 2 + 0.004)]} castShadow>
                <boxGeometry args={[width * 0.66, height * 0.34, 0.01]} />
                <meshStandardMaterial color={shadeDoor(color, -0.045)} roughness={0.62} />
              </mesh>
            </Fragment>
          ))}
        </>
      )}
      {[1, -1].map((sz) => (
        <Fragment key={`knob-${sz}`}>
          <mesh position={[knobX, knobY, sz * (leafT / 2 + 0.014)]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.013, 0.013, 0.032, 12]} />
            <meshStandardMaterial color={BRASS} metalness={0.85} roughness={0.25} />
          </mesh>
          <mesh position={[knobX, knobY, sz * (leafT / 2 + 0.042)]} castShadow>
            <sphereGeometry args={[0.033, 16, 12]} />
            <meshStandardMaterial color={BRASS} metalness={0.85} roughness={0.22} />
          </mesh>
        </Fragment>
      ))}
    </group>
  );
}

function shadeDoor(hex: string, delta: number): string {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, clamp(hsl.l + delta, 0, 1));
  return `#${c.getHexString()}`;
}

function OpeningAssembly({
  opening,
  wall,
  open,
  onToggle,
  interactive,
}: {
  opening: Opening;
  wall: Wall;
  open: boolean;
  onToggle: () => void;
  interactive: boolean;
}) {
  const w = opening.width / 100;
  const h = opening.height / 100;
  const sill = opening.sill / 100;
  const t = wall.thickness / 100;
  const type = opening.type;
  const isDoor = isDoorLike(type);
  const clickable = interactive && isDoor;
  const frameD = t + 0.035;

  const openFactorRef = useRef(open ? 1 : 0);
  const targetRef = useRef(open ? 1 : 0);
  targetRef.current = open ? 1 : 0;
  const leafRefs = useRef<(THREE.Group | null)[]>([]);
  const leafAnglesRef = useRef<number[]>([]);
  const slideRef = useRef<{ closedX: number; deltaX: number }>({ closedX: 0, deltaX: 0 });

  const z = opening.swingFlip ? -1 : 1;
  const hingeRight = opening.hingeFlip === true;
  const doubleLeafW = w / 2 - 0.03;

  // Compute hinge geometry for doors, double doors and panel doors.
  let singleHingeX = -(w / 2);
  let singleDir: 1 | -1 = 1;
  let singleAngle = 0;
  if (type === 'door' || type === 'panel') {
    singleHingeX = hingeRight ? w / 2 : -w / 2;
    singleDir = hingeRight ? -1 : 1;
    singleAngle = (hingeRight ? 1 : -1) * z * 1.72;
    leafAnglesRef.current = [singleAngle];
  } else if (type === 'double' || type === 'french') {
    leafAnglesRef.current = [0, 0];
  } else if (type === 'sliding' || type === 'closet-door') {
    const slideRight = opening.slideRight === true;
    slideRef.current = {
      closedX: slideRight ? w / 4 : -w / 4,
      deltaX: (slideRight ? 1 : -1) * (w / 2 - 0.02),
    };
    leafAnglesRef.current = [];
  } else if (type === 'barn-door') {
    const slideRight = opening.slideRight === true;
    slideRef.current = {
      closedX: 0,
      deltaX: (slideRight ? 1 : -1) * w * 0.96,
    };
    leafAnglesRef.current = [];
  } else {
    leafAnglesRef.current = [];
  }

  // For double doors, left leaf swings toward -z? Use same side rule as single doors.
  const doubleLeftAngle = -z * 1.72;
  const doubleRightAngle = z * 1.72;

  useFrame((_, delta) => {
    const target = targetRef.current;
    const current = openFactorRef.current;
    const next = current + (target - current) * Math.min(1, delta * 10);
    openFactorRef.current = Math.abs(next - target) < 0.002 ? target : next;
    const factor = openFactorRef.current;
    leafRefs.current.forEach((leaf, index) => {
      if (!leaf) return;
      let angle = leafAnglesRef.current[index] ?? 0;
      if (type === 'double' || type === 'french') angle = index === 0 ? doubleLeftAngle : doubleRightAngle;
      leaf.rotation.y = angle * factor;
    });
    if (type === 'sliding' || type === 'closet-door') {
      const moving = leafRefs.current[1];
      if (moving) moving.position.x = slideRef.current.closedX + slideRef.current.deltaX * factor;
    }
    if (type === 'barn-door') {
      const panel = leafRefs.current[0];
      if (panel) panel.position.x = slideRef.current.closedX + slideRef.current.deltaX * factor;
    }
  });

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    if (!clickable) return;
    event.stopPropagation();
    onToggle();
  };

  /* ---------- Windows: standard, sliding, vertical, fixed and bath ---------- */
  if (isWindowLike(type)) {
    const frameW = 0.055;
    const cy = sill + h / 2;
    const isSliding = type === 'sliding-window' || type === 'bath-window';
    const isVertical = type === 'vertical-window';
    const isFixed = type === 'fixed-window';
    return (
      <group position={[opening.pos / 100, 0, 0]}>
        {/* casing */}
        <mesh position={[-w / 2 - 0.028, cy, 0]} castShadow>
          <boxGeometry args={[0.055, h + 0.02, frameD]} />
          <meshStandardMaterial color={TRIM} roughness={0.55} />
        </mesh>
        <mesh position={[w / 2 + 0.028, cy, 0]} castShadow>
          <boxGeometry args={[0.055, h + 0.02, frameD]} />
          <meshStandardMaterial color={TRIM} roughness={0.55} />
        </mesh>
        <mesh position={[0, sill + h + 0.028, 0]} castShadow>
          <boxGeometry args={[w + 0.11, 0.06, frameD]} />
          <meshStandardMaterial color={TRIM} roughness={0.55} />
        </mesh>
        <mesh position={[0, sill - 0.022, 0]} castShadow receiveShadow>
          <boxGeometry args={[w + 0.16, 0.04, frameD + 0.06]} />
          <meshStandardMaterial color={TRIM} roughness={0.5} />
        </mesh>
        {/* inner sash frame */}
        <mesh position={[-w / 2 + 0.03, cy, 0]}>
          <boxGeometry args={[frameW, h - 0.08, 0.07]} />
          <meshStandardMaterial color="#F2EDE5" roughness={0.42} />
        </mesh>
        <mesh position={[w / 2 - 0.03, cy, 0]}>
          <boxGeometry args={[frameW, h - 0.08, 0.07]} />
          <meshStandardMaterial color="#F2EDE5" roughness={0.42} />
        </mesh>
        <mesh position={[0, sill + 0.045, 0]}>
          <boxGeometry args={[w - 0.04, frameW, 0.07]} />
          <meshStandardMaterial color="#F2EDE5" roughness={0.42} />
        </mesh>
        <mesh position={[0, sill + h - 0.045, 0]}>
          <boxGeometry args={[w - 0.04, frameW, 0.07]} />
          <meshStandardMaterial color="#F2EDE5" roughness={0.42} />
        </mesh>
        {!isFixed && !isVertical && (
          <mesh position={[0, cy, 0]}>
            <boxGeometry args={[isSliding ? frameW * 1.15 : frameW, h - 0.08, 0.07]} />
            <meshStandardMaterial color="#F2EDE5" roughness={0.42} />
          </mesh>
        )}
        {!isFixed && !isSliding && (
          <mesh position={[0, cy, 0]}>
            <boxGeometry args={[w - 0.08, frameW * 0.8, 0.07]} />
            <meshStandardMaterial color="#F2EDE5" roughness={0.42} />
          </mesh>
        )}
        {isVertical && (
          <>
            <mesh position={[0, cy + h * 0.1, 0]}>
              <boxGeometry args={[w - 0.08, frameW * 0.7, 0.07]} />
              <meshStandardMaterial color="#F2EDE5" roughness={0.42} />
            </mesh>
            <mesh position={[0, cy + h * 0.1, 0.04]}>
              <boxGeometry args={[w * 0.35, 0.03, 0.02]} />
              <meshStandardMaterial color="#4E5B5D" roughness={0.4} metalness={0.5} />
            </mesh>
          </>
        )}
        <mesh position={[0, cy, 0]}>
          <boxGeometry args={[w - 0.1, h - 0.1, 0.014]} />
          <meshPhysicalMaterial
            color={GLASS}
            transparent
            opacity={0.3}
            roughness={0.04}
            metalness={0.12}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      </group>
    );
  }

  /* ---------- Open passage ---------- */
  if (type === 'opening') {
    const cy = sill + h / 2;
    const arched = opening.arched === true;
    return (
      <group position={[opening.pos / 100, 0, 0]}>
        <mesh position={[-w / 2 - 0.026, cy, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.055, h, frameD]} />
          <meshStandardMaterial color={TRIM} roughness={0.55} />
        </mesh>
        <mesh position={[w / 2 + 0.026, cy, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.055, h, frameD]} />
          <meshStandardMaterial color={TRIM} roughness={0.55} />
        </mesh>
        {!arched && (
          <mesh position={[0, sill + h + 0.03, 0]} castShadow>
            <boxGeometry args={[w + 0.11, 0.065, frameD]} />
            <meshStandardMaterial color={TRIM} roughness={0.55} />
          </mesh>
        )}
        {arched && <ArchTrim width={w} height={h} sill={sill} depth={t} />}
        <mesh position={[0, 0.006, 0]} receiveShadow>
          <boxGeometry args={[w + 0.02, 0.012, t + 0.02]} />
          <meshStandardMaterial color="#C9B89F" roughness={0.6} />
        </mesh>
      </group>
    );
  }

  /* ---------- Sliding closet doors (two wood panels) ---------- */
  if (type === 'closet-door') {
    const slideRight = opening.slideRight === true;
    const panelW = w / 2;
    const fixedX = slideRight ? -w / 4 : w / 4;
    const movingX = slideRight ? w / 4 : -w / 4;
    const wood = shadeDoor(DOOR, -0.06);
    return (
      <group position={[opening.pos / 100, 0, 0]} onClick={handleClick}>
        {[-1, 1].map((sx) => (
          <mesh key={sx} position={[sx * (w / 2 + 0.028), h / 2, 0]} castShadow>
            <boxGeometry args={[0.055, h + 0.02, frameD]} />
            <meshStandardMaterial color={TRIM} roughness={0.55} />
          </mesh>
        ))}
        <mesh position={[0, h + 0.03, 0]} castShadow>
          <boxGeometry args={[w + 0.12, 0.07, frameD]} />
          <meshStandardMaterial color={TRIM} roughness={0.55} />
        </mesh>
        <mesh position={[0, h - 0.035, 0]}>
          <boxGeometry args={[w, 0.045, 0.085]} />
          <meshStandardMaterial color="#B5B9B8" roughness={0.35} metalness={0.6} />
        </mesh>
        <mesh position={[0, 0.018, 0]} receiveShadow>
          <boxGeometry args={[w, 0.036, 0.085]} />
          <meshStandardMaterial color="#B5B9B8" roughness={0.35} metalness={0.6} />
        </mesh>
        <mesh position={[fixedX, h / 2, 0]} castShadow>
          <boxGeometry args={[panelW + 0.02, h - 0.06, 0.035]} />
          <meshStandardMaterial color={wood} roughness={0.6} />
        </mesh>
        {[-1, 1].map((sx) => (
          <mesh key={`cf-${sx}`} position={[fixedX + sx * (panelW / 2 - 0.06), h / 2, 0.022]} castShadow>
            <boxGeometry args={[0.05, h - 0.14, 0.014]} />
            <meshStandardMaterial color={shadeDoor(DOOR, -0.14)} roughness={0.62} />
          </mesh>
        ))}
        <group ref={(g) => { leafRefs.current[1] = g; }} position={[movingX, 0, 0.04]}>
          <mesh position={[0, h / 2, 0]} castShadow>
            <boxGeometry args={[panelW + 0.02, h - 0.06, 0.035]} />
            <meshStandardMaterial color={wood} roughness={0.6} />
          </mesh>
          {[-1, 1].map((sx) => (
            <mesh key={`cm-${sx}`} position={[sx * (panelW / 2 - 0.06), h / 2, 0.022]} castShadow>
              <boxGeometry args={[0.05, h - 0.14, 0.014]} />
              <meshStandardMaterial color={shadeDoor(DOOR, -0.14)} roughness={0.62} />
            </mesh>
          ))}
          <mesh position={[slideRight ? -panelW / 2 + 0.07 : panelW / 2 - 0.07, h * 0.45, 0.04]} castShadow>
            <boxGeometry args={[0.028, 0.18, 0.03]} />
            <meshStandardMaterial color="#6B6E6C" roughness={0.35} metalness={0.6} />
          </mesh>
        </group>
      </group>
    );
  }

  /* ---------- Single sliding barn door ---------- */
  if (type === 'barn-door') {
    const slideRight = opening.slideRight === true;
    const wood = '#8B6A4E';
    const zFace = t / 2 + 0.075;
    return (
      <group position={[opening.pos / 100, 0, 0]} onClick={handleClick}>
        {[-1, 1].map((sx) => (
          <mesh key={sx} position={[sx * (w / 2 + 0.026), h / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.055, h + 0.02, frameD]} />
            <meshStandardMaterial color={TRIM} roughness={0.55} />
          </mesh>
        ))}
        <mesh position={[0, h + 0.035, 0]} castShadow>
          <boxGeometry args={[w + 0.12, 0.07, frameD]} />
          <meshStandardMaterial color={TRIM} roughness={0.55} />
        </mesh>
        <mesh position={[0, 0.012, 0]} receiveShadow>
          <boxGeometry args={[w + 0.02, 0.024, t + 0.025]} />
          <meshStandardMaterial color="#B7A486" roughness={0.55} />
        </mesh>
        {/* rail and hangers on the room face */}
        <mesh position={[0, h + 0.11, zFace]} castShadow>
          <boxGeometry args={[w * 2.15, 0.055, 0.04]} />
          <meshStandardMaterial color="#3C4445" roughness={0.4} metalness={0.65} />
        </mesh>
        {[-0.28, 0.28].map((f) => (
          <mesh key={f} position={[f * w * 2, h + 0.075, zFace]} castShadow>
            <boxGeometry args={[0.05, 0.014, 0.07]} />
            <meshStandardMaterial color="#3C4445" roughness={0.4} metalness={0.65} />
          </mesh>
        ))}
        <group ref={(g) => { leafRefs.current[0] = g; }} position={[0, 0, 0]}>
          <RoundedBox args={[w - 0.02, h - 0.05, 0.05]} radius={0.012} smoothness={2} position={[0, h / 2 + 0.01, zFace]} castShadow receiveShadow>
            <meshStandardMaterial color={wood} roughness={0.62} />
          </RoundedBox>
          {[0.25, 0.74].map((fy) => (
            <mesh key={fy} position={[0, h * fy, zFace + 0.032]} castShadow>
              <boxGeometry args={[w - 0.13, 0.07, 0.02]} />
              <meshStandardMaterial color={shadeDoor(wood, -0.06)} roughness={0.66} />
            </mesh>
          ))}
          <mesh position={[0, h / 2 + 0.01, zFace + 0.032]} rotation={[0, 0, Math.atan2(h * 0.46, w - 0.16)]} castShadow>
            <boxGeometry args={[Math.hypot(w - 0.16, h * 0.46), 0.06, 0.018]} />
            <meshStandardMaterial color={shadeDoor(wood, -0.06)} roughness={0.66} />
          </mesh>
          {[-0.32, 0.32].map((f) => (
            <mesh key={f} position={[f * w, h + 0.075, zFace + 0.02]} castShadow>
              <boxGeometry args={[0.035, 0.16, 0.035]} />
              <meshStandardMaterial color="#3C4445" roughness={0.4} metalness={0.65} />
            </mesh>
          ))}
          <mesh position={[slideRight ? -w / 2 + 0.1 : w / 2 - 0.1, h * 0.46, zFace + 0.055]} castShadow>
            <boxGeometry args={[0.03, 0.26, 0.035]} />
            <meshStandardMaterial color="#3C4445" roughness={0.4} metalness={0.65} />
          </mesh>
        </group>
      </group>
    );
  }

  /* ---------- Sliding glass door ---------- */
  if (type === 'sliding') {
    const slideRight = opening.slideRight === true;
    const panelW = w / 2;
    const fixedX = slideRight ? -w / 4 : w / 4;
    const movingX = slideRight ? w / 4 : -w / 4;
    const frameD2 = 0.075;
    return (
      <group position={[opening.pos / 100, 0, 0]} onClick={handleClick}>
        {[-1, 1].map((sx) => (
          <mesh key={sx} position={[sx * (w / 2 + 0.028), sill + h / 2, 0]} castShadow>
            <boxGeometry args={[0.055, h + 0.03, frameD2 + t]} />
            <meshStandardMaterial color={TRIM} roughness={0.55} />
          </mesh>
        ))}
        <mesh position={[0, sill + h + 0.03, 0]} castShadow>
          <boxGeometry args={[w + 0.12, 0.07, frameD2 + t]} />
          <meshStandardMaterial color={TRIM} roughness={0.55} />
        </mesh>
        <mesh position={[0, 0.012, 0]} receiveShadow>
          <boxGeometry args={[w + 0.04, 0.024, t + 0.05]} />
          <meshStandardMaterial color="#9E9589" roughness={0.5} metalness={0.35} />
        </mesh>
        {/* top and bottom tracks */}
        <mesh position={[0, sill + h - 0.035, 0]}>
          <boxGeometry args={[w, 0.045, frameD2 + t * 0.7]} />
          <meshStandardMaterial color="#B5B9B8" roughness={0.35} metalness={0.6} />
        </mesh>
        <mesh position={[0, 0.035, 0]}>
          <boxGeometry args={[w, 0.035, frameD2 + t * 0.7]} />
          <meshStandardMaterial color="#B5B9B8" roughness={0.35} metalness={0.6} />
        </mesh>
        {/* fixed panel */}
        <mesh position={[fixedX, sill + h / 2, 0]}>
          <boxGeometry args={[panelW - 0.015, h - 0.08, 0.022]} />
          <meshPhysicalMaterial color={GLASS} transparent opacity={0.28} roughness={0.04} metalness={0.12} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
        {[-1, 1].map((sx) => (
          <mesh key={`ff-${sx}`} position={[fixedX + sx * (panelW / 2 - 0.02), sill + h / 2, 0]}>
            <boxGeometry args={[0.045, h - 0.07, 0.04]} />
            <meshStandardMaterial color="#4E5B5D" roughness={0.35} metalness={0.5} />
          </mesh>
        ))}
        <mesh position={[fixedX, sill + h - 0.065, 0]}>
          <boxGeometry args={[panelW, 0.05, 0.04]} />
          <meshStandardMaterial color="#4E5B5D" roughness={0.35} metalness={0.5} />
        </mesh>
        {/* moving panel */}
        <group ref={(g) => { leafRefs.current[1] = g; }} position={[movingX, 0, 0.032]}>
          <mesh position={[0, sill + h / 2, 0]}>
            <boxGeometry args={[panelW - 0.015, h - 0.08, 0.022]} />
            <meshPhysicalMaterial color={GLASS} transparent opacity={0.3} roughness={0.04} metalness={0.12} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
          {[-1, 1].map((sx) => (
            <Fragment key={`mf-${sx}`}>
              <mesh position={[sx * (panelW / 2 - 0.02), sill + h / 2, 0]}>
                <boxGeometry args={[0.045, h - 0.07, 0.04]} />
                <meshStandardMaterial color="#4E5B5D" roughness={0.35} metalness={0.5} />
              </mesh>
            </Fragment>
          ))}
          <mesh position={[0, sill + h - 0.065, 0]}>
            <boxGeometry args={[panelW, 0.05, 0.04]} />
            <meshStandardMaterial color="#4E5B5D" roughness={0.35} metalness={0.5} />
          </mesh>
          <mesh position={[0, sill + 0.06, 0]}>
            <boxGeometry args={[panelW, 0.05, 0.04]} />
            <meshStandardMaterial color="#4E5B5D" roughness={0.35} metalness={0.5} />
          </mesh>
        </group>
        {/* handle */}
        <mesh position={[movingX + (slideRight ? -panelW / 2 + 0.08 : panelW / 2 - 0.08), sill + h * 0.45, 0.085]} castShadow>
          <boxGeometry args={[0.035, 0.34, 0.04]} />
          <meshStandardMaterial color="#B7BDBC" roughness={0.28} metalness={0.75} />
        </mesh>
      </group>
    );
  }

  /* ---------- Hinged doors: single, double, panel ---------- */
  const cy = sill + h / 2;
  return (
    <group position={[opening.pos / 100, 0, 0]} onClick={handleClick}>
      {/* casing */}
      <mesh position={[-w / 2 - 0.028, cy, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.058, h + 0.02, frameD]} />
        <meshStandardMaterial color={TRIM} roughness={0.55} />
      </mesh>
      <mesh position={[w / 2 + 0.028, cy, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.058, h + 0.02, frameD]} />
        <meshStandardMaterial color={TRIM} roughness={0.55} />
      </mesh>
      <mesh position={[0, sill + h + 0.03, 0]} castShadow>
        <boxGeometry args={[w + 0.12, 0.065, frameD]} />
        <meshStandardMaterial color={TRIM} roughness={0.55} />
      </mesh>
      {sill < 0.02 && type !== 'panel' && (
        <mesh position={[0, 0.012, 0]} receiveShadow>
          <boxGeometry args={[w + 0.02, 0.024, t + 0.025]} />
          <meshStandardMaterial color="#B7A486" roughness={0.55} />
        </mesh>
      )}

      {type === 'double' || type === 'french' ? (
        <>
          <group ref={(g) => { leafRefs.current[0] = g; }} position={[-w / 2 + 0.04, sill, 0]}>
            <DoorLeaf width={doubleLeafW} height={h - 0.035} direction={1} color={DOOR} glass={type === 'french'} />
          </group>
          <group ref={(g) => { leafRefs.current[1] = g; }} position={[w / 2 - 0.04, sill, 0]}>
            <DoorLeaf width={doubleLeafW} height={h - 0.035} direction={-1} color={DOOR} glass={type === 'french'} />
          </group>
        </>
      ) : (
        <group ref={(g) => { leafRefs.current[0] = g; }} position={[singleHingeX + (hingeRight ? -0.04 : 0.04), sill, 0]}>
          <DoorLeaf width={w - 0.08} height={h - 0.035} direction={singleDir} color={DOOR} />
        </group>
      )}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Floors and ground                                                   */
/* ------------------------------------------------------------------ */

function RoomFloor({ room }: { room: Room }) {
  const product = getFlooringProduct(room.flooringId);
  const info = getFloorTexture(product);
  const geometry = useMemo(() => {
    const shape = new THREE.Shape(room.polygon.map((p) => new THREE.Vector2(p.x / 100, p.y / 100)));
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.075,
      bevelEnabled: false,
      curveSegments: 1,
    });
    geo.rotateX(Math.PI / 2);
    return geo;
  }, [room.polygon]);

  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <mesh geometry={geometry} position={[0, 0.012, 0]} receiveShadow castShadow={false}>
      <meshStandardMaterial
        map={info.texture}
        roughness={info.roughness}
        metalness={info.metalness}
        color="#ffffff"
      />
    </mesh>
  );
}

function SiteAndGround({ bounds }: { bounds: SceneBounds }) {
  return (
    <>
      <mesh position={[bounds.cx, -0.04, bounds.cz]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[160, 160]} />
        <meshStandardMaterial color="#C8D2C9" roughness={1} />
      </mesh>
      <mesh position={[bounds.cx, -0.028, bounds.cz]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[bounds.width + 2.4, bounds.depth + 2.4]} />
        <meshStandardMaterial color="#D6D2C5" roughness={0.95} />
      </mesh>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* First-person walkthrough                                            */
/* ------------------------------------------------------------------ */

function walkStart(project: Project, bounds: SceneBounds): { x: number; z: number } {
  const rooms = [...project.rooms].sort((a, b) => b.areaM2 - a.areaM2);
  if (rooms.length > 0) return { x: rooms[0].centroid.x / 100, z: rooms[0].centroid.y / 100 };
  const walls = project.walls.filter((w) => w.kind === 'wall');
  if (walls.length > 0) {
    const pts = walls.flatMap((w) => [{ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }]);
    const b = boundsOf(pts);
    return { x: (b.minX + b.maxX) / 200, z: (b.minY + b.maxY) / 200 };
  }
  return { x: bounds.cx, z: bounds.cz };
}

const WALK_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'ShiftLeft', 'ShiftRight',
]);

function canStand(xM: number, zM: number, project: Project, openDoors: Record<string, boolean>): boolean {
  const pt = { x: xM * 100, y: zM * 100 };
  const radius = 27;
  for (const wall of project.walls) {
    const len = wallLength(wall);
    let intervals: [number, number][];
    if (wall.kind === 'fence') {
      const gaps = project.openings.filter((o) => o.wallId === wall.id && o.type === 'fence-door');
      intervals = solidIntervals(wall, gaps);
    } else {
      const gaps = project.openings.filter((o) => {
        if (o.wallId !== wall.id) return false;
        if (o.type === 'opening') return true;
        if (isDoorLike(o.type)) {
          return !!openDoors[o.id];
        }
        return false;
      });
      intervals = solidIntervals(wall, gaps);
    }
    for (const [a, b] of intervals) {
      const p1 = pointOnWall(wall, a);
      const p2 = pointOnWall(wall, b);
      if (distToSegment(pt, p1, p2) < radius + wall.thickness / 2) return false;
    }
  }
  return true;
}

function WalkControls({
  project,
  openDoors,
  bounds,
  onExit,
}: {
  project: Project;
  openDoors: Record<string, boolean>;
  bounds: SceneBounds;
  onExit?: () => void;
}) {
  const { camera, gl } = useThree();
  const projectRef = useRef(project);
  const doorsRef = useRef(openDoors);
  const onExitRef = useRef(onExit);
  projectRef.current = project;
  doorsRef.current = openDoors;
  onExitRef.current = onExit;

  const yawRef = useRef(0);
  const pitchRef = useRef(0);
  const keysRef = useRef<Set<string>>(new Set());
  const draggingRef = useRef(false);
  const lastPointerRef = useRef({ x: 0, y: 0 });
  const startRef = useRef({ x: 0, z: 0 });

  useEffect(() => {
    const start = walkStart(projectRef.current, bounds);
    startRef.current = start;
    yawRef.current = 0;
    pitchRef.current = 0;
    const perspective = camera as THREE.PerspectiveCamera;
    perspective.fov = 78;
    perspective.near = 0.05;
    perspective.far = 220;
    camera.position.set(start.x, 1.62, start.z);
    camera.rotation.order = 'YXZ';
    camera.rotation.set(0, 0, 0, 'YXZ');
    perspective.updateProjectionMatrix();

    const dom = gl.domElement;
    dom.style.touchAction = 'none';
    dom.style.cursor = 'grab';

    const isTyping = (target: EventTarget | null) =>
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement ||
      (target instanceof HTMLElement && target.isContentEditable);

    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      draggingRef.current = true;
      lastPointerRef.current = { x: event.clientX, y: event.clientY };
      dom.style.cursor = 'grabbing';
      try {
        dom.setPointerCapture(event.pointerId);
      } catch {
        // Some browsers do not allow capture in embedded frames.
      }
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!draggingRef.current) return;
      const dx = event.clientX - lastPointerRef.current.x;
      const dy = event.clientY - lastPointerRef.current.y;
      lastPointerRef.current = { x: event.clientX, y: event.clientY };
      yawRef.current += dx * 0.0034;
      pitchRef.current = clamp(pitchRef.current - dy * 0.0029, -1.05, 1.05);
    };
    const endDrag = () => {
      draggingRef.current = false;
      dom.style.cursor = 'grab';
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTyping(event.target)) return;
      if (event.code === 'Escape') {
        keysRef.current.clear();
        onExitRef.current?.();
        return;
      }
      if (WALK_KEYS.has(event.code)) {
        keysRef.current.add(event.code);
        if (event.code.startsWith('Arrow')) event.preventDefault();
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      keysRef.current.delete(event.code);
    };
    const onBlur = () => {
      keysRef.current.clear();
      endDrag();
    };
    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerup', endDrag);
    dom.addEventListener('pointercancel', endDrag);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    return () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', endDrag);
      dom.removeEventListener('pointercancel', endDrag);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      dom.style.cursor = '';
      keysRef.current.clear();
      (camera as THREE.PerspectiveCamera).fov = 42;
      (camera as THREE.PerspectiveCamera).updateProjectionMatrix();
    };
    // The walkthrough resets when it is entered or when a different plan is loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera, gl, bounds.cx, bounds.cz, project.id]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const keys = keysRef.current;
    const forwardInput =
      (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    const strafeInput =
      (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);

    if (forwardInput !== 0 || strafeInput !== 0) {
      const yaw = yawRef.current;
      const fx = Math.sin(yaw);
      const fz = -Math.cos(yaw);
      const rx = Math.cos(yaw);
      const rz = Math.sin(yaw);
      let dx = fx * forwardInput + rx * strafeInput;
      let dz = fz * forwardInput + rz * strafeInput;
      const mag = Math.hypot(dx, dz) || 1;
      dx /= mag;
      dz /= mag;
      const fast = keys.has('ShiftLeft') || keys.has('ShiftRight');
      const step = (fast ? 4.2 : 2.15) * dt;
      const x = camera.position.x;
      const z = camera.position.z;
      const nx = x + dx * step;
      const nz = z + dz * step;
      if (canStand(nx, nz, projectRef.current, doorsRef.current)) {
        camera.position.x = nx;
        camera.position.z = nz;
      } else if (canStand(nx, z, projectRef.current, doorsRef.current)) {
        camera.position.x = nx;
      } else if (canStand(x, nz, projectRef.current, doorsRef.current)) {
        camera.position.z = nz;
      }
    }
    camera.position.y = 1.62;
    camera.rotation.set(pitchRef.current, -yawRef.current, 0, 'YXZ');
  });

  return null;
}

/* ------------------------------------------------------------------ */
/* Compass sync and scene                                              */
/* ------------------------------------------------------------------ */

function BearingReporter({ north, onBearing }: { north: number; onBearing: (rotation: number) => void }) {
  const vec = useMemo(() => new THREE.Vector3(), []);
  const last = useRef(999);
  useFrame(({ camera }) => {
    camera.getWorldDirection(vec);
    const bearing = (Math.atan2(vec.x, -vec.z) * 180) / Math.PI;
    const rotation = -(north + bearing);
    if (last.current === 999) {
      last.current = rotation;
      onBearing(rotation);
      return;
    }
    const diff = Math.abs(((rotation - last.current + 540) % 360) - 180);
    if (diff > 1.5) {
      last.current = rotation;
      onBearing(rotation);
    }
  });
  return null;
}

/**
 * Keeps the 3D view smooth on slower or high-resolution screens.
 * The pixel ratio drops when the frame rate falls, and the shadow map only
 * redraws when the model changes instead of on every frame.
 */
function RenderTuning({ project, openDoors }: { project: Project; openDoors: Record<string, boolean> }) {
  const gl = useThree((state) => state.gl);
  const setDpr = useThree((state) => state.setDpr);
  const sample = useRef({ time: 0, frames: 0 });

  useEffect(() => {
    gl.shadowMap.needsUpdate = true;
  }, [gl, project.walls, project.openings, project.furniture, project.rooms, project.plan?.visible, openDoors]);

  useFrame((state, delta) => {
    if (document.hidden) return;
    const s = sample.current;
    s.time += Math.min(delta, 0.25);
    s.frames += 1;
    if (s.time < 1.2) return;
    const fps = s.frames / s.time;
    s.time = 0;
    s.frames = 0;
    const dpr = state.viewport.dpr;
    if (fps < 38 && dpr > 0.72) {
      setDpr(Math.max(0.7, Math.round((dpr - 0.2) * 100) / 100));
    } else if (fps > 56 && dpr < 1.25) {
      setDpr(Math.min(1.25, Math.round((dpr + 0.1) * 100) / 100));
    }
  });

  return null;
}

export const Scene3D = memo(function Scene3D({ project, cameraPreset, cameraNonce, onExitWalk }: Scene3DProps) {
  const bounds = useMemo(() => computeBounds(project), [project.plan, project.walls]);
  const [openDoors, setOpenDoors] = useState<Record<string, boolean>>({});
  const [compassRot, setCompassRot] = useState(-project.north);
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const projectRef = useRef(project);
  projectRef.current = project;
  const isWalk = cameraPreset === 'walk';

  const toggleDoor = useCallback((id: string) => {
    setOpenDoors((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  // Open every door when the walkthrough starts, so the first step is never blocked.
  useEffect(() => {
    if (cameraPreset !== 'walk') return;
    const next: Record<string, boolean> = {};
    for (const o of projectRef.current.openings) {
      if (isDoorLike(o.type)) {
        next[o.id] = true;
      }
    }
    setOpenDoors((prev) => ({ ...prev, ...next }));
  }, [cameraPreset]);

  // Reset the compass when north changes.
  useEffect(() => {
    setCompassRot(-project.north);
  }, [project.north]);

  const openForWall = useMemo(() => {
    const map = new Map<string, Opening[]>();
    for (const o of project.openings) {
      const arr = map.get(o.wallId);
      if (arr) arr.push(o);
      else map.set(o.wallId, [o]);
    }
    return map;
  }, [project.openings]);

  const shadowRadius = Math.max(10, bounds.span * 0.8 + 3);
  const camCfg = cameraForPreset(cameraPreset === 'walk' ? 'orbit' : cameraPreset, bounds);

  return (
    <div className={`scene-shell ${isWalk ? 'is-walk' : ''}`}>
      <Canvas
        shadows
        dpr={[1, 1.25]}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          preserveDrawingBuffer: true,
          stencil: false,
        }}
        camera={{ fov: 42, near: 0.05, far: 240, position: camCfg.pos }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.06;
          gl.shadowMap.enabled = true;
          gl.shadowMap.type = THREE.PCFSoftShadowMap;
          // Shadows are re-rendered only when the model changes.
          gl.shadowMap.autoUpdate = false;
          gl.shadowMap.needsUpdate = true;
        }}
      >
        <RenderTuning project={project} openDoors={openDoors} />
        <color attach="background" args={['#DDE8E4']} />
        <fog attach="fog" args={['#DDE8E4', 34, 92]} />

        <hemisphereLight args={['#F1F6F8', '#8B8474', 0.88]} />
        <directionalLight
          castShadow
          position={[bounds.cx + bounds.span * 0.48, 14 + bounds.span * 0.25, bounds.cz + bounds.span * 0.6]}
          intensity={2.5}
          color="#FFF2DC"
          shadow-mapSize={[1024, 1024]}
          shadow-camera-left={-shadowRadius}
          shadow-camera-right={shadowRadius}
          shadow-camera-top={shadowRadius}
          shadow-camera-bottom={-shadowRadius}
          shadow-camera-near={0.5}
          shadow-camera-far={70}
          shadow-bias={-0.00035}
          shadow-normalBias={0.035}
        />
        <directionalLight position={[bounds.cx - bounds.span * 0.6, 9, bounds.cz - bounds.span * 0.5]} intensity={0.55} color="#D8E7F1" />
        <directionalLight position={[bounds.cx + 1, 5, bounds.cz - bounds.span * 0.9]} intensity={0.32} color="#FFFFFF" />

        <Environment resolution={128} frames={1}>
          <Lightformer form="rect" intensity={1.25} color="#FFF1D8" position={[0, 9, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[14, 14, 1]} />
          <Lightformer form="rect" intensity={0.55} color="#D5E6EE" position={[-9, 4, 3]} rotation={[0, Math.PI / 2, 0]} scale={[12, 6, 1]} />
          <Lightformer form="rect" intensity={0.45} color="#F6E6D2" position={[9, 4, -4]} rotation={[0, -Math.PI / 2, 0]} scale={[12, 6, 1]} />
        </Environment>

        <SiteAndGround bounds={bounds} />

        {project.rooms.map((room) => (
          <RoomFloor key={room.id} room={room} />
        ))}

        {project.walls.map((wall) => (
          <Wall3D
            key={wall.id}
            wall={wall}
            walls={project.walls}
            openings={openForWall.get(wall.id) ?? []}
            openDoors={openDoors}
            onToggleDoor={toggleDoor}
            interactive={!isWalk}
          />
        ))}

        {project.furniture.map((item) => (
          <Furniture3D key={item.id} item={item} />
        ))}

        {!isWalk && (
          <OrbitControls
            ref={controlsRef}
            makeDefault
            enableDamping
            dampingFactor={0.08}
            minDistance={2.2}
            maxDistance={Math.max(34, bounds.span * 3.2)}
            minPolarAngle={0.015}
            maxPolarAngle={Math.PI / 2 - 0.018}
          />
        )}

        <CameraRig preset={cameraPreset} nonce={cameraNonce} bounds={bounds} controlsRef={controlsRef} />
        {isWalk && <WalkControls project={project} openDoors={openDoors} bounds={bounds} onExit={onExitWalk} />}

        <BearingReporter north={project.north} onBearing={setCompassRot} />
      </Canvas>

      <div className="scene-top-left">
        <span className="scene-mode-chip">
          <span className="scene-mode-dot" />
          {isWalk ? 'Walkthrough · eye height 1.62 m' : '3D view · real-time'}
        </span>
      </div>

      <div className="scene-compass">
        <Compass rotationDeg={compassRot} size={64} title="Compass" />
      </div>

      <div className="scene-help">
        {isWalk
          ? 'Drag to look around · W A S D or arrows to move · Shift to walk faster · Esc to exit'
          : 'Drag to orbit · Right-drag to pan · Scroll to zoom · Click a door to open it'}
      </div>

      {isWalk && (
        <>
          <div className="walk-crosshair" aria-hidden="true" />
          <div className="walk-keys" aria-hidden="true">
            <span><b>W</b> forward</span>
            <span><b>A</b><b>S</b><b>D</b> move</span>
            <span><b>Shift</b> faster</span>
          </div>
          <button type="button" className="walk-exit" onClick={onExitWalk}>
            Exit walk <b>Esc</b>
          </button>
          <div className="walk-entry-hint">Doors are open so you can walk through. Use the Plan tab to change the layout.</div>
        </>
      )}
    </div>
  );
});
