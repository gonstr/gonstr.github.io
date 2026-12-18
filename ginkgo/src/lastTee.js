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

// Existing Täby saves can contain a partner or be between story encounters.
// Keep them for Ginkgo and store only a hole identifier for public rounds.
export function loadSoloTee(course, special) {
  const previous = loadTee(course);
  if (special) return previous.mode === 'free' ? { mode: 'challenge' } : previous;

  const mode = course === 'taby' ? 'taby' : 'free';
  try {
    const hole = JSON.parse(localStorage.getItem(courseKey(mode) + '.free'));
    if (hole != null) return { mode, hole };
  } catch {
    // Fall back to an older Homeward free play save.
  }
  return previous.mode === 'free' ? { mode, hole: previous.hole } : { mode };
}

export function saveFreeTee(mode, hole) {
  try {
    localStorage.setItem(courseKey(mode) + '.free', JSON.stringify(hole.n ?? hole.id));
  } catch {
    // Storage is optional.
  }
}
