import { useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";

interface PanoramaSphereProps {
  texture: THREE.Texture;
  rotationSpeed: number;
}

export default function PanoramaSphere({
  texture,
  rotationSpeed,
}: PanoramaSphereProps) {
  const sphere = useRef<THREE.Mesh>(null);
  const geometry = new THREE.SphereGeometry(500, 60, 40);
  geometry.scale(-1, 1, 1);

  useFrame(({ clock }) => {
    sphere.current!.rotation.y = clock.elapsedTime * rotationSpeed;
  });

  return (
    <>
      <OrbitControls enableZoom={false} rotateSpeed={0.2} />
      <mesh ref={sphere} geometry={geometry} position={[0, 0, 0]}>
        <meshBasicMaterial map={texture} />
      </mesh>
    </>
  );
}
