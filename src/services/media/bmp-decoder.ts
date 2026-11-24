/**
 * Pure TypeScript bomb-safe Windows BMP header parser & decoder.
 * Decodes uncompressed (BI_RGB / BI_BITFIELDS) 1, 4, 8, 16, 24, and 32-bit BMPs
 * into top-down RGBA buffers for downstream Sharp optimisation.
 * Rejects RLE/JPEG/PNG-embedded BMPs or abusive dimensions before allocation.
 */

export interface BmpHeaderInfo {
  width: number;
  height: number;
  absHeight: number;
  topDown: boolean;
  bitsPerPixel: number;
  compression: number;
  pixelOffset: number;
  dibSize: number;
}

const VALID_DIB_SIZES = new Set([12, 40, 52, 56, 64, 108, 124]);

export function parseBmpHeader(buf: Buffer): BmpHeaderInfo | null {
  if (buf.length < 26) return null;
  if (buf[0] !== 0x42 || buf[1] !== 0x4d) return null; // "BM"

  const pixelOffset = buf.readUInt32LE(10);
  const dibSize = buf.readUInt32LE(14);
  if (!VALID_DIB_SIZES.has(dibSize) || 14 + dibSize > buf.length) return null;

  let width: number;
  let rawHeight: number;
  let planes: number;
  let bitsPerPixel: number;
  let compression = 0;

  if (dibSize === 12) {
    // BITMAPCOREHEADER
    width = buf.readUInt16LE(18);
    rawHeight = buf.readUInt16LE(20);
    planes = buf.readUInt16LE(22);
    bitsPerPixel = buf.readUInt16LE(24);
  } else {
    if (buf.length < 34) return null;
    width = buf.readInt32LE(18);
    rawHeight = buf.readInt32LE(22);
    planes = buf.readUInt16LE(26);
    bitsPerPixel = buf.readUInt16LE(28);
    compression = buf.readUInt32LE(30);
  }

  if (planes !== 1 || width <= 0 || rawHeight === 0 || rawHeight === -2147483648) {
    return null;
  }

  const absHeight = Math.abs(rawHeight);
  const topDown = rawHeight < 0;
  if (pixelOffset < 14 + dibSize || pixelOffset >= buf.length) {
    return null;
  }

  return {
    width,
    height: rawHeight,
    absHeight,
    topDown,
    bitsPerPixel,
    compression,
    pixelOffset,
    dibSize,
  };
}

function maskShiftAndScale(mask: number): { shift: number; bits: number } {
  if (mask === 0) return { shift: 0, bits: 0 };
  let shift = 0;
  let m = mask >>> 0;
  while ((m & 1) === 0) {
    m >>>= 1;
    shift++;
  }
  let bits = 0;
  while ((m & 1) === 1) {
    m >>>= 1;
    bits++;
  }
  return { shift, bits };
}

function extractMaskedChannel(value: number, mask: number): number {
  if (mask === 0) return 0;
  const { shift, bits } = maskShiftAndScale(mask);
  const raw = (value & mask) >>> shift;
  if (bits === 8) return raw;
  if (bits === 0) return 0;
  const max = (1 << bits) - 1;
  return Math.round((raw * 255) / max);
}

export function decodeBmpToRgba(
  buf: Buffer,
  limits: { maxWidth: number; maxHeight: number; maxPixels: number }
): { width: number; height: number; rgba: Buffer; hasAlpha: boolean } {
  const header = parseBmpHeader(buf);
  if (!header) {
    throw new Error("Corrupt or invalid BMP image header.");
  }

  const { width, absHeight: height, topDown, bitsPerPixel, compression, pixelOffset, dibSize } = header;

  if (
    width > limits.maxWidth ||
    height > limits.maxHeight ||
    width * height > limits.maxPixels
  ) {
    throw new Error(`BMP dimensions (${width}×${height}px) exceed allowed processing limits.`);
  }

  // Only BI_RGB (0) and BI_BITFIELDS (3, or 6 BI_ALPHABITFIELDS) are safe & supported
  if (compression !== 0 && compression !== 3 && compression !== 6) {
    throw new Error(`Unsupported BMP compression mode (${compression}). Save BMP as uncompressed RGB/RGBA.`);
  }

  if (![1, 4, 8, 16, 24, 32].includes(bitsPerPixel)) {
    throw new Error(`Unsupported BMP bit depth (${bitsPerPixel}-bit).`);
  }

  const rowStride = Math.floor((bitsPerPixel * width + 31) / 32) * 4;
  const requiredPixelBytes = rowStride * height;
  if (pixelOffset + requiredPixelBytes > buf.length) {
    throw new Error("Truncated or incomplete BMP pixel data.");
  }

  // Parse color palette for indexed formats (1, 4, 8 bpp)
  const palette: Array<[number, number, number]> = [];
  if (bitsPerPixel <= 8) {
    const entrySize = dibSize === 12 ? 3 : 4;
    const paletteStart = 14 + dibSize;
    const colorsUsed =
      dibSize >= 40 && buf.length >= 50 ? buf.readUInt32LE(46) : 0;
    const maxColors = 1 << bitsPerPixel;
    const count = colorsUsed > 0 && colorsUsed <= maxColors ? colorsUsed : maxColors;
    if (paletteStart + count * entrySize > pixelOffset) {
      throw new Error("Corrupt BMP color palette.");
    }
    for (let i = 0; i < count; i++) {
      const pOff = paletteStart + i * entrySize;
      palette.push([buf[pOff + 2], buf[pOff + 1], buf[pOff]]);
    }
  }

  // Bitfield masks for 16/32 bpp
  let rMask = bitsPerPixel === 16 ? 0x7c00 : 0x00ff0000;
  let gMask = bitsPerPixel === 16 ? 0x03e0 : 0x0000ff00;
  let bMask = bitsPerPixel === 16 ? 0x001f : 0x000000ff;
  let aMask = bitsPerPixel === 32 ? 0xff000000 : 0;

  if ((compression === 3 || compression === 6) && (bitsPerPixel === 16 || bitsPerPixel === 32)) {
    const maskStart = 14 + 40;
    if (maskStart + 12 <= buf.length && (dibSize >= 52 || maskStart + 12 <= pixelOffset)) {
      rMask = buf.readUInt32LE(maskStart);
      gMask = buf.readUInt32LE(maskStart + 4);
      bMask = buf.readUInt32LE(maskStart + 8);
      if (maskStart + 16 <= buf.length && (compression === 6 || dibSize >= 56)) {
        aMask = buf.readUInt32LE(maskStart + 12);
      } else {
        aMask = 0;
      }
    }
  }

  const rgba = Buffer.allocUnsafe(width * height * 4);
  let sawNonOpaqueAlpha = false;
  let sawAnyAlpha = false;

  for (let y = 0; y < height; y++) {
    const srcRow = topDown ? y : height - 1 - y;
    const rowOff = pixelOffset + srcRow * rowStride;
    const dstRowOff = y * width * 4;

    for (let x = 0; x < width; x++) {
      const dst = dstRowOff + x * 4;
      if (bitsPerPixel === 24) {
        const src = rowOff + x * 3;
        rgba[dst] = buf[src + 2];
        rgba[dst + 1] = buf[src + 1];
        rgba[dst + 2] = buf[src];
        rgba[dst + 3] = 255;
      } else if (bitsPerPixel === 32) {
        const val = buf.readUInt32LE(rowOff + x * 4);
        if (compression === 3 || compression === 6) {
          rgba[dst] = extractMaskedChannel(val, rMask);
          rgba[dst + 1] = extractMaskedChannel(val, gMask);
          rgba[dst + 2] = extractMaskedChannel(val, bMask);
          const a = aMask ? extractMaskedChannel(val, aMask) : 255;
          if (aMask && a > 0 && a < 255) sawNonOpaqueAlpha = true;
          if (aMask && a > 0) sawAnyAlpha = true;
          rgba[dst + 3] = a;
        } else {
          // Standard BI_RGB 32-bit BGRA/BGRX
          rgba[dst] = buf[rowOff + x * 4 + 2];
          rgba[dst + 1] = buf[rowOff + x * 4 + 1];
          rgba[dst + 2] = buf[rowOff + x * 4];
          const a = buf[rowOff + x * 4 + 3];
          if (a > 0 && a < 255) sawNonOpaqueAlpha = true;
          if (a > 0) sawAnyAlpha = true;
          rgba[dst + 3] = a;
        }
      } else if (bitsPerPixel === 16) {
        const val = buf.readUInt16LE(rowOff + x * 2);
        rgba[dst] = extractMaskedChannel(val, rMask);
        rgba[dst + 1] = extractMaskedChannel(val, gMask);
        rgba[dst + 2] = extractMaskedChannel(val, bMask);
        rgba[dst + 3] = aMask ? extractMaskedChannel(val, aMask) : 255;
      } else if (bitsPerPixel === 8) {
        const idx = buf[rowOff + x];
        const rgb = palette[idx] ?? [0, 0, 0];
        rgba[dst] = rgb[0];
        rgba[dst + 1] = rgb[1];
        rgba[dst + 2] = rgb[2];
        rgba[dst + 3] = 255;
      } else if (bitsPerPixel === 4) {
        const byte = buf[rowOff + (x >> 1)];
        const idx = x % 2 === 0 ? (byte >> 4) & 0x0f : byte & 0x0f;
        const rgb = palette[idx] ?? [0, 0, 0];
        rgba[dst] = rgb[0];
        rgba[dst + 1] = rgb[1];
        rgba[dst + 2] = rgb[2];
        rgba[dst + 3] = 255;
      } else {
        const byte = buf[rowOff + (x >> 3)];
        const bit = (byte >> (7 - (x & 7))) & 1;
        const rgb = palette[bit] ?? [0, 0, 0];
        rgba[dst] = rgb[0];
        rgba[dst + 1] = rgb[1];
        rgba[dst + 2] = rgb[2];
        rgba[dst + 3] = 255;
      }
    }
  }

  // Many legacy 32-bit BI_RGB BMP encoders write alpha=0 across all pixels (BGRX).
  // Treat all-zero alpha as opaque (255) unless valid alpha pixels exist.
  let hasAlpha = false;
  if (bitsPerPixel === 32) {
    if (!sawAnyAlpha) {
      for (let i = 3; i < rgba.length; i += 4) {
        rgba[i] = 255;
      }
    } else {
      hasAlpha = sawNonOpaqueAlpha || rgba.some((_, i) => i % 4 === 3 && rgba[i] === 0);
    }
  }

  return { width, height, rgba, hasAlpha };
}
