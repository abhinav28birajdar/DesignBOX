declare module "gifenc" {
  export function GIFEncoder(): {
    writeFrame(index: Uint8Array, width: number, height: number, options: {
      palette: number[][]; delay: number; transparent: boolean; transparentIndex: number; dispose: number;
    }): void;
    finish(): void;
    bytes(): Uint8Array;
  };
  export function quantize(pixels: Uint8ClampedArray, colors: number, options: {
    format: string; oneBitAlpha: boolean; clearAlphaThreshold: number;
  }): number[][];
  export function applyPalette(pixels: Uint8ClampedArray, palette: number[][], format: string): Uint8Array;
}

declare module "upng-js" {
  const upng: {
    encode(frames: ArrayBuffer[], width: number, height: number, paletteSize: number, delays: number[]): ArrayBuffer;
  };
  export default upng;
}
