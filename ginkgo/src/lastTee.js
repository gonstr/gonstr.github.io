const key = 'alpine-disc-golf.last-tee.v1';

export function loadTee() {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (['challenge', 'free', 'taby'].includes(saved?.mode)) return saved;
  } catch {
    // A corrupt or unavailable save shouldn't block opening the game.
  }
  return { mode: 'challenge' };
}

export function teeIndex(saved, holes, completed) {
  const index = holes.findIndex((h) => (h.n ?? h.id) === saved.hole);
  if (saved.mode !== 'challenge') return Math.max(index, 0);
  const unlocked = Math.min(completed, holes.length - 1);
  return index < 0 ? unlocked : Math.min(index, unlocked);
}

export function saveTee(mode, hole, partner) {
  const paired = partner && {
    opens: partner.opens,
    flower: partner.flower,
    scores: partner.scores,
    rethrowHole: partner.rethrowHole,
  };
  try {
    localStorage.setItem(key, JSON.stringify({ mode, hole: hole.n ?? hole.id, paired }));
  } catch {
    // Playing without persistent storage still works.
  }
}
