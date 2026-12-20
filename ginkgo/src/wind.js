// Hole coordinates in metres per second. +x is right and +z is down the fairway.
// A fixed forecast keeps retries, saved rounds and online seats in sync.
export function withWind(hole, index = 0) {
  if (hole.wind) return hole;
  const angle = ((index * 137 + (hole.n ? 70 : -50)) * Math.PI) / 180;
  const speed = 1.5 + ((index * 7 + 4) % 11) * 0.2;
  return { ...hole, wind: { x: speed * Math.sin(angle), z: speed * Math.cos(angle) } };
}

// Arrows point where the air moves, relative to the current aim.
export function windLabel(wind, aim = 0) {
  const speed = Math.hypot(wind.x, wind.z);
  if (speed < 0.05) return 'Calm';
  const angle = Math.atan2(wind.x, wind.z) - (aim * Math.PI) / 180;
  const sector = (Math.round((4 * angle) / Math.PI) % 8 + 8) % 8;
  const labels = [
    '↑ Tailwind', '↗ Tailwind', '→ Crosswind', '↘ Headwind',
    '↓ Headwind', '↙ Headwind', '← Crosswind', '↖ Tailwind',
  ];
  return labels[sector] + ' · ' + speed.toFixed(1) + ' m/s';
}
