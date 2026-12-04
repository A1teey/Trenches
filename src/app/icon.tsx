import { ImageResponse } from "next/og";
import { IconArt } from "@/lib/icon-art";

// Browser tab icon (32) and the home-screen sizes the manifest needs (192, 512).
// Served at /icon/32, /icon/192 and /icon/512; generated once at build time.
const SIZES = [32, 192, 512] as const;

export function generateImageMetadata() {
  return SIZES.map((s) => ({
    id: String(s),
    size: { width: s, height: s },
    contentType: "image/png",
  }));
}

export default async function Icon({ id }: { id: Promise<string | number> }) {
  const size = Number(await id);
  return new ImageResponse(<IconArt size={size} />, { width: size, height: size });
}
