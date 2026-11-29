let app = null;
let initError = null;

try {
  app = require('../server/app');
} catch (err) {
  initError = err;
  console.error('Failed to initialize server/app:', err);
}

module.exports = (req, res) => {
  if (initError || !app) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({
      error: initError ? `Server startup error: ${initError.message}` : 'Server app failed to load.',
    }));
    return;
  }
  return app(req, res);
};
