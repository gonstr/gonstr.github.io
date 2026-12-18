const key = 'alpine-disc-golf.last-tee.v1';

const courseKey = (mode) => key + (mode === 'taby' ? '.taby' : '.homeward');

export function loadTee(course) {
  try {
    const saved = JSON.parse((course && localStorage.getItem(courseKey(course))) || localStorage.getItem(key));
    const matches = !course || courseKey(saved?.mode) === courseKey(course);
    if (matches && ['challenge', 'free', 'taby'].includes(saved?.mode)) return saved;
  } catch {
    // A corrupt or unavailable save shouldn't block opening the game.
  }
  return { mode: course === 'taby' ? 'taby' : 'challenge' };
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
    // Preserve a legacy single-course save if the other course is opened first.
    const previous = loadTee();
    const previousKey = courseKey(previous.mode);
    if (previous.hole != null && !localStorage.getItem(previousKey)) {
      localStorage.setItem(previousKey, JSON.stringify(previous));
    }
    const data = JSON.stringify({ mode, hole: hole.n ?? hole.id, paired });
    localStorage.setItem(courseKey(mode), data);
    localStorage.setItem(key, data);
  } catch {
    // Playing without persistent storage still works.
  }
}
