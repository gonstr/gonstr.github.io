const key = (hole) => 'alpine-disc-golf.free-play.best.v1.' + hole;

export function loadBest(hole) {
  try {
    const score = Number(localStorage.getItem(key(hole)));
    return Number.isSafeInteger(score) && score > 0 ? score : null;
  } catch {
    return null;
  }
}

export function recordBest(hole, throws, previous) {
  const saved = loadBest(hole);
  const best = Math.min(throws, previous ?? Infinity, saved ?? Infinity);
  if (best === saved) return { best, unsaved: false };
  try {
    localStorage.setItem(key(hole), String(best));
    return { best, unsaved: false };
  } catch {
    return { best, unsaved: true };
  }
}
