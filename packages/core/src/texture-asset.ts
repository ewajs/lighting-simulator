// Surface textures as an asset kind (ADR 0050): checked on arrival, decoded
// by the renderer. Also the brightness matching, kept pure so it's tested in
// Node.

import type { AssetKind } from './asset-cache';
import type { TextureImage } from './types';
import { assertPositive } from './validate';

/** Called when a texture has loaded. */
export type TextureListener = (textureId: string, image: TextureImage) => void;

/** How JPEG and PNG files start. */
const SIGNATURES: readonly (readonly number[])[] = [
  [0xff, 0xd8, 0xff],
  [0x89, 0x50, 0x4e, 0x47],
];
/** Rec. 709 luminance weights of linear red, green and blue. */
const LUMINANCE_WEIGHTS = [0.2126, 0.7152, 0.0722] as const;
/** Bytes per pixel in RGBA data. */
const RGBA = 4;

/** Whether `bytes` start like a JPEG or PNG file. */
export function isImage(bytes: ArrayBuffer): boolean {
  const head = new Uint8Array(bytes, 0, Math.min(4, bytes.byteLength));
  return SIGNATURES.some((signature) => signature.every((byte, i) => head[i] === byte));
}

/** Texture images, by texture id. */
export const TEXTURE_ASSET: AssetKind<TextureImage, TextureImage> = {
  area: '[textures]',
  noun: 'texture',
  fallback: "the surface's colour",
  convert: (image) => {
    if (!isImage(image.data)) throw new Error('not a JPEG or PNG file');
    assertPositive('widthM', image.widthM);
    assertPositive('heightM', image.heightM);
    return image;
  },
  describe: ({ data, widthM, heightM }) => `${widthM} × ${heightM} m, ${data.byteLength} bytes`,
};

/**
 * The average linear luminance (0–1) of sRGB pixels given as RGBA bytes:
 * how much light the photo's surface reflects on average, its albedo.
 */
export function meanLuminance(rgba: ArrayLike<number>): number {
  const pixels = Math.floor(rgba.length / RGBA);
  if (pixels === 0) return 0;
  let sum = 0;
  for (let i = 0; i < pixels * RGBA; i += RGBA) {
    for (let channel = 0; channel < 3; channel++) {
      sum += LUMINANCE_WEIGHTS[channel]! * srgbToLinear(rgba[i + channel]! / 255);
    }
  }
  return sum / pixels;
}

/**
 * What to multiply a texture by so its average equals `reflectance`: the
 * photo's grain and colour stay, its overall brightness follows the physics.
 * A black image can't be brightened, so it's left as it is.
 */
export function brightnessScale(reflectance: number, meanLuminance: number): number {
  return meanLuminance > 0 ? reflectance / meanLuminance : 1;
}

/** A colour's linear red, green and blue, 0–1 each. */
export interface LinearRgb {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

/** The average linear colour of sRGB pixels given as RGBA bytes (ADR 0092). */
export function meanColor(rgba: ArrayLike<number>): LinearRgb {
  const pixels = Math.floor(rgba.length / RGBA);
  if (pixels === 0) return { r: 0, g: 0, b: 0 };
  const sum = [0, 0, 0];
  for (let i = 0; i < pixels * RGBA; i += RGBA) {
    for (let channel = 0; channel < 3; channel++) {
      sum[channel]! += srgbToLinear(rgba[i + channel]! / 255);
    }
  }
  return { r: sum[0]! / pixels, g: sum[1]! / pixels, b: sum[2]! / pixels };
}

/** An sRGB hex colour, e.g. `#c8a27a`, as linear red, green and blue. */
export function hexToLinear(hex: string): LinearRgb {
  const value = parseInt(hex.slice(1), 16);
  const channel = (shift: number) => srgbToLinear(((value >> shift) & 0xff) / 255);
  return { r: channel(16), g: channel(8), b: channel(0) };
}

/** A linear colour's luminance, its Rec. 709 Y, 0–1. */
export function luminanceOf({ r, g, b }: LinearRgb): number {
  return LUMINANCE_WEIGHTS[0] * r + LUMINANCE_WEIGHTS[1] * g + LUMINANCE_WEIGHTS[2] * b;
}

/**
 * The diffuse reflectance a colour stands for (ADR 0092): its luminance, Y,
 * which is how paint makers give a colour's light reflectance value (LRV).
 * At most `max`, as surfaces must reflect less than all the light.
 */
export function colorReflectance(hex: string, max = MAX_COLOR_REFLECTANCE): number {
  return Math.min(max, luminanceOf(hexToLinear(hex)));
}

/** The most a colour's reflectance is taken to be: as the surface editor allows. */
export const MAX_COLOR_REFLECTANCE = 0.95;

/**
 * What to multiply a texture by, per channel, so its average is `tint`
 * at `reflectance` (ADR 0092): the pattern stays, its colour is the tint's,
 * its brightness the reflectance's. A channel the photo has none of can't
 * be brought up, so it's left as it is.
 */
export function tintScale(tint: string, reflectance: number, photo: LinearRgb): LinearRgb {
  const target = hexToLinear(tint);
  const y = luminanceOf(target);
  const brightness = y > 0 ? reflectance / y : 0;
  const scale = (want: number, have: number) => (have > 0 ? (want * brightness) / have : 1);
  return {
    r: scale(target.r, photo.r),
    g: scale(target.g, photo.g),
    b: scale(target.b, photo.b),
  };
}

/** The sRGB transfer function, undone (IEC 61966-2-1). */
function srgbToLinear(value: number): number {
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}
