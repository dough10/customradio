import _OPTIONS from '../../../utils/post_options.js';
import updateCsrf from '../../../utils/updateCsrf.js';
import retry from '../../../utils/retry.js';
import setIntervals from '../../../../../../src/util/intervals.js';

export const REPORTING_INTERVAL = 1;

const CONFIG = Object.freeze({
  REPORT_ENDPOINT: id => new URL(`/report/play/${encodeURIComponent(id)}`, window.location.origin).toString(),
  IDLE_TIMEOUT: 2000,
  REPORT_INTERVAL_MS: minsToMs(REPORTING_INTERVAL)
});

const STATES = Object.freeze({ 
  IDLE: 'idle',
  REPORTING: 'reporting',
  STOPPED: 'stopped',
  PAUSED: 'paused'
});

/**
 * Converts minutes to milliseconds
 * 
 * @param {number} mins - Number of minutes to convert
 * 
 * @returns {number} Milliseconds
 * 
 * @throws {Error} If minutes is negative
 */
export function minsToMs(mins) {
  if (mins < 0) {
    throw new Error('Minutes cannot be negative');
  }
  return mins * 60 * 1000;
}

/**
 * Reports play events after a specified duration
 */
export default class PlayReporter {
  /**
   * @type {{ clear: (ndx: number) => void, clearAll: () => void } | null}
   */
  #intervalManager = null;
  
  /** 
   * @type {string} Station ID being reported 
   */
  #stationId = '0';
  
  /** 
   * @type {Number} time until station is reported as played in ms 
   */
  #interval = CONFIG.REPORT_INTERVAL_MS;

  /** 
   * @typedef {'idle'|'reporting'|'stopped'|'paused'} ReporterState
   */
  #state = STATES.IDLE;

  /**
   * Creates a new PlayReporter instance
   * 
   * @param {string} id - Station ID to report
   */
  constructor(id) {
    this.#stationId = id;
    this.#setIntervals();
  }

  /**
   * set interval that will send play report to api
   * 
   * @private
   */
  #setIntervals() {
    if (this.#intervalManager) return;
    this.#intervalManager = setIntervals([
      {
        fn: () => this.#reportPlay(), 
        timer: this.#interval
      }
    ]);
  }

  /**
   * clear all intervals and null #intervalIDs
   * 
   * @private
   */
  #clearIntervals() {
    if (!this.#intervalManager) return;
    this.#intervalManager.clearAll();
    this.#intervalManager = null;
  }

  /**
   * Initiates the play report process (no longer uses requestIdleCallback)
   * 
   * @private
   */
  async #reportPlay() {
    if (this.#state === STATES.STOPPED || this.#state === STATES.REPORTING) return;
    this.#state = STATES.REPORTING;
    await this.#sendReport();
  }

  /**
   * Handles the actual fetch and retry logic
   * 
   * @private
   */
  async #sendReport() {
    if (this.#state === STATES.STOPPED) return;
    try {
      const url = CONFIG.REPORT_ENDPOINT(this.#stationId);
      const res = await retry(() => fetch(url, _OPTIONS()));
      if (res.status !== 204) {
        const { message } = await res.json();
        if (message === 'ip in blacklist') this.playStopped();
      }
      if (![403, 419, 440].includes(res?.status)) return;
      await updateCsrf();
    } catch (error) {
      console.warn('Play report failed:', error);
    } finally {
      if (this.#state === STATES.STOPPED) return;
      this.#state = STATES.IDLE;
    }
  }

  /**
   * pauses reporting without stopping
   */
  pause() {
    this.#clearIntervals();
    if (this.#state === STATES.STOPPED) return;
    this.#state = STATES.PAUSED;
  }

  /**
   * resumes reporting after pause
   * 
   * @returns {void}
   */
  resume() {
    if (this.#state === STATES.STOPPED) return;
    if (this.#intervalManager) return;
    this.#state = STATES.IDLE;
    this.#setIntervals();
  }

  /**
   * Stops the play reporter and cleans up
   * 
   * @public
   */
  playStopped() {
    this.#clearIntervals();
    this.#state = STATES.STOPPED;
  }

  /**
   * Cleans up resources when instance is destroyed
   * 
   * @public
   */
  destroy() {
    this.playStopped();
    this.#stationId = null;
    this.#interval = null;
  }
}