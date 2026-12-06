const EventEmitter = require('events');
const pLimit = require('p-limit');

const Stations = require('../model/Stations.js');
const Mongo = require('../model/Mongo.js');

const msToHhMmSs = require('./msToHhMmSs.js');
const mb = require('./mb.js');
const setIntervals = require('./intervals.js');

const DEFAULT_BATCH_SIZE = 50;
const DEFAULT_CONCURRENCY = 5;
const DEFAULT_SCRAPE_TIMEOUT = 20_000;
const DEFAULT_STATION_TIMEOUT = 10_000;
const DEFAULT_EMIT_RATE = 1_000;

/**
 * Base class for processing radio stations in batches.
 *
 * Handles:
 * - batching
 * - concurrency limiting
 * - progress reporting
 * - timing
 * - lifecycle events
 *
 * Subclasses are responsible for implementing the data source and
 * station-specific processing by overriding the lifecycle methods.
 *
 * @extends EventEmitter
 */
class BaseStationProcessor extends EventEmitter {

  #running = false;
  #batchSize;
  #concurrency;
  #emitRate;

  /**
   * Creates a new station processor.
   *
   * @param {Stations} stations Station database instance.
   * @param {Mongo} mongo MongoDB helper instance.
   * @param {Object} [options={}] Processor options.
   * @param {number} [options.batchSize=100]
   * Number of stations processed per batch.
   * @param {number} [options.concurrency=5]
   * Maximum number of stations processed concurrently.
   * @param {number} [options.scrapeTimeout=20000]
   * Timeout in milliseconds used by scrapers when downloading station lists.
   * @param {number} [options.stationTimeout=10000]
   * Maximum expected processing time in milliseconds for a station.
   */
  constructor(stations, mongo, options) {
    super();
    options = options || {};

    if (!(stations instanceof Stations)) {
      throw new TypeError(
        'stations must be a instance of Stations class'
      );
    }

    if (!(mongo instanceof Mongo)) {
      throw new TypeError(
        'mongo must be an instance of Mongo class'
      );
    }

    this.stations = stations;
    this.mongo = mongo;

    this.#batchSize = options.batchSize || DEFAULT_BATCH_SIZE;
    this.#concurrency = options.concurrency || DEFAULT_CONCURRENCY;
    this.#emitRate = options.emitRate || DEFAULT_EMIT_RATE;

    this.scrapeTimeout = options.scrapeTimeout || DEFAULT_SCRAPE_TIMEOUT;
    this.stationTimeout = options.stationTimeout || DEFAULT_STATION_TIMEOUT;

    this.stopping = false;

    this.startStats = null;
    this.startTime = null;

    this.limit = pLimit(this.#concurrency);
    this.totalStations = 0;
    this.counter = 0;
    this.changed = 0;
  }

  /**
   * Number of stations remaining to process.
   *
   * @returns {number}
   */
  get remainingStations() {
    return this.totalStations - this.counter;
  }

  /**
   * Precentage of stations completed
   * 
   * @returns {number}
   */
  get completedPercentage() {
    return this.totalStations === 0 ? 100 : Number(((this.counter / this.totalStations) * 100).toFixed(2));
  }

  /**
   * timestamp in object form
   * 
   * @returns {{
   *  time: number
   * }}
   */
  get timestamp() {
    return {
      time: Date.now()
    }
  }

  /**
   * Returns the current Node.js process memory usage.
   *
   * Memory values are converted to megabytes for easier logging.
   *
   * @private
   * @returns {{
   *   heap: number,
   *   RSS: number
   * }}
   */
  get memoryUsage() {
    const {
      rss,
      heapTotal,
      heapUsed,
      external,
      arrayBuffers
    } = process.memoryUsage();

    return {
      rss: mb(rss),
      heapTotal: mb(heapTotal),
      heapUsed: mb(heapUsed),
      external: mb(external),
      arrayBuffers: mb(arrayBuffers)
    };
  }

  get running() {
    return this.#running;
  }

  /**
   * Requests the processor to stop after the current batch completes.
   *
   * @returns {boolean}
   */
  stop() {
    if (!this.#running) {
      return false;
    }
    this.stopping = true;
    return true;
  }

  /**
   * Resets the processor state before a new run.
   *
   * Clears any cached statistics and resets all runtime counters.
   *
   * @private
   * @returns {void}
   */
  #reset() {
    this.stopping = false;
    this.startStats = null;
    this.startTime = null;
    this.totalStations = 0;
    this.counter = 0;
    this.changed = 0;
  }

  /**
   * Emits a progress event containing runtime statistics.
   *
   * @param {Object} [extra={}]
   * Additional properties to include in the emitted progress event.
   */
  emitProgress(extra = {}) {
    const elapsed = this.startTime ? Date.now() - this.startTime : 0;
    let approxCompletion = null;
    let approxCompletionTime = null;
    let stationsPerSecond = 0;

    if (elapsed > 0 && this.counter > 0) {
      const stationsPerMs = this.counter / elapsed;
      stationsPerSecond = Number((stationsPerMs * 1000).toFixed(2));
      if (this.counter >= 10) {
        const ms = this.remainingStations / stationsPerMs;
        const maxMs = Math.ceil(this.remainingStations / this.#concurrency) * this.stationTimeout;
        const estimatedMs = Math.min(ms, maxMs);

        approxCompletion = msToHhMmSs(estimatedMs);
        approxCompletionTime = new Date(Date.now() + estimatedMs).toLocaleTimeString([], {
          hour: 'numeric',
          minute: '2-digit'
        });
      }
    }

    this.emit('progress', {
      processed: this.counter,
      stationsPerSecond,
      total: this.totalStations,
      remaining: this.remainingStations,
      runTime: msToHhMmSs(elapsed),
      changed: this.changed,
      approxCompletion,
      approxCompletionTime,
      percent: this.completedPercentage,
      ...extra
    });
  }

  /**
   * Executes the processor.
   *
   * Workflow:
   * 1. initialize()
   * 2. determine total work
   * 3. process batches
   * 4. complete()
   * 5. cleanup() (always)
   *
   * @returns {Promise<boolean>}
   * Resolves to true if processing completed successfully;
   * otherwise false.
   */
  async run() {
    if (this.#running) {
      return false;
    }

    this.#running = true;
    this.#reset();

    let intervals;

    try {
      await this.initialize();

      if (this.stopping) {
        return false;
      }

      const start = this.startStats || await this.stations.dbStats();

      this.startTime = start.time;
      this.totalStations = this.total;
      const parts = Math.ceil(this.totalStations / this.#batchSize);

      this.emit('start', {
        total: this.totalStations,
        totalBatches: parts,
        time: this.startTime,
        ...this.memoryUsage
      });

      intervals = setIntervals([
        {
          fn: () => this.emitProgress({
            ...this.timestamp, 
            ...this.memoryUsage
          }),
          timer: this.#emitRate
        }
      ]);

      for (let batch = 0; batch < parts; batch++) {
        if (this.stopping) {
          this.emit('stopped', {
            processed: this.counter,
            total: this.totalStations,
            changed: this.changed,
            ...this.memoryUsage,
            ...this.timestamp
          });
          
          return false;
        }
        
        
        {        
          const offset = batch * this.#batchSize;
          const pulledStations = await this.getBatch(this.#batchSize, offset);

          this.emit('batchStart', {
            batch: batch + 1,
            totalBatches: parts,
            batchCount: pulledStations.length,
            processed: this.counter,
            changed: this.changed,
            ...this.memoryUsage,
            ...this.timestamp
          });

          await Promise.all(
            pulledStations.map(station =>
              this.limit(() => this.processStation(station))
            )
          );
            
          this.emit('batchComplete', {
            batch: batch + 1,
            totalBatches: parts,
            batchCount: pulledStations.length,
            processed: this.counter,
            changed: this.changed,
            ...this.memoryUsage,
            ...this.timestamp
          });
        }

        if (global.gc) {
          global.gc();
        }
      }

      const end = await this.stations.dbStats();

      await this.complete(start, end);

      this.emit('done', {
        changed: this.changed,
        processed: this.counter,
        duration: msToHhMmSs(end.time - start.time),
        start,
        end,
        ...this.memoryUsage
      });

      return true;
    } catch (err) {
      this.emit('error', err);
      return false;
    } finally {
      this.#running = false;
      try {
        await this.cleanup();
        if (intervals) intervals.clearAll();
      } catch (err) {
        this.emit('error', err);
      }
    }
  }

  /**
   * Called before processing begins.
   *
   * Override to perform initialization such as downloading
   * source data or caching database statistics.
   * 
   * @abstract
   *
   * @returns {Promise<void>}
   */
  async initialize() { }

  /**
   * Total number of stations that will be processed.
   *
   * Must be overridden by subclasses.
   * 
   * @abstract
   *
   * @returns {number}
   */
  get total() {
    return 0;
  }

  /**
   * Retrieves a batch of stations.
   * 
   * Must be overridden by subclasses.
   * 
   * @abstract
   *
   * @param {number} limit
   * @param {number} offset
   * 
   * @returns {Promise<Object[]>}
   */
  async getBatch(limit, offset) {
    throw new Error('getBatch() not implemented');
  }

  /**
   * Processes a single station.
   *
   * Called once for every station returned by getBatch().
   * 
   * Must be overridden by subclasses.
   * 
   * @abstract
   *
   * @param {Object} station
   * 
   * @returns {Promise<void>}
   */
  async processStation(station) {
    throw new Error('processStation() not implemented');
  }

  /**
   * Called after all stations have been processed.
   * 
   * Must be overridden by subclasses.
   * 
   * @abstract
   *
   * @param {Object} start Starting database statistics.
   * @param {Object} end Ending database statistics.
   * 
   * @returns {Promise<void>}
   */
  async complete(start, end) { }

  /**
   * Called after processing completes, even if an error occurs.
   *
   * Override to release temporary resources.
   * 
   * @abstract
   *
   * @returns {Promise<void>}
   */
  async cleanup() { }

}


module.exports = BaseStationProcessor;