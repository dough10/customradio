/**
 * @typedef {Object} IntervalConfig
 * @property {Function} fn - Function to execute at each interval.
 * @property {number} timer - Interval delay in milliseconds.
 */

/**
 * Starts multiple intervals and returns a function to clear them all.
 *
 * @param {IntervalConfig[]} list - Array of interval configurations.
 * @returns {Function} Cleanup function that clears all created intervals.
 */
module.exports = list => {
  if (!Array.isArray(list)) throw new TypeError('"list" must be an array');

  const intervals = list.map(({ fn, timer }) => setInterval(fn, timer));

  return () => intervals.forEach(clearInterval);
};