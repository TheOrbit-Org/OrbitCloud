"use client";

import React, { useRef, useMemo } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, Float, Stars } from "@react-three/drei";
import * as THREE from "three";

function ProceduralPlanet() {
  const meshRef = useRef<THREE.Mesh>(null!);
  const ringRef = useRef<THREE.Mesh>(null!);

  useFrame((_, delta) => {
    if (meshRef.current) {
      meshRef.current.rotation.y += delta * 0.15;
      meshRef.current.rotation.x += delta * 0.05;
    }
    if (ringRef.current) {
      ringRef.current.rotation.z -= delta * 0.2;
      ringRef.current.rotation.x += delta * 0.08;
    }
  });

  return (
    <group position={[1.5, -0.5, 0]}>
      {/* Central Cyber Planet Sphere */}
      <mesh ref={meshRef}>
        <icosahedronGeometry args={[2.2, 3]} />
        <meshStandardMaterial
          color="#4f46e5"
          wireframe
          emissive="#312e81"
          emissiveIntensity={0.6}
          roughness={0.2}
          metalness={0.8}
        />
      </mesh>

      {/* Inner Core Glow */}
      <mesh>
        <sphereGeometry args={[1.8, 32, 32]} />
        <meshBasicMaterial color="#6366f1" transparent opacity={0.35} />
      </mesh>

      {/* Orbiting Planetary Ring */}
      <mesh ref={ringRef} rotation={[Math.PI / 3, 0, 0]}>
        <torusGeometry args={[3.8, 0.04, 16, 100]} />
        <meshStandardMaterial
          color="#a855f7"
          emissive="#7e22ce"
          emissiveIntensity={1}
          roughness={0.1}
        />
      </mesh>
    </group>
  );
}

function ParticleField() {
  const pointsRef = useRef<THREE.Points>(null!);
  const count = 300;

  const positions = useMemo(() => {
    const pos = new Float32Array(count * 3);
    let seed = 1337;
    const nextRand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (nextRand() - 0.5) * 20;
      pos[i * 3 + 1] = (nextRand() - 0.5) * 20;
      pos[i * 3 + 2] = (nextRand() - 0.5) * 20;
    }
    return pos;
  }, []);

  useFrame((_, delta) => {
    if (pointsRef.current) {
      pointsRef.current.rotation.y += delta * 0.03;
    }
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          args={[positions, 3]}
        />
      </bufferGeometry>
      <pointsMaterial
        size={0.06}
        color="#818cf8"
        transparent
        opacity={0.8}
        sizeAttenuation
      />
    </points>
  );
}

export default function ModelCanvas() {
  return (
    <div className="absolute inset-0 z-0 opacity-90 pointer-events-auto">
      <Canvas camera={{ position: [0, 1, 7], fov: 45 }}>
        <ambientLight intensity={0.7} />
        <directionalLight position={[10, 10, 5]} intensity={2} color="#ffffff" />
        <spotLight position={[-10, 10, 10]} angle={0.4} penumbra={1} intensity={2.5} color="#8b5cf6" />
        <spotLight position={[10, -5, 10]} angle={0.4} penumbra={1} intensity={1.5} color="#3b82f6" />
        
        <Float speed={1.2} rotationIntensity={0.3} floatIntensity={0.6}>
          <ProceduralPlanet />
        </Float>

        <ParticleField />
        <Stars radius={50} depth={50} count={1000} factor={4} saturation={0} fade speed={1} />
        
        <OrbitControls enableZoom={false} enablePan={false} autoRotate autoRotateSpeed={0.4} maxPolarAngle={Math.PI / 1.6} />
      </Canvas>
    </div>
  );
}
