import { useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";

// The camera sits at the centre of a large inward-facing sphere.
const SPHERE_RADIUS = 500;
const SPHERE_WIDTH_SEGMENTS = 60;
const SPHERE_HEIGHT_SEGMENTS = 40;
const DRAG_ROTATE_SPEED = 0.2;

interface PanoramaSphereProps {
  texture: THREE.Texture;
  rotationSpeed: number;
}

export default function PanoramaSphere({
  texture,
  rotationSpeed,
}: PanoramaSphereProps) {
  const sphere = useRef<THREE.Mesh>(null);
  const geometry = new THREE.SphereGeometry(
    SPHERE_RADIUS,
    SPHERE_WIDTH_SEGMENTS,
    SPHERE_HEIGHT_SEGMENTS
  );
  // Flip the sphere inside out so the texture faces the camera.
  geometry.scale(-1, 1, 1);

  useFrame(({ clock }) => {
    sphere.current!.rotation.y = clock.elapsedTime * rotationSpeed;
  });

  return (
    <>
      <OrbitControls enableZoom={false} rotateSpeed={DRAG_ROTATE_SPEED} />
      <mesh ref={sphere} geometry={geometry} position={[0, 0, 0]}>
        <meshBasicMaterial map={texture} />
      </mesh>
    </>
  );
}
