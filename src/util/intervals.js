/**
 * @typedef {Object} IntervalConfig
 * @property {Function} fn - Function to execute at each interval.
 * @property {number} timer - Interval delay in milliseconds.
 */

/**
 * Starts multiple intervals and returns methods to clear them.
 *
 * @param {IntervalConfig[]} list - Array of interval configurations.
 * @returns {{ clear: (index: number) => void, clearAll: () => void }}
 */
module.exports = list => {
  if (!Array.isArray(list)) throw new TypeError('"list" must be an array');

  const intervals = list.map(({ fn, timer }) => setInterval(fn, timer));

  return {
    clear: index => clearInterval(intervals[index]),
    clearAll: () => intervals.forEach(clearInterval)
  };
};