import React, { useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Environment, Edges } from '@react-three/drei';
import { CoGIndicator } from '../CoGIndicator';
import { LoadResult, PlacedItem, Truck } from '../../types';

const SeaAnimatedBox: React.FC<{
  targetPosition: [number, number, number];
  args: [number, number, number];
  color: string;
  delay: number;
  name: string;
}> = ({ targetPosition, args, color, delay, name }) => {
  const [progress, setProgress] = useState(0);
  const maxProgress = 1 + delay;

  useFrame((_, delta) => {
    if (progress < maxProgress) {
      setProgress(Math.min(progress + delta * 1.5, maxProgress));
    }
  });

  const t = Math.max(0, Math.min(progress - delay, 1));
  const easedProgress = 1 - Math.pow(1 - t, 3);
  const startY = targetPosition[1] + 1000;
  const currentY = startY + (targetPosition[1] - startY) * easedProgress;
  const scale = 0.5 + 0.5 * easedProgress;

  const lower = name.toLowerCase();
  const renderCargoModel = () => {
    if (lower.includes('coil')) {
      return (
        <group rotation={[Math.PI / 2, 0, 0]}>
          <mesh castShadow>
            <torusGeometry args={[args[0] * 0.38, args[0] * 0.16, 12, 24]} />
            <meshStandardMaterial color={color} roughness={0.4} metalness={0.6} />
          </mesh>
          <mesh>
            <cylinderGeometry args={[args[0] * 0.18, args[0] * 0.18, args[1] * 0.8, 12]} />
            <meshStandardMaterial color="#222222" roughness={0.8} />
          </mesh>
        </group>
      );
    }
    if (lower.includes('turbine')) {
      return (
        <group>
          <mesh position={[0, -args[1] * 0.4, 0]} castShadow>
            <boxGeometry args={[args[0], args[1] * 0.2, args[2]]} />
            <meshStandardMaterial color="#475569" roughness={0.6} metalness={0.8} />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 2]} castShadow position={[0, args[1] * 0.1, 0]}>
            <cylinderGeometry args={[args[1] * 0.38, args[1] * 0.38, args[0] * 0.85, 16]} />
            <meshStandardMaterial color={color} roughness={0.3} metalness={0.7} />
          </mesh>
          <mesh position={[args[0] * 0.38, args[1] * 0.1, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[args[1] * 0.42, args[1] * 0.42, args[0] * 0.1, 16]} />
            <meshStandardMaterial color="#0f172a" roughness={0.2} metalness={0.9} />
          </mesh>
        </group>
      );
    }
    return (
      <mesh castShadow>
        <boxGeometry args={args} />
        <meshStandardMaterial color={color} roughness={lower.includes('crate') ? 0.95 : 0.35} metalness={lower.includes('crate') ? 0.05 : 0.55} />
        <Edges color={lower.includes('crate') ? '#3f2e1f' : '#ffffff'} threshold={15} />
      </mesh>
    );
  };

  return (
    <group position={[targetPosition[0], currentY, targetPosition[2]]} scale={[scale, scale, scale]}>
      {renderCargoModel()}
    </group>
  );
};

const createHullGeometry = (L: number, B: number, D: number) => {
  const geo = new THREE.BoxGeometry(B, D, L, 12, 12, 40);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    const z = pos.getZ(i);
    const zn = z / (L / 2);
    let wf = 1;
    if (zn > 0.25) {
      const t = (zn - 0.25) / 0.75;
      wf = 1 - Math.pow(t, 1.4) * 0.98;
      if (y > D * 0.16) y += Math.pow(t, 2) * (D * 0.14);
      if (y < -D * 0.11) y += Math.pow(t, 2.5) * (D * 0.38);
    }
    if (zn < -0.6) {
      wf *= 1 - (Math.abs(zn + 0.6) / 0.4) * 0.2;
    }
    if (zn > 0.75 && y < -D * 0.27) {
      const b = (zn - 0.75) / 0.25;
      y -= Math.sin(b * Math.PI) * (D * 0.1);
      wf += Math.sin(b * Math.PI) * 0.15;
    }
    if (y < -D * 0.11) {
      const bf = Math.abs(y + D * 0.11) / (D / 2 - D * 0.11);
      wf *= 1 - bf * 0.3;
      y -= Math.pow(Math.abs(x) / (B / 2), 2) * (D * 0.14);
    }
    x *= wf;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
};

const AnimatedOcean: React.FC<{ centerX: number; centerZ: number; h: number; L: number }> = ({ centerX, centerZ, h, L }) => {
  const geomRef = useRef<THREE.BufferGeometry>(null);

  useFrame((state) => {
    const time = state.clock.getElapsedTime();
    if (geomRef.current) {
      const pos = geomRef.current.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const wave =
          Math.sin(x * 0.05 + time * 1.5) * (h * 0.04) +
          Math.cos(y * 0.05 + time * 1.8) * (h * 0.03) +
          Math.sin((x + y) * 0.03 + time * 1.0) * (h * 0.025);
        pos.setZ(i, wave);
      }
      pos.needsUpdate = true;
      geomRef.current.computeVertexNormals();
    }
  });

  return (
    <mesh position={[centerX, -h * 0.65, centerZ]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry ref={geomRef} args={[L * 5, L * 5, 80, 80]} />
      <meshPhysicalMaterial color="#082f49" metalness={0.9} roughness={0.1} transmission={0.6} thickness={20} transparent opacity={0.85} side={THREE.DoubleSide} />
    </mesh>
  );
};

const VesselHull: React.FC<{ dimensions: { l: number; w: number; h: number } }> = ({ dimensions }) => {
  const { l, w, h } = dimensions;
  const L = l * 1.7;
  const B = w * 1.6;
  const D = h * 2.0;
  const centerX = w / 2;
  const centerY = h * 0.45;
  const centerZ = l / 2;

  const shipRef = useRef<THREE.Group>(null);
  const propRef = useRef<THREE.Group>(null);
  const radarRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    const time = state.clock.getElapsedTime();
    if (shipRef.current) {
      shipRef.current.position.y = Math.sin(time) * (h * 0.02) + Math.sin(time * 1.3) * (h * 0.008);
      shipRef.current.rotation.z = Math.sin(time * 0.4) * 0.008;
      shipRef.current.rotation.x = Math.sin(time * 0.6) * 0.004;
    }
    if (propRef.current) propRef.current.rotation.x += 0.08;
    if (radarRef.current) radarRef.current.rotation.y += 0.025;
  });

  const hullGeo = useMemo(() => createHullGeometry(L, B, D), [L, B, D]);
  const glassHull = useMemo(() => new THREE.MeshPhysicalMaterial({ color: 0xd0ecff, transmission: 0.85, opacity: 0.45, metalness: 0.1, roughness: 0.1, ior: 1.5, side: THREE.DoubleSide, transparent: true, depthWrite: false }), []);
  const holdWallMat = useMemo(() => new THREE.MeshStandardMaterial({ color: 0x5a4a3a, roughness: 0.8, metalness: 0.2, side: THREE.DoubleSide, transparent: true, opacity: 0.15, depthWrite: false }), []);

  return (
    <group>
      <AnimatedOcean centerX={centerX} centerZ={centerZ} h={h} L={L} />
      <pointLight position={[centerX, h * 0.6, centerZ]} intensity={8} distance={l * 2} color="#ffedd5" />
      <mesh position={[centerX, -h * 0.69, centerZ - L * 0.55]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[B * 1.5, L * 0.4]} />
        <meshStandardMaterial color="#e0f2fe" transparent opacity={0.25} roughness={0.9} />
      </mesh>
      <group ref={shipRef} position={[centerX, 0, centerZ]}>
        <mesh geometry={hullGeo} material={glassHull} castShadow receiveShadow position={[0, centerY, 0]} />
        <mesh position={[0, centerY - D * 0.48, 0]} castShadow>
          <boxGeometry args={[B * 0.08, D * 0.04, L * 0.98]} />
          <meshStandardMaterial color="#1e2126" roughness={0.7} metalness={0.8} />
        </mesh>
        {Array.from({ length: 15 }).map((_, i) => {
          const zPos = -L / 2 + (i + 0.5) * (L / 15);
          const xn = zPos / (L / 2);
          let scaleW = 1;
          if (xn > 0.25) scaleW = 1 - Math.pow((xn - 0.25) / 0.75, 1.4) * 0.95;
          if (xn < -0.6) scaleW *= 0.85;
          return (
            <mesh key={`rib-${i}`} position={[0, centerY, zPos]} scale={[scaleW, 1, 1]}>
              <boxGeometry args={[B * 0.96, D * 0.96, L * 0.005]} />
              <meshStandardMaterial color="#3a3d42" roughness={0.6} metalness={0.9} side={THREE.DoubleSide} wireframe />
            </mesh>
          );
        })}
        <group>
          <mesh position={[0, -0.05, 0]} receiveShadow>
            <boxGeometry args={[w, 0.1, l]} />
            <meshStandardMaterial color="#8B7355" roughness={0.85} metalness={0.1} />
          </mesh>
          {Array.from({ length: 10 }).map((_, i) => (
            <mesh key={`plank-${i}`} position={[0, 0.01, -l / 2 + (i + 0.5) * (l / 10)]} receiveShadow>
              <boxGeometry args={[w, 0.02, l / 10 - 0.02]} />
              <meshStandardMaterial color="#7a6545" roughness={0.9} />
            </mesh>
          ))}
          <mesh position={[-w / 2 - 0.1, h / 2, 0]} castShadow material={holdWallMat}><boxGeometry args={[0.2, h, l]} /></mesh>
          <mesh position={[w / 2 + 0.1, h / 2, 0]} castShadow material={holdWallMat}><boxGeometry args={[0.2, h, l]} /></mesh>
          <mesh position={[0, h / 2, -l / 2 - 0.1]} castShadow material={holdWallMat}><boxGeometry args={[w, h, 0.2]} /></mesh>
          <mesh position={[0, h / 2, l / 2 + 0.1]} castShadow material={holdWallMat}><boxGeometry args={[w, h, 0.2]} /></mesh>
          <mesh position={[0, h + 0.15, 0]}>
            <boxGeometry args={[w + 0.3, 0.3, l + 0.3]} />
            <meshStandardMaterial color="#1e293b" roughness={0.7} />
            <Edges color="#0f172a" />
          </mesh>
        </group>
        <group position={[0, centerY + D * 0.1, L * 0.42]}>
          <mesh castShadow><boxGeometry args={[B * 0.6, D * 0.2, L * 0.12]} /><meshStandardMaterial color="#475569" roughness={0.5} /></mesh>
          <group position={[-B * 0.32, -D * 0.15, -L * 0.02]} rotation={[0.2, 0, 0.3]}>
            <mesh castShadow><boxGeometry args={[B * 0.06, D * 0.2, B * 0.06]} /><meshStandardMaterial color="#0f172a" metalness={0.9} /></mesh>
          </group>
          <group position={[B * 0.32, -D * 0.15, -L * 0.02]} rotation={[0.2, 0, -0.3]}>
            <mesh castShadow><boxGeometry args={[B * 0.06, D * 0.2, B * 0.06]} /><meshStandardMaterial color="#0f172a" metalness={0.9} /></mesh>
          </group>
        </group>
        <group position={[0, centerY, -L * 0.4]}>
          <mesh position={[0, D * 0.18, 0]} castShadow><boxGeometry args={[B * 0.85, D * 0.22, L * 0.15]} /><meshStandardMaterial color="#f8fafc" roughness={0.25} /></mesh>
          <mesh position={[0, D * 0.4, 0]} castShadow><boxGeometry args={[B * 0.75, D * 0.22, L * 0.13]} /><meshStandardMaterial color="#f8fafc" roughness={0.25} /></mesh>
          <group position={[0, D * 0.62, 0]}>
            <mesh castShadow><boxGeometry args={[B * 0.88, D * 0.22, L * 0.1]} /><meshStandardMaterial color="#f8fafc" roughness={0.2} /></mesh>
            <mesh position={[0, 0, L * 0.051]}><boxGeometry args={[B * 0.8, D * 0.1, 0.1]} /><meshStandardMaterial color="#0284c7" transparent opacity={0.65} metalness={0.9} roughness={0.05} /></mesh>
          </group>
          <group position={[0, D * 0.62, -L * 0.085]}>
            <mesh castShadow><boxGeometry args={[B * 0.16, D * 0.45, L * 0.06]} /><meshStandardMaterial color="#dc2626" roughness={0.4} metalness={0.4} /></mesh>
            <mesh position={[0, D * 0.23, 0]}><boxGeometry args={[B * 0.17, D * 0.06, L * 0.07]} /><meshStandardMaterial color="#0f172a" roughness={0.8} /></mesh>
          </group>
          <mesh ref={radarRef} position={[0, D * 0.8, 0]} castShadow>
            <boxGeometry args={[B * 0.2, D * 0.05, L * 0.02]} />
            <meshStandardMaterial color="#ffffff" emissive="#00aaff" emissiveIntensity={0.3} />
          </mesh>
        </group>
        <group ref={propRef} position={[0, centerY - D * 0.45, -L * 0.49]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[B * 0.03, B * 0.03, L * 0.04, 16]} />
            <meshStandardMaterial color="#1e2126" roughness={0.7} metalness={0.8} />
          </mesh>
          {Array.from({ length: 4 }).map((_, i) => (
            <mesh key={`blade-${i}`} rotation={[0, 0, (i * Math.PI) / 2]} castShadow>
              <boxGeometry args={[B * 0.015, B * 0.14, B * 0.04]} />
              <meshStandardMaterial color="#1e2126" roughness={0.7} metalness={0.8} />
            </mesh>
          ))}
        </group>
        <mesh position={[0, centerY - D * 0.4, -L * 0.5]} castShadow>
          <boxGeometry args={[B * 0.01, D * 0.22, L * 0.05]} />
          <meshStandardMaterial color="#1e2126" roughness={0.7} metalness={0.8} />
        </mesh>
      </group>
    </group>
  );
};

export interface SeaSceneProps {
  vessel: Truck;
  loadResult: LoadResult | null;
  loadingSequence: PlacedItem[];
  visibleCount: number;
  playMode: boolean;
  focusCoG: boolean;
  isDarkMode: boolean;
}

export const SeaScene: React.FC<SeaSceneProps> = ({
  vessel,
  loadResult,
  loadingSequence,
  visibleCount,
  playMode,
  focusCoG,
  isDarkMode,
}) => (
  <Canvas shadows camera={{ position: [1500, 1000, 1500], fov: 45, far: 20000 }}>
    <color attach="background" args={[isDarkMode ? '#090d16' : '#1e293b']} />
    <OrbitControls makeDefault target={[vessel.dimensions.width / 2, 0, vessel.dimensions.length / 2]} />
    <Environment preset="city" />
    <ambientLight intensity={0.7} />
    <directionalLight position={[-2000, 2000, -2000]} intensity={1} />
    <VesselHull dimensions={{ l: vessel.dimensions.length, w: vessel.dimensions.width, h: vessel.dimensions.height }} />
    {!focusCoG &&
      loadingSequence.slice(0, visibleCount).map((item, index) => (
        <SeaAnimatedBox
          key={item.uuid}
          targetPosition={[
            item.position[2] + item.dimensions.width / 2,
            item.position[1] + item.dimensions.height / 2,
            item.position[0] + item.dimensions.length / 2,
          ]}
          args={[item.dimensions.width, item.dimensions.height, item.dimensions.length]}
          color={item.color}
          delay={playMode ? 0 : Math.min(index * 0.02, 1.0)}
          name={item.name}
        />
      ))}
    {loadResult?.centerOfGravity && (
      <CoGIndicator cog={loadResult.centerOfGravity} radius={focusCoG ? 40 : 25} emphasized={focusCoG} />
    )}
  </Canvas>
);

export default SeaScene;
