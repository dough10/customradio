const { logger, workos } = require('../../services.js');
const { injectSecrets } = require('../../config/secrets.js');

injectSecrets([
  'COOKIE_SECRET'
]);

const COOKIE_NAME = 'wos-session';
const THIRTY_DAYS = 1000 * 60 * 60 * 24 * 30;

const bypass = [
  '/logs',
  '/metrics',
  '/progress'
];

module.exports = async (req, res, next) => {
  if (req.session?.user) {
    req.user = req.session.user;
    return next();
  }

  const sealed = req.cookies[COOKIE_NAME];
  if (!sealed) return next();

  try {
    const session = await workos.userManagement.loadSealedSession({
      sessionData: sealed,
      cookiePassword: process.env.COOKIE_SECRET,
    });

    const { authenticated, user, role, roles, permissions, organizationId } = await session.authenticate();

    if (!authenticated || !user) {
      res.clearCookie(COOKIE_NAME);
      return next();
    }

    let userWithRole = {
      ...user,
      role: role || null,
      roles: roles || [],
      permissions: permissions || [],
      organizationId: organizationId || null,
    };

    const refreshResult = await session.refresh();

    if (refreshResult.authenticated && refreshResult.sealedSession) {
      userWithRole = {
        ...refreshResult.user,
        role: refreshResult.role || null,
        roles: refreshResult.roles || [],
        permissions: refreshResult.permissions || [],
        organizationId: refreshResult.organizationId || null,
      };

      res.cookie(COOKIE_NAME, refreshResult.sealedSession, {
        path: '/',
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: THIRTY_DAYS,
      });
    }

    req.session.user = userWithRole;
    req.user = userWithRole;

  } catch (err) {
    res.clearCookie(COOKIE_NAME);
  }

  return next();
};
