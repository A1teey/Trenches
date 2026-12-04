/**
 * App icon artwork for next/og ImageResponse (rendered to PNG at build time).
 * A white crescent moon and two stars on indigo. The moon sits well inside
 * the central 80% "safe zone", so the same art works as an Android maskable
 * icon. Placeholder until there's real brand artwork.
 */

export const BRAND_INDIGO = "#4f46e5";

export function IconArt({ size }: { size: number }) {
  const moon = size * 0.5;
  const bite = size * 0.42;
  const star = (x: number, y: number, d: number) => (
    <div
      style={{
        position: "absolute",
        left: size * x,
        top: size * y,
        width: size * d,
        height: size * d,
        borderRadius: "50%",
        background: "#ffffff",
      }}
    />
  );

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        position: "relative",
        background: BRAND_INDIGO,
      }}
    >
      {/* Moon: a white disc with an indigo disc taking a bite out of it */}
      <div
        style={{
          position: "absolute",
          left: (size - moon) / 2 - size * 0.03,
          top: (size - moon) / 2,
          width: moon,
          height: moon,
          borderRadius: "50%",
          background: "#ffffff",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: (size - moon) / 2 + size * 0.13,
          top: (size - moon) / 2 - size * 0.06,
          width: bite,
          height: bite,
          borderRadius: "50%",
          background: BRAND_INDIGO,
        }}
      />
      {star(0.66, 0.3, 0.045)}
      {star(0.72, 0.46, 0.03)}
    </div>
  );
}
