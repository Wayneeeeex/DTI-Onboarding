export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !req.user.role) {
      return res.status(401).json({ error: 'Unauthorized: No role found in token' });
    }
    
    // Developer role has all-access pass to every endpoint
    if (req.user.role === 'DEVELOPER' || allowedRoles.includes(req.user.role)) {
      return next();
    }
    
    return res.status(403).json({ error: `Forbidden: Requires one of [${allowedRoles.join(', ')}]` });
  };
}
