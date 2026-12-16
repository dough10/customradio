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

const bind2Events = fn => {
  for (const ev of Object.values(EVENTS)) fn(ev);
};

module.exports = (req, res) => {
  if (!isAdmin(req)) return res.status(403).send('You shall not pass');

  let closed = false;

  const send = value => {
    if (closed || res.destroyed || res.writableEnded) return;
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

  sendUptime();
  
  const intervals = setIntervals([
    {
      fn: sendUptime,
      timer: 1_000
    }, {
      fn: async () => sendUserData(await userData.stats()),
      timer: 60 * 60 * 1_000
    }
  ]);

  userData.on(UserData.EVENTS.CHANGE, sendUserData);

  bind2Events(ev => {
    updater.on(ev, sendUpdate);
    scraper.on(ev, sendScrape);
  });

  res.on('close', () => {
    if (closed) return;
    closed = true;

    intervals.clearAll();

    userData.off(UserData.EVENTS.CHANGE, sendUserData);

    bind2Events(ev => {
      updater.off(ev, sendUpdate);
      scraper.off(ev, sendScrape);
    });
  });
};