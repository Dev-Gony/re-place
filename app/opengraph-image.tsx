import { ImageResponse } from "next/og";

import { SERVICE_NAME, SERVICE_TAGLINE } from "@/lib/site-config";

export const alt = `${SERVICE_NAME} ${SERVICE_TAGLINE}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#ffffff",
          color: "#171717",
          padding: "72px",
          border: "24px solid #171717",
        }}
      >
        <div style={{ display: "flex", fontSize: 34, fontWeight: 700 }}>
          {SERVICE_NAME}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ display: "flex", fontSize: 72, fontWeight: 800 }}>
            사장님과 블로거를 무료로 연결합니다
          </div>
          <div style={{ display: "flex", fontSize: 30, color: "#666666" }}>
            공개 글은 홍보로, 개선 의견은 사장님에게만
          </div>
        </div>
      </div>
    ),
    size,
  );
}
