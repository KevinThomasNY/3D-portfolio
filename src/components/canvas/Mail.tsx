import { Suspense } from "react";
import * as THREE from "three";
import { Canvas, useLoader } from "@react-three/fiber";
import CanvasLoader from "../Loader";
import PanoramaSphere from "./PanoramaSphere";
import type { ThemeProps } from "../../types";

const Experience = ({ theme }: ThemeProps) => {
  const src =
    theme === "dark"
      ? "./images/dark_contact_form.jpeg"
      : "./images/light_contact_form.jpeg";

  const texture = useLoader(THREE.TextureLoader, src);

  return <PanoramaSphere texture={texture} rotationSpeed={0.01} />;
};

export default function Mail({ theme }: ThemeProps) {
  return (
    <Canvas dpr={[1, 1.5]}>
      <Suspense fallback={<CanvasLoader />}>
        <Experience theme={theme} />
      </Suspense>
    </Canvas>
  );
}
