export function sessionCookieOptions(req, maxAge) {
  return {
    httpOnly: true,
    path: '/',
    // Direct HTTP NAS deployment needs non-Secure cookies. For HTTPS behind a
    // reverse proxy, explicitly set COOKIE_SECURE=true in the server environment.
    secure: process.env.COOKIE_SECURE === undefined
      ? req?.secure === true : process.env.COOKIE_SECURE === 'true',
    sameSite: process.env.NODE_ENV === 'production' ? 'strict' : 'lax',
    ...(maxAge === undefined ? {} : { maxAge })
  };
}
