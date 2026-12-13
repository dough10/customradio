const { workos, userData, logger } = require("../../services.js");
const asyncHandler = require("../../util/asyncHandler");
const isAdmin = require('../../util/isAdmin.js');

function trimEvent(event) {
  return event.replace('user.', '');
}

module.exports = asyncHandler(async (req, res) => {
  if (isAdmin(req)) return res.sendStatus(403);

  const { event, data } = await workos.webhooks.constructEvent({
    payload: req.body,
    sigHeader: req.headers["workos-signature"],
    secret: process.env.WORKOS_WEBHOOK_SECRET
  });

  if (event === "user.created" || event === "user.updated") {
    const logged = await userData.logUser(data);
    if (logged) logger.warning(`account: ${data.id} was ${trimEvent(event)} on workos servers`);
  }

  if (event === "user.deleted") {
    const deleted = await userData.delete(data.id);
    if (deleted) logger.warning(`account: ${data.id} was deleted from workos servers`);
  }

  return res.sendStatus(200);
});