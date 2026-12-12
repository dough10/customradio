const { workos, userData, logger } = require("../../services.js");
const asyncHandler = require("../../util/asyncHandler");

function trimEvent({event}) {
  return event.replace('user.', '');
}

module.exports = asyncHandler(async (req, res) => {
  const event = await workos.webhooks.constructEvent({
    payload: req.body,
    sigHeader: req.headers["workos-signature"],
    secret: process.env.WORKOS_WEBHOOK_SECRET
  });

  if (event.event === "user.created" || event.event === "user.updated") {
    if (await userData.logUser(event.data))
      logger.info(`account: ${event.data.id} was ${trimEvent(event)}`);
  }

  if (event.event === "user.deleted") {
    if (await userData.delete(event.data.id)) 
      logger.info(`account: ${event.data.id} was deleted`);
  }

  return res.sendStatus(200);
});