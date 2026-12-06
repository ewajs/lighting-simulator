import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { FurnitureSize } from '../types';
import { MAX_MODEL_SIZE_M } from './FixtureModels';

/**
 * A binary glTF model's size in m (ADR 0094): its width along x, depth along
 * z and height along y, as a furniture piece's starting size. Throws for a
 * file that isn't a model, or one too big to be in metres.
 */
export async function measureModel(file: ArrayBuffer): Promise<FurnitureSize> {
  const { scene } = await new GLTFLoader().parseAsync(file, '');
  const size = new THREE.Box3().setFromObject(scene).getSize(new THREE.Vector3());
  scene.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    (object.geometry as THREE.BufferGeometry).dispose();
    for (const material of [object.material as THREE.Material | THREE.Material[]].flat()) {
      material.dispose();
    }
  });
  const largest = Math.max(size.x, size.y, size.z);
  if (!(largest > 0)) throw new Error('the model is empty');
  if (largest > MAX_MODEL_SIZE_M) {
    throw new Error(`it is ${largest.toFixed(1)} m across; models must be in metres`);
  }
  return { width: size.x, depth: size.z, height: size.y };
}
