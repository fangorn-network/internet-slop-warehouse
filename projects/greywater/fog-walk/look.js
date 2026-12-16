// The crossing's tuned look. The F9 / ?debug=1 panel edits a live copy of this object and its
// "Copy config JSON" button prints the same shape, so a tuned result can be pasted back here.
export const look = {
  renderer: { toneMapping: 'AgX', exposure: 1.15, pixelRatio: 1.25 },
  // source 'fog': a procedural fog dome (fog-environment.js), horizon = fog colour, PMREM-filtered.
  // source 'hdri': the photographed `hdri` from parts/haven (Misty Pines is overcast, but its dark pine
  // horizon under-lights walls in fog this dense). Either swap hook works live from the F9 panel.
  environment: { source: 'fog', hdri: 'ph-misty-pines.hdr', intensity: 1.45, rotation: 0, zenith: 1.3, ground: 0.32, glow: 0.55 },
  // In fog this thick the sun is a brighter patch of sky. It sets direction and soft shading, not hard shadows.
  sun: { intensity: 0.35, color: '#ffeedd', elevation: 52, azimuth: 143, shadowRadius: 9 },
  fill: { intensity: 0.05 },
  // Dense fog: the old density past the clear zone, scaled. `clear` is the soft radius (m) that keeps local contrast.
  fog: { color: '#b6b7ae', density: 0.009, groundDensity: 0.034, clear: 5.5, scale: 1.05 },
  ao: { enabled: true, intensity: 0.9, radius: 0.55, distanceFalloff: 1.0, fadeDensity: 0.028 },
  grade: { vignette: 0.2, contrast: 1.04, saturation: 0.96 },
  surface: { damp: 0.55 },
};
