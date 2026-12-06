import type * as THREE from 'three/webgpu';
import { brightnessScale, tintScale } from '../texture-asset';
import type { Surface } from '../types';
import { CLAY_COLOR, type RenderMode } from './RoomMeshes';
import type { PreparedTexture } from './SurfaceTextures';

/**
 * Finishes a material as `surface` is (ADR 0050, 0092): its colour; or its
 * texture, brightened so its average matches the reflectance, and with a
 * tint, recoloured so its average is the tint's colour too. Plain grey in
 * clay mode. Shared by the room, its walls and its stairs.
 */
export function finishMaterial(
  material: THREE.MeshStandardMaterial,
  surface: Surface,
  mode: RenderMode,
  texture: PreparedTexture | undefined,
): void {
  const map = mode === 'clay' ? null : (texture?.texture ?? null);
  // A map added or removed changes the shader.
  if (material.map !== map) material.needsUpdate = true;
  material.map = map;
  if (mode === 'clay') {
    material.color.set(CLAY_COLOR);
  } else if (texture && map) {
    if (surface.tint) {
      const { r, g, b } = tintScale(surface.tint, surface.reflectance, texture.meanColor);
      material.color.setRGB(r, g, b);
    } else {
      // The photo times this grey averages to the reflectance.
      material.color.setScalar(brightnessScale(surface.reflectance, texture.meanLuminance));
    }
  } else {
    material.color.set(surface.color);
  }
}
