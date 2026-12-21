// The standalone prototype keeps its playtesting tools. Never ship the answers.
const fs = require('node:fs');
const source = fs.readFileSync('../resonance.html', 'utf8');
const game = source.replace(/\/\* local-only \*\/[\s\S]*?\/\* end-local \*\//g, '');
if (/solution|local-only|end-local/i.test(game)) {
  throw new Error('Resonance still contains local playtesting code');
}
fs.mkdirSync('public/ginko', { recursive: true });
fs.writeFileSync('public/ginko/resonance.html', game);
