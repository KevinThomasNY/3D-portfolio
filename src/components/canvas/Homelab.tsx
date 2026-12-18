import { useEffect, useMemo, useRef, type MutableRefObject } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import {
  Bounds,
  ContactShadows,
  Environment,
  useGLTF,
} from "@react-three/drei";
import * as THREE from "three";
import { isMesh } from "../../utils/sceneGraph";
import { STUDIO_HDRI } from "../../constants";

// Pointer position over the stage, from -1 to 1 on each axis.
export interface PointerOffset {
  x: number;
  y: number;
}

export interface HomelabProps {
  pointer: MutableRefObject<PointerOffset>;
  reducedMotion: boolean;
  onReady?: () => void;
}

type TimingRange = readonly [minimum: number, maximum: number];

interface Activity {
  material: THREE.MeshStandardMaterial;
  nextAt: number;
  idleRange: TimingRange;
  onRange: TimingRange;
  intensity: number;
  isOn: boolean;
}

const MODEL_PATH = "/models/homelab.glb";
const DRACO_PATH = "/draco/";
const MAX_HORIZONTAL_TILT = THREE.MathUtils.degToRad(5);
const MAX_VERTICAL_TILT = THREE.MathUtils.degToRad(1.5);
const MAX_HORIZONTAL_SHIFT = 0.025;
// Mirrors the approved Blender render's camera-to-target direction after the
// Blender Z-up to glTF Y-up coordinate conversion.
const FRONT_CAMERA_POSITION: [x: number, y: number, z: number] = [
  -0.36, 0.61, 2.25,
];
// How fast the model eases toward the pointer, for THREE.MathUtils.damp.
const POINTER_DAMPING = 4.2;
// Glow of a blinking LED between flashes.
const LED_DIM_INTENSITY = 0.08;
// Steady glow of the blinking LEDs when the visitor prefers reduced motion.
const REDUCED_MOTION_INTENSITY = { switch: 0.45, nas: 0.12 } as const;
// Now and then an LED stays dark a little longer, so the rhythm never repeats.
const OCCASIONAL_PAUSE = { chance: 0.14, seconds: 1.8 } as const;

const SWITCH_PORT_COUNT = 16;
const INACTIVE_SWITCH_LED_COUNT = 12;
const SWITCH_LED_NAMES = Array.from(
  { length: SWITCH_PORT_COUNT },
  (_, index) => `Switch_LED_${String(index + 1).padStart(2, "0")}`
);
const SWITCH_LED = {
  color: "#55ef91",
  inactiveBaseColor: "#17231c",
  activeBaseColor: "#1e6f42",
  activeIntensity: 0.18,
} as const;
const NAS_DRIVE_LED_NAMES = ["NAS_Drive_LED_01", "NAS_Drive_LED_02"];
// Shared by the NAS status light and its drive activity lights.
const NAS_BLUE = { color: "#5fb7ff", baseColor: "#16476d" } as const;

// Blink timing, in seconds. Each LED starts a little later than the last.
const SWITCH_ACTIVITY = {
  firstAt: 0.25,
  stagger: 0.31,
  idleRange: [0.28, 1.45],
  onRange: [0.1, 0.42],
  intensity: 0.82,
  intensityStep: 0.08,
} as const;
const NAS_ACTIVITY = {
  firstAt: 1.7,
  stagger: 1.35,
  idleRange: [2.4, 6.5],
  onRange: [0.08, 0.26],
  intensity: 0.72,
} as const;

const BEELINK_POWER_LED = {
  name: "Beelink_Power_LED",
  color: "#f2fbff",
  // The source LED is nested inside the larger metallic button sphere.
  // Move it 2.8 mm toward the front after Blender-to-glTF conversion.
  frontOffset: 0.0028,
  scale: 1.35,
} as const;

const FIXED_INDICATORS = [
  { name: "NAS_Power_LED", color: "#8ccaff", baseColor: "#2c668f", intensity: 0.85 },
  { name: "NAS_Status_LED", ...NAS_BLUE, intensity: 0.32 },
  {
    name: "Router_Status_LED",
    color: "#f4f8ff",
    baseColor: "#d7e4ee",
    intensity: 0.75,
  },
  { name: "UPS_Display", color: "#4bb8e8", baseColor: "#0b5270", intensity: 0.68 },
  { name: "UPS_Power_LED", color: "#76bdff", baseColor: "#2c6e9f", intensity: 0.58 },
];

function configureIndicator(
  object: THREE.Object3D | undefined,
  color: THREE.ColorRepresentation,
  baseColor: THREE.ColorRepresentation,
  intensity: number
): THREE.MeshStandardMaterial | null {
  if (!isMesh(object)) return null;

  const material = (object.material as THREE.MeshStandardMaterial).clone();
  material.name = `${object.name}_Runtime_Material`;
  material.color.set(baseColor);
  material.emissive = new THREE.Color(color);
  material.emissiveIntensity = intensity;
  material.needsUpdate = true;
  object.material = material;
  return material;
}

function createActivity(
  material: THREE.MeshStandardMaterial,
  nextAt: number,
  idleRange: TimingRange,
  onRange: TimingRange,
  intensity: number
): Activity {
  return {
    material,
    nextAt,
    idleRange,
    onRange,
    intensity,
    isOn: false,
  };
}

function updateActivity(item: Activity, elapsed: number) {
  if (!item?.material || elapsed < item.nextAt) return;

  item.isOn = !item.isOn;
  item.material.emissiveIntensity = item.isOn
    ? item.intensity
    : LED_DIM_INTENSITY;
  const [minimum, maximum] = item.isOn ? item.onRange : item.idleRange;
  const occasionalPause =
    !item.isOn && Math.random() > 1 - OCCASIONAL_PAUSE.chance
      ? OCCASIONAL_PAUSE.seconds
      : 0;
  item.nextAt =
    elapsed + minimum + Math.random() * (maximum - minimum) + occasionalPause;
}

function HomelabModel({ pointer, reducedMotion, onReady }: HomelabProps) {
  const { scene } = useGLTF(MODEL_PATH, DRACO_PATH);
  const group = useRef<THREE.Group>(null);
  const activity = useRef<{ switch: Activity[]; nas: Activity[] }>({
    switch: [],
    nas: [],
  });

  const prepared = useMemo(() => {
    const clone = scene.clone(true);
    clone.updateMatrixWorld(true);

    const bounds = new THREE.Box3().setFromObject(clone);
    const center = bounds.getCenter(new THREE.Vector3());
    const minimumY = bounds.min.y - center.y;

    const switchMaterials = SWITCH_LED_NAMES.map((name, index) => {
      const isInactive = index < INACTIVE_SWITCH_LED_COUNT;

      return configureIndicator(
        clone.getObjectByName(name),
        SWITCH_LED.color,
        isInactive ? SWITCH_LED.inactiveBaseColor : SWITCH_LED.activeBaseColor,
        isInactive ? 0 : SWITCH_LED.activeIntensity
      );
    });

    const nasDriveMaterials = NAS_DRIVE_LED_NAMES.map((name) =>
      configureIndicator(
        clone.getObjectByName(name),
        NAS_BLUE.color,
        NAS_BLUE.baseColor,
        LED_DIM_INTENSITY
      )
    );

    for (const { name, color, baseColor, intensity } of FIXED_INDICATORS) {
      configureIndicator(clone.getObjectByName(name), color, baseColor, intensity);
    }

    const beelinkPowerLed = clone.getObjectByName(BEELINK_POWER_LED.name) as
      | THREE.Mesh
      | undefined;
    if (beelinkPowerLed) {
      beelinkPowerLed.material = new THREE.MeshBasicMaterial({
        name: `${BEELINK_POWER_LED.name}_Runtime_Material`,
        color: BEELINK_POWER_LED.color,
        toneMapped: false,
      });
      beelinkPowerLed.position.z += BEELINK_POWER_LED.frontOffset;
      beelinkPowerLed.scale.multiplyScalar(BEELINK_POWER_LED.scale);
    }

    return { clone, center, minimumY, switchMaterials, nasDriveMaterials };
  }, [scene]);

  useEffect(() => {
    activity.current.switch = prepared.switchMaterials
      .slice(INACTIVE_SWITCH_LED_COUNT)
      .filter((material) => material !== null)
      .map((material, index) =>
        createActivity(
          material,
          SWITCH_ACTIVITY.firstAt + index * SWITCH_ACTIVITY.stagger,
          SWITCH_ACTIVITY.idleRange,
          SWITCH_ACTIVITY.onRange,
          SWITCH_ACTIVITY.intensity + index * SWITCH_ACTIVITY.intensityStep
        )
      );
    activity.current.nas = prepared.nasDriveMaterials
      .filter((material) => material !== null)
      .map((material, index) =>
        createActivity(
          material,
          NAS_ACTIVITY.firstAt + index * NAS_ACTIVITY.stagger,
          NAS_ACTIVITY.idleRange,
          NAS_ACTIVITY.onRange,
          NAS_ACTIVITY.intensity
        )
      );

    onReady?.();
  }, [onReady, prepared]);

  useFrame(({ clock }, delta) => {
    if (!group.current) return;

    const damp = (current: number, target: number) =>
      THREE.MathUtils.damp(current, target, POINTER_DAMPING, delta);
    const targetX = reducedMotion ? 0 : pointer.current.y * MAX_VERTICAL_TILT;
    const targetY = reducedMotion ? 0 : pointer.current.x * MAX_HORIZONTAL_TILT;
    group.current.rotation.x = damp(group.current.rotation.x, targetX);
    group.current.rotation.y = damp(group.current.rotation.y, targetY);
    group.current.position.x = damp(
      group.current.position.x,
      reducedMotion ? 0 : pointer.current.x * MAX_HORIZONTAL_SHIFT
    );

    if (reducedMotion) {
      activity.current.switch.forEach((item) => {
        item.material.emissiveIntensity = REDUCED_MOTION_INTENSITY.switch;
      });
      activity.current.nas.forEach((item) => {
        item.material.emissiveIntensity = REDUCED_MOTION_INTENSITY.nas;
      });
      return;
    }

    const elapsed = clock.getElapsedTime();
    activity.current.switch.forEach((item) => updateActivity(item, elapsed));
    activity.current.nas.forEach((item) => updateActivity(item, elapsed));
  });

  return (
    <>
      <Bounds fit clip observe margin={1.16} maxDuration={0}>
        <group ref={group}>
          <primitive
            object={prepared.clone}
            position={prepared.center.clone().multiplyScalar(-1)}
          />
        </group>
      </Bounds>
      <ContactShadows
        position={[0, prepared.minimumY - 0.006, 0]}
        opacity={0.22}
        scale={1.6}
        blur={2.2}
        far={1.1}
        resolution={256}
      />
    </>
  );
}

export default function Homelab({
  pointer,
  reducedMotion,
  onReady,
}: HomelabProps) {
  return (
    <Canvas
      aria-label="Interactive 3D model of Kevin's homelab"
      dpr={[1, 1.65]}
      camera={{
        fov: 27,
        near: 0.01,
        far: 30,
        position: FRONT_CAMERA_POSITION,
      }}
      gl={{ alpha: true, antialias: true, powerPreference: "high-performance" }}
      onCreated={({ gl }) => {
        gl.outputColorSpace = THREE.SRGBColorSpace;
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.08;
        gl.setClearColor(0x000000, 0);
      }}
    >
      <ambientLight intensity={0.68} color="#dce7f5" />
      <directionalLight
        position={[-2.4, 3.5, 2.7]}
        intensity={2.8}
        color="#ffd5ad"
      />
      <directionalLight
        position={[3.1, 1.6, -2.4]}
        intensity={1.15}
        color="#b6d9ff"
      />
      <Environment
        path={STUDIO_HDRI.path}
        files={STUDIO_HDRI.files}
        environmentIntensity={0.38}
      />
      <HomelabModel
        pointer={pointer}
        reducedMotion={reducedMotion}
        onReady={onReady}
      />
    </Canvas>
  );
}
