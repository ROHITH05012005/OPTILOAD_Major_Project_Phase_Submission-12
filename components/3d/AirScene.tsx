import React, { useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Text, PerspectiveCamera, Edges } from '@react-three/drei';
import { CoGIndicator } from '../CoGIndicator';
import { LoadResult, PlacedItem, Truck } from '../../types';

const AMJContainer: React.FC<{ args: [number, number, number]; color: string }> = ({ args, color }) => {
  const [w, h, d] = args;
  return (
    <group>
      <mesh castShadow position={[-w * 0.1, 0, 0]}>
        <boxGeometry args={[w * 0.8, h, d]} />
        <meshStandardMaterial color={color} roughness={0.4} metalness={0.5} />
      </mesh>
      <mesh rotation={[0, 0, Math.PI / 2]} position={[w * 0.3, 0, 0]} castShadow>
        <cylinderGeometry args={[h / 2, h / 2, w * 0.1, 16]} />
        <meshStandardMaterial color={color} roughness={0.4} metalness={0.5} />
      </mesh>
      <mesh rotation={[0, 0, -Math.PI / 2]} position={[w * 0.35, 0, 0]} castShadow>
        <sphereGeometry args={[h / 2, 16, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#888888" roughness={0.3} metalness={0.6} />
      </mesh>
      <Text position={[0, 0, d / 2 + 0.02]} fontSize={h * 0.22} color="#333333" anchorX="center" anchorY="middle">
        AMJ
      </Text>
    </group>
  );
};

const NetPallet: React.FC<{ args: [number, number, number]; color: string }> = ({ args, color }) => {
  const [w, h, d] = args;
  return (
    <group>
      <mesh position={[0, -h / 2 + 0.075, 0]} castShadow>
        <boxGeometry args={[w, 0.15, d]} />
        <meshStandardMaterial color="#8B7355" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.075, 0]} castShadow>
        <boxGeometry args={[w * 0.85, h - 0.15, d * 0.85]} />
        <meshStandardMaterial color={color} roughness={0.7} />
      </mesh>
      <mesh position={[0, 0.075, 0]}>
        <boxGeometry args={[w * 0.9, h - 0.12, d * 0.9]} />
        <meshStandardMaterial color="#22aa44" wireframe transparent opacity={0.4} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
};

const BlueVehicle: React.FC<{ args: [number, number, number] }> = ({ args }) => {
  const [w, h, d] = args;
  return (
    <group>
      <mesh position={[0, -h * 0.1, 0]} castShadow>
        <boxGeometry args={[w, h * 0.5, d]} />
        <meshStandardMaterial color="#2244cc" roughness={0.3} metalness={0.4} />
      </mesh>
      <mesh position={[w * 0.2, h * 0.25, 0]} castShadow>
        <boxGeometry args={[w * 0.4, h * 0.4, d * 0.9]} />
        <meshStandardMaterial color="#2244cc" roughness={0.3} metalness={0.4} />
      </mesh>
      <mesh position={[w * 0.405, h * 0.28, 0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[d * 0.8, h * 0.35]} />
        <meshStandardMaterial color="#88ccff" roughness={0.1} metalness={0.9} transparent opacity={0.7} />
      </mesh>
      {[-w * 0.3, w * 0.3].map((x, i) =>
        [-d * 0.5, d * 0.5].map((z, j) => (
          <mesh key={`wheel-${i}-${j}`} position={[x, -h * 0.3, z]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[h * 0.2, h * 0.2, d * 0.15, 16]} />
            <meshStandardMaterial color="#222222" roughness={0.9} />
          </mesh>
        ))
      )}
      <mesh position={[-w * 0.1, h * 0.45, 0]}>
        <sphereGeometry args={[h * 0.08, 8, 8]} />
        <meshStandardMaterial color="#ffcc00" emissive="#ffaa00" emissiveIntensity={1} />
      </mesh>
    </group>
  );
};

const AvionicsRack: React.FC<{ args: [number, number, number]; color: string }> = ({ args, color }) => {
  const [w, h, d] = args;
  return (
    <group>
      <mesh castShadow>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color={color} roughness={0.2} metalness={0.8} />
      </mesh>
      {Array.from({ length: 4 }).map((_, idx) => (
        <mesh key={`panel-${idx}`} position={[w / 2 + 0.02, h * 0.3 - idx * (h * 0.2), 0]} rotation={[0, Math.PI / 2, 0]}>
          <planeGeometry args={[d * 0.8, h * 0.12]} />
          <meshStandardMaterial color="#111" emissive={idx % 2 === 0 ? '#00ff66' : '#00aaff'} emissiveIntensity={0.8} />
        </mesh>
      ))}
    </group>
  );
};

const AirAnimatedBox: React.FC<{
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
  const startY = targetPosition[1] + 500;
  const currentY = startY + (targetPosition[1] - startY) * easedProgress;
  const scale = 0.5 + 0.5 * easedProgress;

  const nameLower = name.toLowerCase();
  const renderCargoModel = () => {
    if (nameLower.includes('amj')) return <AMJContainer args={args} color={color} />;
    if (nameLower.includes('parts') || nameLower.includes('engine') || nameLower.includes('satellite') || nameLower.includes('avionics')) {
      return <AvionicsRack args={args} color={color} />;
    }
    if (nameLower.includes('vehicle') || nameLower.includes('car') || nameLower.includes('truck')) {
      return <BlueVehicle args={args} />;
    }
    if (nameLower.includes('pallet') || nameLower.includes('net') || nameLower.includes('supplies') || nameLower.includes('pkg')) {
      return <NetPallet args={args} color={color} />;
    }
    return (
      <group>
        <mesh castShadow>
          <boxGeometry args={args} />
          <meshStandardMaterial color={color} transparent opacity={0.9} roughness={0.2} metalness={0.5} />
          <Edges color="#ffffff" threshold={15} />
        </mesh>
        <Text position={[0, args[1] / 2 + 1, 0]} fontSize={args[1] * 0.15 || 8} color="white" anchorX="center" outlineWidth={0.2} outlineColor="black">
          {name}
        </Text>
      </group>
    );
  };

  return (
    <group position={[targetPosition[0], currentY, targetPosition[2]]} scale={[scale, scale, scale]}>
      {renderCargoModel()}
    </group>
  );
};

const Engine: React.FC<{ position: [number, number, number]; rotationZ?: number }> = ({ position, rotationZ = 0 }) => {
  const cowlGeo = useMemo(() => {
    const points = [];
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      const r = 1.2 * Math.sin(t * Math.PI) * 0.9 + 0.3;
      points.push(new THREE.Vector2(r, t * 5));
    }
    const geo = new THREE.LatheGeometry(points, 24);
    geo.rotateZ(Math.PI / 2);
    return geo;
  }, []);

  return (
    <group position={position} rotation={[0, 0, rotationZ]}>
      <mesh geometry={cowlGeo}>
        <meshStandardMaterial color="#cccccc" roughness={0.3} metalness={0.6} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[2.5, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
        <torusGeometry args={[1.1, 0.15, 12, 24]} />
        <meshStandardMaterial color="#333344" roughness={0.5} metalness={0.7} />
      </mesh>
      <mesh position={[-2.5, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <coneGeometry args={[0.9, 1.5, 24, 1, true]} />
        <meshStandardMaterial color="#553322" roughness={0.9} emissive="#ff4400" emissiveIntensity={0.4} />
      </mesh>
      <mesh position={[0, 1.4, 0]}>
        <boxGeometry args={[1.5, 0.25, 0.6]} />
        <meshStandardMaterial color="#888899" roughness={0.3} metalness={0.8} />
      </mesh>
    </group>
  );
};

const PlaneContainer: React.FC<{ dimensions: { l: number; w: number; h: number }; pitchAngle?: number }> = ({ dimensions, pitchAngle = 0 }) => {
  const { l, w, h } = dimensions;
  const aircraftGroupRef = useRef<any>(null);

  useFrame((state, delta) => {
    if (aircraftGroupRef.current) {
      const floatPitch = Math.sin(state.clock.elapsedTime * 1.5) * 0.003;
      aircraftGroupRef.current.rotation.z = THREE.MathUtils.lerp(aircraftGroupRef.current.rotation.z, pitchAngle + floatPitch, delta * 2.5);
    }
  });

  const wingGeo = useMemo(() => {
    const span = 26;
    const rootChord = 8;
    const sweepAngle = 0.5;
    const dihedral = 0.15;
    const geo = new THREE.BufferGeometry();
    const vertices: number[] = [];
    const indices: number[] = [];
    const segments = 20;
    const airfoilPoints = 12;
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const z = t * span;
      const chord = rootChord * (1 - t * 0.7);
      const sweep = t * span * Math.tan(sweepAngle) * 0.6;
      const y = t * span * Math.tan(dihedral) * 0.25;
      const thickness = 0.5 * (1 - t * 0.5);
      for (let j = 0; j <= airfoilPoints; j++) {
        const u = j / airfoilPoints;
        const x = u * chord - sweep;
        const airfoilY = u < 0.5
          ? thickness * 4 * u * (1 - u) * (1 + 0.2 * Math.sin(u * Math.PI * 2))
          : -thickness * 0.3 * 4 * u * (1 - u);
        vertices.push(x, y + airfoilY, z);
      }
    }
    const cols = airfoilPoints + 1;
    for (let i = 0; i < segments; i++) {
      for (let j = 0; j < airfoilPoints; j++) {
        const a = i * cols + j;
        const b = a + 1;
        const c = a + cols;
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geo.setIndex(new THREE.BufferAttribute(new Uint16Array(indices), 1));
    geo.computeVertexNormals();
    return geo;
  }, []);

  const wingletGeo = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(0.3, 1.5);
    shape.lineTo(0.1, 1.5);
    shape.lineTo(-0.2, 0);
    shape.lineTo(0, 0);
    return new THREE.ExtrudeGeometry(shape, { depth: 0.15, bevelEnabled: false });
  }, []);

  const vStabGeo = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(0, 9);
    shape.bezierCurveTo(2, 8.5, 4, 7, 5.5, 5);
    shape.lineTo(5, 0);
    shape.lineTo(0, 0);
    return new THREE.ExtrudeGeometry(shape, { depth: 0.4, bevelEnabled: false });
  }, []);

  const hStabGeo = useMemo(() => {
    const geo = new THREE.BoxGeometry(5, 0.3, 14);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const t = Math.abs(z) / 7;
      pos.setX(i, x - t * 3);
      pos.setY(i, pos.getY(i) * (1 - t * 0.5));
    }
    geo.computeVertexNormals();
    return geo;
  }, []);

  const noseGeo = useMemo(() => {
    const points = Array.from({ length: 21 }, (_, i) => {
      const t = i / 20;
      return new THREE.Vector2(3.0 * Math.pow(1 - t, 0.7), t * 7);
    });
    const geo = new THREE.LatheGeometry(points, 32);
    geo.rotateZ(-Math.PI / 2);
    return geo;
  }, []);

  const tailConeGeo = useMemo(() => {
    const points = Array.from({ length: 16 }, (_, i) => {
      const t = i / 15;
      return new THREE.Vector2(3.0 * (1 - t * 0.85), t * 10);
    });
    const geo = new THREE.LatheGeometry(points, 32);
    geo.rotateZ(-Math.PI / 2);
    return geo;
  }, []);

  const fuselageGlassMat = useMemo(() => new THREE.MeshPhysicalMaterial({
    color: 0xffeedd, transmission: 0.55, opacity: 0.45, transparent: true,
    roughness: 0.2, metalness: 0.1, ior: 1.4, thickness: 2, side: THREE.DoubleSide, clearcoat: 0.8, depthWrite: false,
  }), []);
  const whitePaintMat = useMemo(() => new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2, metalness: 0.1, side: THREE.DoubleSide }), []);
  const floorMat = useMemo(() => new THREE.MeshStandardMaterial({ color: 0xaaaaaa, roughness: 0.7, metalness: 0.3 }), []);

  const scaleX = l / 46;
  const scaleY = h / 3.25;
  const scaleZ = w / 5.6;

  return (
    <group>
      <mesh position={[w / 2, -100, l / 2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[20000, 20000]} />
        <meshStandardMaterial color="#331100" roughness={0.9} metalness={0.1} />
      </mesh>
      <group ref={aircraftGroupRef} position={[w / 2, -0.925 * scaleY, l / 2]} rotation={[0, -Math.PI / 2, 0]}>
        <group scale={[scaleX, scaleY, scaleZ]} position={[-2, 0, 0]}>
          <mesh position={[0, 3.0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[3.0, 3.0, 55, 32, 1, true]} />
            <primitive object={fuselageGlassMat} attach="material" />
          </mesh>
          <mesh geometry={noseGeo} position={[55 / 2, 3.0, 0]} castShadow>
            <primitive object={fuselageGlassMat} attach="material" />
          </mesh>
          <mesh position={[55 / 2 + 2.5, 3.8, 0]} castShadow>
            <boxGeometry args={[1.8, 1.0, 2.4]} />
            <meshStandardMaterial color="#111122" roughness={0.05} metalness={0.95} />
          </mesh>
          <mesh geometry={tailConeGeo} position={[-55 / 2, 3.0, 0]} castShadow>
            <primitive object={fuselageGlassMat} attach="material" />
          </mesh>
          <mesh geometry={wingGeo} material={whitePaintMat} position={[2, 2, 3.0]} castShadow />
          <mesh geometry={wingGeo} material={whitePaintMat} position={[2, 2, -3.0]} scale={[1, 1, -1]} castShadow />
          <mesh geometry={wingletGeo} material={whitePaintMat} position={[-12, 5.5, 29.0]} rotation={[0.3, 0, 0]} castShadow />
          <mesh geometry={wingletGeo} material={whitePaintMat} position={[-12, 5.5, -29.0]} rotation={[0.3, Math.PI, 0]} castShadow />
          <mesh geometry={vStabGeo} material={whitePaintMat} position={[-55 / 2 + 1, 5, -0.2]} castShadow />
          <mesh position={[-55 / 2 + 3.5, 10, 0.21]} castShadow>
            <circleGeometry args={[1.2, 32]} />
            <meshStandardMaterial color="#ffcc00" emissive="#ffaa00" emissiveIntensity={0.3} />
          </mesh>
          <mesh geometry={hStabGeo} material={whitePaintMat} position={[-55 / 2 + 3.5, 13.5, 0]} castShadow />
          <Engine position={[-18, 1.5, 4.2]} />
          <Engine position={[-18, 1.5, -4.2]} />
          <Engine position={[-24, 4.5, 0]} rotationZ={-0.3} />
          <mesh position={[2, 0.8, 0]} receiveShadow>
            <boxGeometry args={[46, 0.25, 5.6]} />
            <primitive object={floorMat} attach="material" />
          </mesh>
          {Array.from({ length: 21 }, (_, i) => {
            const x = -20 + i * 2;
            return (
              <mesh key={`roller-${x}`} position={[x, 1.0, 0]}>
                <boxGeometry args={[0.08, 0.12, 5.4]} />
                <meshStandardMaterial color="#444444" roughness={0.4} metalness={0.8} />
              </mesh>
            );
          })}
          {[-1, 1].map((side, i) => (
            <mesh key={`intWall-${i}`} position={[2, 2.2, side * 2.8]}>
              <boxGeometry args={[46, 3, 0.15]} />
              <meshStandardMaterial color="#666677" roughness={0.8} transparent opacity={0.15} depthWrite={false} />
            </mesh>
          ))}
          <mesh position={[2, 4.2, 0]}>
            <boxGeometry args={[46, 0.15, 5.6]} />
            <meshStandardMaterial color="#555566" roughness={0.9} transparent opacity={0.15} depthWrite={false} />
          </mesh>
        </group>
      </group>
    </group>
  );
};

export interface AirSceneProps {
  plane: Truck;
  loadResult: LoadResult | null;
  loadingSequence: PlacedItem[];
  visibleCount: number;
  playMode: boolean;
  focusCoG: boolean;
  cogPitch: number;
  isDarkMode: boolean;
}

export const AirScene: React.FC<AirSceneProps> = ({
  plane,
  loadResult,
  loadingSequence,
  visibleCount,
  playMode,
  focusCoG,
  cogPitch,
  isDarkMode,
}) => (
  <Canvas shadows camera={{ position: [-5000, 3000, 2000], fov: 40, far: 50000 }}>
    <color attach="background" args={[isDarkMode ? '#0f172a' : '#1e293b']} />
    <fogExp2 attach="fog" args={[isDarkMode ? '#0f172a' : '#1e293b', 0.00005]} />
    <PerspectiveCamera makeDefault position={[-5000, 3500, 2500]} far={50000} />
    <OrbitControls makeDefault target={[plane.dimensions.width / 2, 200, plane.dimensions.length / 2]} />
    <ambientLight intensity={0.4} color="#ff8844" />
    <directionalLight position={[-6000, 4000, -8000]} intensity={2.5} color="#ffaa44" castShadow shadow-mapSize-width={2048} shadow-mapSize-height={2048} />
    <directionalLight position={[5000, 2000, 5000]} intensity={0.4} color="#4488ff" />
    <hemisphereLight args={['#ff8844', '#221100', 0.5]} />
    <PlaneContainer dimensions={{ l: plane.dimensions.length, w: plane.dimensions.width, h: plane.dimensions.height }} pitchAngle={cogPitch} />
    {!focusCoG &&
      loadingSequence.slice(0, visibleCount).map((item, index) => (
        <AirAnimatedBox
          key={item.uuid}
          targetPosition={[
            item.position[2] + item.dimensions.width / 2,
            item.position[1] + item.dimensions.height / 2 + 5,
            item.position[0] + item.dimensions.length / 2,
          ]}
          args={[item.dimensions.width, item.dimensions.height, item.dimensions.length]}
          color={item.color}
          delay={playMode ? 0 : index * 0.02}
          name={item.name}
        />
      ))}
    {loadResult?.centerOfGravity && (
      <CoGIndicator cog={loadResult.centerOfGravity} floorOffset={5} radius={focusCoG ? 60 : 35} emphasized={focusCoG} />
    )}
  </Canvas>
);

export default AirScene;
