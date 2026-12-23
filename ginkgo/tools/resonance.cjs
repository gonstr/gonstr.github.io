// The standalone prototype keeps its playtesting tools. Never ship the answers.
const fs = require('node:fs');
const source = fs.readFileSync('../resonance.html', 'utf8');
const game = source.replace(/\/\* local-only \*\/[\s\S]*?\/\* end-local \*\//g, '');
if (/solution|local-only|end-local/i.test(game)) {
  throw new Error('Resonance still contains local playtesting code');
}
fs.mkdirSync('public/ginko', { recursive: true });
fs.writeFileSync('public/ginko/resonance.html', game);

// Compile Facets in player-only mode. The editor, worker and answers stay local.
const { minify_sync } = require('terser');
const html = fs.readFileSync('../facets.html', 'utf8')
  .replace(/<!-- local-only -->[\s\S]*?<!-- end-local -->/g, '');
const { code } = minify_sync(fs.readFileSync('../facets.js', 'utf8'), {
  compress: { global_defs: { 'window.FACETS_PLAYER_ONLY': true }, passes: 3, toplevel: true },
  mangle: false,
});
if (/facets-lab|editor|draft|\bsolution|solver|local-only|end-local|editAt|initLab|new Worker/i.test(html + code)) {
  throw new Error('Facets still contains local playtesting code');
}
fs.writeFileSync('public/ginko/facets.html', html);
fs.writeFileSync('public/ginko/facets.js', code);
for (const file of ['facets-geometry.js', 'facets-levels.js']) {
  fs.copyFileSync('../' + file, 'public/ginko/' + file);
}
