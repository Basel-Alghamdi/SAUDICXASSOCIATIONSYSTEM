import { ImageResponse } from "next/og";

const SIZES = new Set([180, 192, 512]);

/** PWA icon: an orbit (مدار) drawn with shapes only, so no font is needed. */
export async function GET(_req: Request, ctx: { params: Promise<{ size: string }> }) {
  const { size: raw } = await ctx.params;
  const size = SIZES.has(Number(raw)) ? Number(raw) : 192;
  const ring = Math.round(size * 0.56);
  const dot = Math.round(size * 0.13);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#04050d" }}>
        <div
          style={{
            width: ring,
            height: ring,
            borderRadius: "50%",
            border: `${Math.round(size * 0.06)}px solid #5a3cf0`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            position: "relative",
          }}
        >
          <div style={{ width: dot * 1.6, height: dot * 1.6, borderRadius: "50%", background: "#7deaff" }} />
          <div style={{ position: "absolute", top: -dot / 2 - size * 0.03, left: ring / 2 - dot / 2 - size * 0.03, width: dot, height: dot, borderRadius: "50%", background: "#ffeab0" }} />
        </div>
      </div>
    ),
    { width: size, height: size, headers: { "Cache-Control": "public, max-age=86400" } },
  );
}
