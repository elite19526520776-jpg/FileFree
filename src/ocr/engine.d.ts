declare module 'tesseract.js-core/tesseract-core-lstm.js' {
  interface LineIterator {
    Begin(): void;
    Next(level: number): boolean;
    Empty(level: number): boolean;
    GetUTF8Text(level: number): string;
    Confidence(level: number): number;
    getBoundingBox(level: number): { x0: number; y0: number; x1: number; y1: number };
  }
  export interface Engine {
    Init(path: null, languages: string, mode: number): number;
    SetPageSegMode(mode: number): void;
    SetImageFile(orientation: number, rotation: number): number;
    Recognize(monitor: null): number;
    GetIterator(): LineIterator;
    Clear(): void;
  }
  export interface Module {
    TessBaseAPI: new () => Engine;
    FS: { writeFile(name: string, data: Uint8Array): void; unlink(name: string): void };
    destroy(iterator: LineIterator): void;
  }
  export default function load(options: {
    wasmBinary: ArrayBuffer;
    print(): void;
    printErr(): void;
    TesseractProgress(value: number): void;
  }): Promise<Module>;
}
