// Shared by the development editor and its loopback-only save endpoint.
function validCourseFile(file, course) {
  if (
    !file ||
    file.version !== 1 ||
    file.course !== course ||
    !['taby', 'homeward'].includes(course) ||
    !file.changes ||
    Object.getPrototypeOf(file.changes) !== Object.prototype
  )
    return false;
  const entries = Object.entries(file.changes);
  if (entries.length > 12000) return false;
  return entries.every(([id, p]) => {
    if (!/^(?:tee|basket|tree|rock|brush|hill|ledge):[0-9]+[AB]?(?::[a-zA-Z0-9-]+)?$/.test(id)) return false;
    const [kind, hole] = id.split(':');
    const anchor = kind === 'tee' || kind === 'basket';
    if (p === null) return !anchor;
    if (!p || typeof p !== 'object' || Array.isArray(p)) return false;
    const within = (v, min, max) => Number.isFinite(v) && v >= min && v <= max;
    if (!within(p.x, -200, 1400) || !within(p.y, -200, 1400)) return false;
    if (p.kind !== kind || p.hole !== hole) return false;
    if (
      !Object.keys(p).every((k) =>
        ['kind', 'hole', 'x', 'y', 'r', 'ry', 'height', 'species', 'angle', 'offset'].includes(k)
      )
    )
      return false;
    if (anchor) return Object.keys(p).length === 4;
    if (p.offset !== undefined && (!['tree', 'brush', 'rock'].includes(kind) || !within(p.offset, -12, 12)))
      return false;
    if (!within(p.r, 0.05, 40)) return false;
    if (kind === 'tree')
      return (
        within(p.height, 3, 30) &&
        within(p.r, 0.05, 1.5) &&
        (course === 'taby' && /^tree:\d+[AB]?:belt-\d+$/.test(id)
          ? p.species === 'background'
          : (course === 'taby' ? ['pine', 'spruce', 'birch'] : ['oak']).includes(p.species))
      );
    if (kind === 'ledge' || kind === 'hill')
      return within(p.height, -12, 12) && within(p.ry, 0.5, 40) && within(p.angle, -7, 7);
    return within(p.r, 0.05, 10);
  });
}

module.exports = { validCourseFile };
