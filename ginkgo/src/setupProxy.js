// Loaded by react-scripts start only. No arbitrary filenames, remote clients,
// cross-origin writes, or replacement of a newer revision from another tab.
const fs = require('node:fs');
const path = require('node:path');
const { validCourseFile } = require('./courseFile');

module.exports = function setup(app) {
  app.post('/__course/save', (req, res) => {
    const host = req.headers.host;
    if (
      !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) ||
      !/^(localhost|127\.0\.0\.1|\[::1\]):\d+$/.test(host) ||
      req.headers.origin !== 'http://' + host ||
      !req.is('application/json')
    )
      return res.sendStatus(403);
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => {
      if (body.length <= 4000000) body += chunk;
    });
    req.on('end', () => {
      if (body.length > 4000000) return res.sendStatus(413);
      try {
        const { file, previous } = JSON.parse(body);
        if (!validCourseFile(file, file?.course)) return res.sendStatus(400);
        const dest = path.join(__dirname, 'courseEdits', file.course + '.json');
        const current = JSON.parse(fs.readFileSync(dest, 'utf8'));
        if (JSON.stringify(previous) !== JSON.stringify(current)) return res.sendStatus(409);
        fs.writeFileSync(dest + '.tmp', JSON.stringify(file, null, 2) + '\n');
        fs.renameSync(dest + '.tmp', dest);
        res.json({ saved: true });
      } catch {
        res.sendStatus(400);
      }
    });
  });
};
