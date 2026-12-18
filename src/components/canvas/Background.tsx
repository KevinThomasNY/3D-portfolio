import * as THREE from "three";
import { Canvas } from "@react-three/fiber";
import { Preload } from "@react-three/drei";
import PanoramaSphere from "./PanoramaSphere";
import { CANVAS_DPR } from "../../constants";

// Radians per second.
const ROTATION_SPEED = 0.05;

interface BackgroundProps {
  image: string;
}

function Experience({ image }: BackgroundProps) {
  const loader = new THREE.TextureLoader();
  const texture = loader.load(image);

  return <PanoramaSphere texture={texture} rotationSpeed={ROTATION_SPEED} />;
}

export default function Background({ image }: BackgroundProps) {
  return (
    <div className="fixed left-0 top-0 h-full w-full">
      <Canvas dpr={CANVAS_DPR}>
        <Experience image={image} />
        <Preload all />
      </Canvas>
    </div>
  );
}
