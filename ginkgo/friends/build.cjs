// Build a single file with the renderer, Rapier WASM, terrain and UI inline.
const fs = require('node:fs'),
  path = require('node:path'),
  webpack = require('webpack');
const TerserPlugin = require('terser-webpack-plugin');
const dir = path.resolve(__dirname, '../node_modules/.cache/taby-friends');
webpack(
  {
    mode: 'production',
    entry: path.join(__dirname, 'app.js'),
    devtool: false,
    output: { path: dir, filename: 'game.js', publicPath: '' },
    module: { rules: [{ test: /\.bin$/, type: 'asset/inline' }] },
    optimization: { minimizer: [new TerserPlugin({ extractComments: false })] },
    performance: { hints: false },
  },
  (err, stats) => {
    if (err || stats.hasErrors()) {
      console.error(err || stats.toString({ errors: true }));
      process.exitCode = 1;
      return;
    }
    const read = (p) => fs.readFileSync(p, 'utf8');
    const code = read(path.join(dir, 'game.js')).replace(/<\/script/gi, '<\\/script');
    const notices = [
      'Three.js',
      read(require.resolve('three').replace(/build[\\/]three.cjs$/, 'LICENSE')),
      'Rapier 3D • Dimforge • Apache 2.0',
      read(path.join(__dirname, '../node_modules/@xtuc/long/LICENSE')),
    ].join('\n');
    const html = read(path.join(__dirname, 'template.html'))
      .replace('/*BUNDLE*/', () => code)
      .replace(
        '</html>',
        () => '<pre hidden>' + notices.replaceAll('&', '&amp;').replaceAll('<', '&lt;') + '</pre></html>',
      );
    const dest = path.resolve(__dirname, process.argv.includes('--pages') ? '../build/sundaythree.html' : '../../sundaythree.html');
    fs.writeFileSync(dest, html);
    console.log(dest, html.length);
  },
);
