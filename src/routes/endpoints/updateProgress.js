const UserData = require('../../model/UserData.js');
const { updater, scraper, uptime, userData } = require('../../services.js');
const isAdmin = require('../../util/isAdmin.js');
const setIntervals = require('../../util/intervals.js');

const EVENTS = {
  start: 'start',
  batchStart: 'batchStart',
  batchComplete: 'batchComplete',
  progress: 'progress',
  done: 'done',
  stopped: 'stopped'
};

module.exports = (req, res) => {
  if (!isAdmin(req)) return res.status(403).send('You shall not pass');

  const send = (value) => {
    res.write(`data: ${JSON.stringify(value)}\n\n`);
  };

  const sendUptime = _ => send({
    uptime: uptime()
  });

  const sendUpdate = v => send({
    ...v,
    type: 'update'
  });

  const sendScrape = v => send({
    ...v,
    type: 'scrape'
  });

  const sendUserData = userStats => send({
    userStats
  });

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');

  res.flushHeaders();

  sendUptime()
  userData.on(UserData.EVENTS.CHANGE, sendUserData);

  const cleanupIntervals = setIntervals([
    {
      fn: sendUptime,
      timer: 1_000
    }, {
      fn: async () => sendUserData(await userData.stats()),
      timer: 900_000
    }
  ]);

  const events = Object.values(EVENTS);
  for (const ev of events) {
    updater.on(ev, sendUpdate);
    scraper.on(ev, sendScrape);
  }

  req.on('close', () => {
    cleanupIntervals();
    userData.off(UserData.EVENTS.CHANGE, sendUserData);
    for (const ev of events) {
      updater.off(ev, sendUpdate);
      scraper.off(ev, sendScrape);
    }
  });
};