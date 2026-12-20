const started = Date.now();

require('dotenv').config();

const { injectSecrets } = require('./config/secrets.js');

injectSecrets([
  'WORKOS_API_KEY',
  'WORKOS_CLIENT_ID',
  'REDIS_PASSWORD',
  'MONGODB_URL'
]);

const { WorkOS } = require('@workos-inc/node');

const Stations = require('./model/Stations.js');
const UserData = require('./model/UserData.js');
const Alerts = require('./model/Alerts.js');
const Posts = require('./model/Posts.js');
const Mongo = require('./model/Mongo.js');
const DatabaseUpdater = require('./util/DatabaseUpdater.js');
const IcecastDBScraper = require('./util/IcecastDBScraper.js');

const getRedisClient = require('./model/getRedisClient.js');
const msToHhMmSs = require('./util/msToHhMmSs.js');
const isAdmin = require('./util/isAdmin.js');

const logUpdates = require('./util/logUpdates.js');
const logScrape = require('./util/logScrape.js');

const Logger = require('./util/logger.js');

const logLevel = process.env.LOG_LEVEL || 'info';
const logger = new Logger(logLevel);

const DB_PATH = 'data/customradio.db';

// app data
const stations = new Stations(DB_PATH);
const userData = new UserData(DB_PATH);
const alerts = new Alerts(DB_PATH);
const posts = new Posts(DB_PATH);

// analytics
const mongo = new Mongo(process.env.MONGODB_URL, "radiotxt", logger);

const updaterOptions = {
  batchSize: 50,
  concurrency: 5,
  scrapeTimeout: 20 * 1000,
  stationTimeout: 10 * 1000,
  emitRate: 1_000
};

// db updater !!!!
const updater = new DatabaseUpdater(stations, mongo, updaterOptions);

logUpdates(updater, logger, mongo);

const scraper = new IcecastDBScraper(stations, mongo, updaterOptions);

logScrape(scraper, logger, mongo);

// workos
const workos = new WorkOS(process.env.WORKOS_API_KEY, {
  clientId: process.env.WORKOS_CLIENT_ID,
});

// redis session
const redisClient = getRedisClient(logger);

/**
 * application shutdown callback
 * 
 * @returns {void}
 */
async function shutdown() {
  const databases = [
    {
      db: redisClient,
      text: false
    }, {
      db: mongo,
      text: 'MongoDB closed'
    }, {
      db: stations,
      text: 'Stations closed'
    }, {
      db: userData,
      text: 'UserData closed'
    }, {
      db: alerts,
      text: 'Alerts closed'
    }, {
      db: posts,
      text: 'Posts closed'
    }
  ];
  try {
    for (const { db, text } of databases) {
      await db.close();
      if (text) logger.warning(text);
    }
    logger.critical('Exiting...');
    process.exit(0);
  } catch (err) {
    logger.error(`Error during shutdown: ${err}`);
    process.exit(1);
  }
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

const uptime = _ => msToHhMmSs(Date.now() - started);

const blacklist = new Set(
  (process.env.BLACKLIST || '')
    .split(',')
    .map(ip => ip.trim())
    .filter(Boolean)
);

const ipBlacklisted = ({ ip, user }) =>
  isAdmin({ user }) || blacklist.has(ip);

module.exports = {
  stations,
  userData,
  alerts,
  posts,
  mongo,
  logger,
  redisClient,
  logLevel,
  workos,
  updater,
  scraper,
  ipBlacklisted,
  uptime
};