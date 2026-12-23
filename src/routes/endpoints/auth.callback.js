const {workos, userData, logger} = require('./../../services.js');
const asyncHandler = require('../../util/asyncHandler.js');
const { decodeJwt } = require('jose');

const THIRTY_DAYS = 1000 * 60 * 60 * 24 * 30;

module.exports = asyncHandler(async (req, res) => {
  const { code, state } = req.query;
  if (!code) {
    return res.status(400).send('Missing code');
  }
  const { user, accessToken, sealedSession } = await workos.userManagement.authenticateWithCode({
    clientId: process.env.WORKOS_CLIENT_ID,
    code,
    session: {
      sealSession: true,
      cookiePassword: process.env.COOKIE_SECRET,
    },
  });
  if (!user.emailVerified) {
    return res.status(401).send('User must verify email');
  }
  const claims = decodeJwt(accessToken);
  const userWithRole = {
    ...user,
    role: claims.role || null,
    roles: claims.roles || [],
    permissions: claims.permissions || [],
    organizationId: claims.org_id || null,
  };
  try {
    await userData.logUser(userWithRole);
  } catch (err) {
    logger.error(`Failed to persist ${user.id}: ${err}`);
    throw err;
  }
  req.session.user = userWithRole;
  res.cookie('wos-session', sealedSession, {
    path: '/',
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: THIRTY_DAYS
  });
  let redirect = "/";
  if (state) {
    try {
      const parsed = JSON.parse(state);
      if (
        typeof parsed.ref === "string" &&
        parsed.ref.startsWith("/")
      ) {
        redirect = parsed.ref;
      }
    } catch {}
  }
  res.redirect(redirect);
});