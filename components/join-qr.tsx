"use client";
import {useEffect, useMemo, useRef} from "react";
import {joinUrl, qrMatrix} from "../lib/join-link";

export function JoinQR({origin, code}: {origin: string; code: string}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const matrix = useMemo(() => origin && code ? qrMatrix(joinUrl(origin, code)) : null, [origin, code]);
  useEffect(() => {
    if (!matrix || !canvas.current) return;
    const ctx = canvas.current.getContext("2d");
    if (!ctx) return;
    // Four-module white quiet zone on all sides and integer-sized dark modules.
    const scale = 8, quiet = 4;
    const size = (matrix.length + 2 * quiet) * scale;
    canvas.current.width = canvas.current.height = size;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = "#000";
    matrix.forEach((row, y) => row.forEach((dark, x) => {
      if (dark) ctx.fillRect((x + quiet) * scale, (y + quiet) * scale, scale, scale);
    }));
  }, [matrix]);
  if (!matrix) return null;
  return <figure className="join-qr">
    <canvas ref={canvas} role="img" aria-label={`Pelin ${code} liittymis-QR-koodi`}/>
    <figcaption>Skannaa puhelimen kameralla</figcaption>
  </figure>;
}
