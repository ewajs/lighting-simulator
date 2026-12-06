import { describe, expect, it } from 'vitest';
import {
  brightnessScale,
  colorReflectance,
  hexToLinear,
  isImage,
  meanColor,
  meanLuminance,
  TEXTURE_ASSET,
  tintScale,
} from './texture-asset';

const bytes = (...values: number[]) => new Uint8Array(values).buffer;
const jpeg = () => bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0);
const png = () => bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a);

describe('isImage', () => {
  it('recognises JPEG and PNG files', () => {
    expect(isImage(jpeg())).toBe(true);
    expect(isImage(png())).toBe(true);
    expect(isImage(new TextEncoder().encode('GIF89a').buffer)).toBe(false);
    expect(isImage(bytes(0xff))).toBe(false);
  });
});

describe('TEXTURE_ASSET', () => {
  it('accepts an image with its size in metres', () => {
    const image = { data: jpeg(), widthM: 1.8, heightM: 1.8 };
    expect(TEXTURE_ASSET.convert(image)).toBe(image);
  });

  it('rejects other files and sizes that aren’t positive', () => {
    expect(() => TEXTURE_ASSET.convert({ data: bytes(1, 2, 3, 4), widthM: 1, heightM: 1 })).toThrow(
      /JPEG or PNG/,
    );
    expect(() => TEXTURE_ASSET.convert({ data: png(), widthM: 0, heightM: 1 })).toThrow(/widthM/);
  });
});

describe('meanLuminance', () => {
  it('averages the linear luminance of sRGB pixels', () => {
    // White is 1 and black 0; sRGB 188 is about linear 0.5.
    expect(meanLuminance([255, 255, 255, 255, 0, 0, 0, 255])).toBeCloseTo(0.5);
    expect(meanLuminance([188, 188, 188, 255])).toBeCloseTo(0.5, 2);
    // Green counts most: Rec. 709 weights.
    expect(meanLuminance([0, 255, 0, 255])).toBeCloseTo(0.7152);
    expect(meanLuminance([])).toBe(0);
  });
});

describe('brightnessScale', () => {
  it('scales the photo so its average equals the reflectance', () => {
    // A photo averaging 0.22 shown as oak at ρ = 0.3.
    expect(0.22 * brightnessScale(0.3, 0.22)).toBeCloseTo(0.3);
    expect(brightnessScale(0.5, 0)).toBe(1);
  });
});

describe('colour and reflectance (ADR 0092)', () => {
  it('takes a colour’s reflectance as its luminance, as paint makers give LRV', () => {
    expect(colorReflectance('#ffffff')).toBe(0.95);
    expect(colorReflectance('#000000')).toBe(0);
    // sRGB 50% grey is about 21% linear.
    expect(colorReflectance('#808080')).toBeCloseTo(0.2159, 4);
    // Pure green carries most of the luminance: 0.7152.
    expect(colorReflectance('#00ff00')).toBeCloseTo(0.7152, 4);
  });

  it('averages a photo’s linear colour', () => {
    // Two pixels: white and black.
    expect(meanColor([255, 255, 255, 255, 0, 0, 0, 255])).toEqual({ r: 0.5, g: 0.5, b: 0.5 });
  });

  it('recolours a photo so its average is the tint, at the reflectance', () => {
    const photo = { r: 0.4, g: 0.2, b: 0.1 };
    const tint = '#3366cc';
    const target = hexToLinear(tint);
    const y = 0.2126 * target.r + 0.7152 * target.g + 0.0722 * target.b;
    const scale = tintScale(tint, 0.3, photo);
    // The photo's average, scaled, is the tint's colour at luminance 0.3.
    expect(photo.r * scale.r).toBeCloseTo((target.r * 0.3) / y, 12);
    expect(photo.b * scale.b).toBeCloseTo((target.b * 0.3) / y, 12);
    const average = {
      r: photo.r * scale.r,
      g: photo.g * scale.g,
      b: photo.b * scale.b,
    };
    expect(0.2126 * average.r + 0.7152 * average.g + 0.0722 * average.b).toBeCloseTo(0.3, 12);
  });
});
