import React from "react";

interface Props {
  ramPercent: number;
  size?: number;
}

export const PixelCatMascot: React.FC<Props> = ({ ramPercent, size = 76 }) => {
  const mood = ramPercent >= 85 ? "panic" : ramPercent >= 62 ? "alert" : "chill";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      aria-label={`Tutu si Kucing Oren (${mood})`}
      style={{ flexShrink: 0 }}
    >
      {/* Ears */}
      <rect x="2" y="2" width="2" height="2" fill="#FF8A3D" />
      <rect x="12" y="2" width="2" height="2" fill="#FF8A3D" />
      <rect x="3" y="3" width="1" height="1" fill="#FFB36B" />
      <rect x="12" y="3" width="1" height="1" fill="#FFB36B" />
      {/* Head */}
      <rect x="2" y="4" width="12" height="9" fill="#FF8A3D" />
      <rect x="1" y="6" width="1" height="5" fill="#FF8A3D" />
      <rect x="14" y="6" width="1" height="5" fill="#FF8A3D" />
      {/* Tabby stripes */}
      <rect x="7" y="4" width="2" height="2" fill="#C95616" />
      <rect x="5" y="4" width="1" height="1" fill="#C95616" />
      <rect x="10" y="4" width="1" height="1" fill="#C95616" />
      {/* Cheeks & muzzle */}
      <rect x="5" y="9" width="6" height="4" fill="#FAF3EB" />
      <rect x="3" y="9" width="1" height="1" fill="#FB7185" />
      <rect x="12" y="9" width="1" height="1" fill="#FB7185" />
      {/* Eyes based on RAM mood */}
      {mood === "chill" && (
        <>
          <rect x="4" y="7" width="2" height="1" fill="#1A1614" />
          <rect x="10" y="7" width="2" height="1" fill="#1A1614" />
        </>
      )}
      {mood === "alert" && (
        <>
          <rect x="4" y="6" width="2" height="2" fill="#1A1614" />
          <rect x="10" y="6" width="2" height="2" fill="#1A1614" />
          <rect x="4" y="6" width="1" height="1" fill="#FAF3EB" />
          <rect x="10" y="6" width="1" height="1" fill="#FAF3EB" />
        </>
      )}
      {mood === "panic" && (
        <>
          <rect x="4" y="6" width="2" height="2" fill="#FB7185" />
          <rect x="10" y="6" width="2" height="2" fill="#FB7185" />
          <rect x="7" y="11" width="2" height="2" fill="#FB7185" />
        </>
      )}
      {/* Nose & mouth */}
      <rect x="7" y="9" width="2" height="1" fill="#FB7185" />
      {mood !== "panic" && <rect x="7" y="11" width="2" height="1" fill="#1A1614" />}
      {/* Paws */}
      <rect x="3" y="13" width="3" height="2" fill="#FAF3EB" />
      <rect x="10" y="13" width="3" height="2" fill="#FAF3EB" />
    </svg>
  );
};
