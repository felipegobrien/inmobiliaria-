import { ImageResponse } from "next/og";
import { MARK_LETTER, MARK_PIN, WORDMARK } from "@/components/Brand";

const stroke = {
  fill: "none",
  strokeWidth: 10,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Ercada — Encuentra tu próximo hogar en Colombia";

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "#047857",
          color: "white",
          fontFamily: "sans-serif",
        }}
      >
        <svg width="230" height="230" viewBox="0 0 100 100" {...stroke}>
          <path d={MARK_PIN} stroke="#ffffff" />
          <path d={MARK_LETTER} stroke="#fcd34d" />
        </svg>
        <svg
          width="417"
          height="100"
          viewBox="0 0 275 66"
          style={{ marginTop: 14 }}
          {...stroke}
        >
          <path d={WORDMARK} stroke="#ffffff" />
        </svg>
        <div style={{ fontSize: 36, marginTop: 34, color: "#ffffff" }}>
          Encuentra tu próximo hogar en Colombia
        </div>
        <div style={{ fontSize: 26, marginTop: 14, color: "#fcd34d" }}>
          Apartamentos, casas y locales · venta y arriendo
        </div>
      </div>
    ),
    size,
  );
}
