// Read NODE_ENV when handling the request, after server.js has loaded its env files.
export function requireDevelopmentQa(req, res, next) {
  if (process.env.NODE_ENV === 'production') {
    return res.status(404).json({ error: 'Not found' });
  }
  if (req.user?.role !== 'DEVELOPER') {
    return res.status(403).json({ error: 'QA tools require a developer account' });
  }
  next();
}
