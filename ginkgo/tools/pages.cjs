// GitHub Pages serves directory indexes. Both routes share the root bundles.
const fs = require('node:fs');
const html = fs.readFileSync('build/index.html', 'utf8');
for (const [route, title] of [['discgolf', 'Disc golf'], ['ginko', 'Ginkgo']]) {
  fs.mkdirSync('build/' + route, { recursive: true });
  const page = html.replace('<title>Gonstr</title>', '<title>' + title + '</title>');
  fs.writeFileSync('build/' + route + '/index.html', route === 'ginko'
    ? page.replace('</head>', '<meta name="robots" content="noindex"></head>')
    : page);
}
