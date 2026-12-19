export const previewPower = 80;

// Only the idle flight preview uses a reference throw. Never alter a release.
export function previewPlan(settings, idle) {
  return idle && settings.style !== 'PUTT' ? { ...settings, power: previewPower, late: false } : settings;
}

// Interpolate continuous controls only. Use the new player's stance immediately.
export function smoothAim(from, to, t) {
  if (t >= 1 || from.player !== to.player || from.style !== to.style) return to;
  const yaw = to.aim - from.aim;
  return {
    ...to,
    aim: from.aim + (yaw - 360 * Math.round(yaw / 360)) * t,
    pitch: from.pitch + (to.pitch - from.pitch) * t,
    lean: from.lean + (to.lean - from.lean) * t,
    power: from.power + (to.power - from.power) * t,
  };
}
