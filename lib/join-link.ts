import QRCode from "../vendor/qr-code/index.js";

// The payload contains the public room code only, never a host or player token.
export function joinUrl(origin: string, code: string): string {
  const url = new URL("/", origin);
  url.searchParams.set("join", code);
  return url.href;
}

export function qrMatrix(url: string): boolean[][] {
  // 0 selects the smallest suitable QR version; error correction M (15%).
  const qr = new QRCode(0, 0);
  qr.addData(url);
  qr.make();
  const n = qr.getModuleCount();
  return Array.from({length: n}, (_, row) =>
    Array.from({length: n}, (_, col) => qr.isDark(row, col)));
}
