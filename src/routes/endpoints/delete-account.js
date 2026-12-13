const { workos } = require("../../services.js");
const asyncHandler = require("../../util/asyncHandler");

const COOKIE_NAME = 'wos-session';

module.exports = asyncHandler(async (req, res) => {
  const { user } = req;

  if (!user?.id) return res.sendStatus(404);

  await workos.userManagement.deleteUser(user.id);

  if (req.session) {
    await new Promise((resolve, reject) => {
      req.session.destroy(err => {
        if (err) reject(err);
        else resolve();
      });
    });
  }

  res.clearCookie(COOKIE_NAME);
  res.clearCookie('connect.sid');

  return res.redirect('/');
});