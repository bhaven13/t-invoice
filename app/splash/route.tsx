import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import path from "node:path";

export const runtime = "nodejs";

/** Generates iOS launch screens: app icon centred on the app background. */
export async function GET(request: Request) {
    const { searchParams } = new URL(request.url);
    const w = Math.min(Math.max(Number(searchParams.get("w")) || 1179, 320), 2000);
    const h = Math.min(Math.max(Number(searchParams.get("h")) || 2556, 480), 3000);
    const icon = await readFile(path.join(process.cwd(), "public", "apple-icon.png"));
    const src = `data:image/png;base64,${icon.toString("base64")}`;
    const size = Math.round(w * 0.26);
    return new ImageResponse(
        (
            <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#f8fafd" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} width={size} height={size} style={{ borderRadius: size * 0.225 }} alt="" />
            </div>
        ),
        { width: w, height: h, headers: { "Cache-Control": "public, max-age=31536000, immutable" } }
    );
}
