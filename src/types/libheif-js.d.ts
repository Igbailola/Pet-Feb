declare module "libheif-js/wasm-bundle" {
  export interface HeifImageDataLike {
    data: Uint8ClampedArray;
    width: number;
    height: number;
  }

  export interface HeifImageHandle {
    get_width(): number;
    get_height(): number;
    is_primary?(): boolean;
    has_alpha_channel?(): boolean;
    display(
      imageData: HeifImageDataLike,
      callback: (displayData: HeifImageDataLike | null) => void
    ): void;
    free(): void;
  }

  export class HeifDecoder {
    decode(data: Uint8Array): HeifImageHandle[];
  }

  const libheif: {
    HeifDecoder: typeof HeifDecoder;
  };
  export default libheif;
}

declare module "libheif-js" {
  export * from "libheif-js/wasm-bundle";
  export { default } from "libheif-js/wasm-bundle";
}
