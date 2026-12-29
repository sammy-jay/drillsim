import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** Home-screen icon for iOS: the logo mark, full bleed (iOS rounds the corners itself). */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#d9480f" }}>
        <svg width="150" height="150" viewBox="2 2 28 28">
          <path
            d="M16 5 L10.5 22 M16 5 L21.5 22 M12.2 16.5 H19.8 M13.6 12 H18.4 M11.3 19.5 L20.7 19.5 M16 5 V24"
            stroke="#ffffff"
            strokeWidth="1.7"
            strokeLinecap="round"
            fill="none"
          />
          <path d="M13.8 24 H18.2 L16 27.5 Z" fill="#ffffff" />
        </svg>
      </div>
    ),
    size,
  );
}
