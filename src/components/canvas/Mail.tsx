import { Suspense } from "react";
import * as THREE from "three";
import { Canvas, useLoader } from "@react-three/fiber";
import CanvasLoader from "../Loader";
import PanoramaSphere from "./PanoramaSphere";
import type { ThemeProps } from "../../types";
import { CANVAS_DPR, imageUrl } from "../../constants";

// Radians per second.
const ROTATION_SPEED = 0.01;

const Experience = ({ theme }: ThemeProps) => {
  const src = imageUrl(`${theme}_contact_form.jpeg`);

  const texture = useLoader(THREE.TextureLoader, src);

  return <PanoramaSphere texture={texture} rotationSpeed={ROTATION_SPEED} />;
};

export default function Mail({ theme }: ThemeProps) {
  return (
    <Canvas dpr={CANVAS_DPR}>
      <Suspense fallback={<CanvasLoader />}>
        <Experience theme={theme} />
      </Suspense>
    </Canvas>
  );
}
