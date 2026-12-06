import * as THREE from 'three/webgpu';
import { float, mix, mrt, normalView, pass, screenUV, vec4 } from 'three/tsl';
import { ao } from 'three/addons/tsl/display/GTAONode.js';

/** How far round a point occlusion is looked for, in m: a step's depth, a room's corner. */
const AO_RADIUS_M = 0.35;
/** The occlusion is worked out at this share of the canvas's resolution: cheaper, hardly different. */
const AO_RESOLUTION = 0.5;
/** How much of the occlusion darkens the image, 0–1: enough to read corners and steps, not to blacken them. */
const AO_STRENGTH = 0.7;
/** Multisampling of the scene pass, as `antialias` gives a canvas. */
const SCENE_SAMPLES = 4;

/**
 * Draws the scene with ground-truth ambient occlusion (GTAO, ADR 0091). A
 * first pass takes depth and normals, not multisampled, since GTAO reads
 * its depth and a multisampled texture can't give it; the occlusion is
 * worked out from them; the scene pass, multisampled for smooth edges, is
 * darkened by it before tone mapping. Corners, step edges and where
 * furniture meets the floor read as in a real room. It's applied to the
 * finished image, not inside each material, so no material needs one more
 * texture: IES lights and their shadows already use most of the 16 a
 * shader may sample.
 */
export class AmbientOcclusion {
  readonly #pipeline: THREE.RenderPipeline;
  readonly #occlusion: ReturnType<typeof ao>;
  readonly #passes: readonly ReturnType<typeof pass>[];

  constructor(renderer: THREE.WebGPURenderer, scene: THREE.Scene, camera: THREE.Camera) {
    this.#pipeline = new THREE.RenderPipeline(renderer);
    const prePass = pass(scene, camera, { samples: 0 });
    prePass.setMRT(mrt({ output: normalView }));
    const occlusion = ao(prePass.getTextureNode('depth'), prePass.getTextureNode(), camera);
    occlusion.resolutionScale = AO_RESOLUTION;
    occlusion.radius.value = AO_RADIUS_M;
    const scenePass = pass(scene, camera, { samples: SCENE_SAMPLES });
    const color = scenePass.getTextureNode();
    const shade = mix(float(1), occlusion.getTextureNode().sample(screenUV).r, AO_STRENGTH);
    this.#pipeline.outputNode = vec4(color.rgb.mul(shade), color.a);
    this.#occlusion = occlusion;
    this.#passes = [prePass, scenePass];
  }

  /** Draws a frame. */
  render(): void {
    this.#pipeline.render();
  }

  dispose(): void {
    this.#occlusion.dispose();
    for (const each of this.#passes) each.dispose();
    this.#pipeline.dispose();
  }
}
