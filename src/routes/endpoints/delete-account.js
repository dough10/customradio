const { workos } = require("../../services.js");
const asyncHandler = require("../../util/asyncHandler");

module.exports = asyncHandler(async (req, res) => {
  const { user } = req;

  if (!user?.id) return res.sendStatus(404);

  await workos.userManagement.deleteUser(user.id);

  res.clearCookie('wos-session');
  
  return res.redirect('/');
});