const { logger } = require('../../services.js');
const isAdmin = require('../../util/isAdmin.js');
const setIntervals = require('../../util/intervals.js');

const recentLogs = [];

logger.on('line', (line) => {
  recentLogs.push(line);
  if (recentLogs.length > 200) {
    recentLogs.shift();
  }
});

module.exports = (req, res) => {
  if (!isAdmin(req)) return res.status(403).send('You shall not pass');

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');

  res.flushHeaders();

  const cleanupIntervals = setIntervals([
    {
      fn: () => res.write(": heartbeat\n\n"),
      timer: 15_000
    }
  ]);

  const send = (line) => {
    res.write(`data: ${JSON.stringify(line)}\n\n`);
  };

  for (const line of recentLogs) send(line);

  logger.on('line', send);

  req.on('close', () => {
    cleanupIntervals();
    logger.off('line', send);
  });
};
