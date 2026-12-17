import type { Mesh, Object3D, SkinnedMesh } from "three";

// three.js tags its object classes with flags such as isMesh. These guards let
// TypeScript narrow a scene graph node the same way the flag check does.
export function isMesh(object: Object3D | null | undefined): object is Mesh {
  return (object as Mesh | null | undefined)?.isMesh === true;
}

export function isSkinnedMesh(object: Object3D): object is SkinnedMesh {
  return (object as SkinnedMesh).isSkinnedMesh === true;
}
