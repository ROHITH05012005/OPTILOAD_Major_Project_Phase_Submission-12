import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Text, Edges } from '@react-three/drei';
import { CoGIndicator } from '../CoGIndicator';
import { LoadResult, PlacedItem, Truck } from '../../types';

const AnimatedBox: React.FC<{
  targetPosition: [number, number, number];
  args: [number, number, number];
  color: string;
  delay: number;
  name: string;
  city?: string;
}> = ({ targetPosition, args, color, delay, name, city }) => {
  const meshRef = useRef<any>(null);
  const [progress, setProgress] = useState(0);
  const maxProgress = 1.6 + delay;

  useFrame((_, delta) => {
    if (progress < maxProgress) {
      setProgress(Math.min(progress + delta * 2.2, maxProgress));
    }
  });

  const tRaw = Math.max(0, progress - delay);
  let currentY = targetPosition[1];
  let scaleY = 1.0;
  let scaleXZ = 1.0;
  let easedProgress = 1.0;

  if (tRaw < 1.0) {
    easedProgress = 1 - Math.pow(1 - tRaw, 3);
    const startY = targetPosition[1] + 350;
    currentY = startY + (targetPosition[1] - startY) * easedProgress;
    scaleY = 0.82 + 0.18 * easedProgress;
    scaleXZ = 0.82 + 0.18 * easedProgress;
  } else {
    const tau = tRaw - 1.0;
    const decay = Math.exp(-6.5 * tau);
    const oscillation = Math.sin(tau * 18.0);
    const bounceHeight = Math.max(0, oscillation * decay * 14.0);
    currentY = targetPosition[1] + bounceHeight;
    const squash = oscillation * decay * 0.12;
    scaleY = 1.0 - squash;
    scaleXZ = 1.0 + squash * 0.5;
    easedProgress = 1.0;
  }

  return (
    <group>
      <mesh
        ref={meshRef}
        position={[targetPosition[0], currentY, targetPosition[2]]}
        scale={[scaleXZ, scaleY, scaleXZ]}
        castShadow
        receiveShadow
      >
        <boxGeometry args={args} />
        <meshStandardMaterial
          color={color}
          transparent
          opacity={Math.min(easedProgress * 1.5, 0.92)}
          roughness={0.3}
          metalness={0.4}
        />
        <Edges color="#000000" threshold={15} />
      </mesh>

      {easedProgress > 0.95 && (
        <Text
          position={[targetPosition[0], targetPosition[1] + args[1] / 2 + 15, targetPosition[2]]}
          fontSize={10}
          color="#e2e8f0"
          anchorX="center"
          anchorY="middle"
          outlineWidth={0.5}
          outlineColor="#000000"
        >
          {name} {city ? `(${city})` : ''}
        </Text>
      )}
    </group>
  );
};

const LaserQualityScanner: React.FC<{
  active: boolean;
  truckLength: number;
  truckWidth: number;
  truckHeight: number;
  onComplete?: () => void;
}> = ({ active, truckLength, truckWidth, truckHeight, onComplete }) => {
  const scanZRef = useRef(0);
  const [scanZ, setScanZ] = useState(0);

  useFrame((_, delta) => {
    if (!active) {
      scanZRef.current = 0;
      return;
    }
    scanZRef.current += delta * 450;
    if (scanZRef.current > truckLength) {
      scanZRef.current = 0;
      onComplete?.();
    } else {
      setScanZ(scanZRef.current);
    }
  });

  if (!active) return null;

  return (
    <group position={[truckWidth / 2, truckHeight / 2 + 34, scanZ]}>
      <mesh>
        <planeGeometry args={[truckWidth * 1.05, truckHeight * 1.05]} />
        <meshBasicMaterial color="#06b6d4" transparent opacity={0.35} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, -truckHeight / 2, 0]}>
        <boxGeometry args={[truckWidth * 1.05, 3, 3]} />
        <meshBasicMaterial color="#22d3ee" />
      </mesh>
      <mesh position={[0, truckHeight / 2, 0]}>
        <boxGeometry args={[truckWidth * 1.05, 3, 3]} />
        <meshBasicMaterial color="#22d3ee" />
      </mesh>
      <pointLight color="#06b6d4" intensity={3} distance={200} />
    </group>
  );
};

const SmoothCameraController: React.FC<{
  targetPos: [number, number, number];
  lookTarget: [number, number, number];
}> = ({ targetPos, lookTarget }) => {
  const { camera } = useThree();
  const targetVec = useMemo(() => new THREE.Vector3(...targetPos), [targetPos[0], targetPos[1], targetPos[2]]);
  const lookVec = useMemo(() => new THREE.Vector3(...lookTarget), [lookTarget[0], lookTarget[1], lookTarget[2]]);

  useFrame((_, delta) => {
    camera.position.lerp(targetVec, Math.min(delta * 4.0, 0.2));
    camera.lookAt(lookVec);
  });

  return null;
};

const CameraSetup: React.FC<{ view: string; target: [number, number, number] }> = ({ view, target }) => {
  const { camera } = useThree();

  useEffect(() => {
    camera.lookAt(target[0], target[1], target[2]);
    camera.updateProjectionMatrix();
  }, [camera, view, target]);

  return null;
};

const TruckContainer: React.FC<{ dimensions: { l: number; w: number; h: number } }> = ({ dimensions }) => {
  const { l: trailerLength, w: trailerWidth, h: trailerHeight } = dimensions;

  return (
    <group>
      <mesh position={[0, -20, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[4000, 4000]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.9} />
      </mesh>

      {/* Truck Cab */}
      <group position={[trailerWidth / 2, 0, -180]}>
        <mesh position={[0, 90, 0]} castShadow receiveShadow>
          <boxGeometry args={[trailerWidth - 20, 180, 160]} />
          <meshStandardMaterial color="#dc2626" roughness={0.3} metalness={0.6} />
        </mesh>
        <mesh position={[0, 185, 10]} castShadow>
          <boxGeometry args={[trailerWidth - 20, 10, 140]} />
          <meshStandardMaterial color="#b91c1c" roughness={0.3} metalness={0.6} />
        </mesh>
        <mesh position={[0, 120, -78]} rotation={[0.2, 0, 0]} castShadow>
          <boxGeometry args={[trailerWidth - 25, 100, 4]} />
          <meshStandardMaterial color="#1e3a8a" transparent opacity={0.4} roughness={0.05} metalness={0.9} />
        </mesh>
        <mesh position={[-(trailerWidth / 2 - 10), 120, -20]} rotation={[0, -Math.PI / 2, 0]} castShadow>
          <boxGeometry args={[80, 60, 4]} />
          <meshStandardMaterial color="#1e3a8a" transparent opacity={0.3} />
        </mesh>
        <mesh position={[trailerWidth / 2 - 10, 120, -20]} rotation={[0, Math.PI / 2, 0]} castShadow>
          <boxGeometry args={[80, 60, 4]} />
          <meshStandardMaterial color="#1e3a8a" transparent opacity={0.3} />
        </mesh>
        <mesh position={[0, 50, -81]} castShadow>
          <boxGeometry args={[trailerWidth - 30, 80, 2]} />
          <meshStandardMaterial color="#1f2937" roughness={0.6} metalness={0.8} />
        </mesh>
        <mesh position={[-trailerWidth / 3, 40, -82]}>
          <boxGeometry args={[25, 15, 2]} />
          <meshStandardMaterial color="#fbbf24" emissive="#fbbf24" emissiveIntensity={0.5} />
        </mesh>
        <mesh position={[trailerWidth / 3, 40, -82]}>
          <boxGeometry args={[25, 15, 2]} />
          <meshStandardMaterial color="#fbbf24" emissive="#fbbf24" emissiveIntensity={0.5} />
        </mesh>
        <mesh position={[0, 15, -85]} castShadow>
          <boxGeometry args={[trailerWidth - 10, 25, 8]} />
          <meshStandardMaterial color="#374151" roughness={0.4} metalness={0.7} />
        </mesh>
      </group>

      {/* Chassis & Wheels */}
      <mesh position={[trailerWidth / 2, 10, trailerLength / 2]} castShadow>
        <boxGeometry args={[trailerWidth - 40, 15, trailerLength + 160]} />
        <meshStandardMaterial color="#1f2937" roughness={0.5} metalness={0.8} />
      </mesh>
      {[-140, 80, trailerLength - 80].map((zPos, zIdx) =>
        [-1, 1].map((side, i) => (
          <group key={`wheel-${zIdx}-${i}`} position={[trailerWidth / 2 + side * (trailerWidth / 2 + 10), 0, zPos]}>
            <mesh rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
              <cylinderGeometry args={[30, 30, 20, 32]} />
              <meshStandardMaterial color="#0f172a" roughness={0.8} />
            </mesh>
            <mesh rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[18, 18, 22, 32]} />
              <meshStandardMaterial color="#64748b" roughness={0.3} metalness={0.9} />
            </mesh>
          </group>
        ))
      )}

      {/* Trailer Container */}
      <group position={[0, 30, 0]}>
        <mesh position={[trailerWidth / 2, 0, trailerLength / 2]} receiveShadow>
          <boxGeometry args={[trailerWidth, 8, trailerLength]} />
          <meshStandardMaterial color="#475569" roughness={0.6} metalness={0.5} />
        </mesh>
        <mesh position={[trailerWidth / 2, trailerHeight / 2 + 4, trailerLength - 2]} castShadow receiveShadow>
          <boxGeometry args={[trailerWidth, trailerHeight, 4]} />
          <meshStandardMaterial color="#1e40af" roughness={0.4} metalness={0.6} />
        </mesh>
        <mesh position={[2, trailerHeight / 2 + 4, trailerLength / 2]} castShadow receiveShadow>
          <boxGeometry args={[4, trailerHeight, trailerLength - 4]} />
          <meshStandardMaterial color="#3b82f6" transparent opacity={0.25} roughness={0.3} metalness={0.5} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[trailerWidth - 2, trailerHeight / 2 + 4, trailerLength / 2]} castShadow receiveShadow>
          <boxGeometry args={[4, trailerHeight, trailerLength - 4]} />
          <meshStandardMaterial color="#3b82f6" transparent opacity={0.25} roughness={0.3} metalness={0.5} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[trailerWidth / 2, trailerHeight + 4, trailerLength / 2]} receiveShadow>
          <boxGeometry args={[trailerWidth - 4, 4, trailerLength - 4]} />
          <meshStandardMaterial color="#2563eb" transparent opacity={0.2} roughness={0.3} metalness={0.6} />
        </mesh>
        {[
          [8, 8],
          [trailerWidth - 8, 8],
          [8, trailerLength - 8],
          [trailerWidth - 8, trailerLength - 8],
        ].map((pos, i) => (
          <mesh key={`pillar-${i}`} position={[pos[0], trailerHeight / 2 + 4, pos[1]]} castShadow>
            <boxGeometry args={[8, trailerHeight, 8]} />
            <meshStandardMaterial color="#1e293b" roughness={0.4} metalness={0.8} />
          </mesh>
        ))}
        <mesh position={[trailerWidth * 0.3, trailerHeight / 2 + 4, trailerLength - 1]}>
          <boxGeometry args={[20, 8, 4]} />
          <meshStandardMaterial color="#fbbf24" roughness={0.2} metalness={0.9} />
        </mesh>
        <mesh position={[trailerWidth * 0.7, trailerHeight / 2 + 4, trailerLength - 1]}>
          <boxGeometry args={[20, 8, 4]} />
          <meshStandardMaterial color="#fbbf24" roughness={0.2} metalness={0.9} />
        </mesh>
      </group>
    </group>
  );
};

export interface TruckSceneProps {
  truck: Truck;
  result: LoadResult;
  loadingSequence: PlacedItem[];
  visibleCount: number;
  playMode: boolean;
  animateItems: boolean;
  cameraView: 'isometric' | 'top' | 'front' | 'side';
  autoRotate: boolean;
  isScanning: boolean;
  onScanComplete: () => void;
  focusCoG: boolean;
  focusedItemUuid: string | null;
}

export const TruckScene: React.FC<TruckSceneProps> = ({
  truck,
  result,
  loadingSequence,
  visibleCount,
  playMode,
  animateItems,
  cameraView,
  autoRotate,
  isScanning,
  onScanComplete,
  focusCoG,
  focusedItemUuid,
}) => {
  const { length: l, width: w, height: h } = truck.dimensions;
  const cameraPos: [number, number, number] =
    cameraView === 'top'
      ? [w / 2, Math.max(l, w) * 2.5, l / 2]
      : cameraView === 'front'
        ? [w / 2, h * 1.2, -400]
        : cameraView === 'side'
          ? [w * 4, h * 1.2, l / 2]
          : [w * 2.5, h * 2, l * 0.3];

  return (
    <Canvas camera={{ position: cameraPos, fov: 50, up: [0, 1, 0] }} shadows gl={{ antialias: true, alpha: false }}>
      <SmoothCameraController targetPos={cameraPos} lookTarget={[w / 2, h / 2, l / 2]} />
      <color attach="background" args={['#f1f5f9']} />
      <ambientLight intensity={0.7} />
      <directionalLight
        position={[400, 600, 300]}
        intensity={1.8}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-far={2000}
        shadow-camera-left={-800}
        shadow-camera-right={800}
        shadow-camera-top={800}
        shadow-camera-bottom={-800}
      />
      <directionalLight position={[-300, 400, 200]} intensity={0.6} />
      <hemisphereLight args={['#ffffff', '#94a3b8', 0.5]} />
      <CameraSetup view={cameraView} target={[w / 2, 30, l / 2]} />
      <OrbitControls
        target={[w / 2, 30, l / 2]}
        autoRotate={autoRotate && cameraView === 'isometric'}
        autoRotateSpeed={1.5}
        enableDamping
        dampingFactor={0.05}
        minDistance={400}
        maxDistance={2000}
      />
      <TruckContainer dimensions={{ l, w, h }} />
      <LaserQualityScanner
        active={isScanning}
        truckLength={l}
        truckWidth={w}
        truckHeight={h}
        onComplete={onScanComplete}
      />
      {!focusCoG &&
        loadingSequence
          .slice(0, visibleCount)
          .filter((item) => !focusedItemUuid || item.uuid === focusedItemUuid)
          .map((item, index) => (
            <AnimatedBox
              key={item.uuid}
              targetPosition={[
                item.position[2] + item.dimensions.width / 2,
                item.position[1] + item.dimensions.height / 2 + 34,
                item.position[0] + item.dimensions.length / 2,
              ]}
              args={[item.dimensions.width, item.dimensions.height, item.dimensions.length]}
              color={item.color}
              delay={playMode ? 0 : animateItems ? index * 0.015 : 0}
              name={item.name}
              city={item.city}
            />
          ))}
      {result.centerOfGravity && (
        <CoGIndicator cog={result.centerOfGravity} floorOffset={34} radius={focusCoG ? 24 : 12} emphasized={focusCoG} />
      )}
      <gridHelper args={[2500, 50, '#cbd5e1', '#e2e8f0']} position={[0, -5, 0]} />
    </Canvas>
  );
};

export default TruckScene;
