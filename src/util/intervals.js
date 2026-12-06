
/**
 * @typedef {Object} IntervalConfig
 * @property {Function} fn - Function to execute at each interval.
 * @property {number} timer - Interval delay in milliseconds.
 */

/**
 * Starts multiple intervals and returns methods to manage them.
 *
 * @param {IntervalConfig[]} list - Array of interval configurations.
 * @returns {{
 *   clear: (index: number) => void,
 *   clearAll: () => void
 * }}
 */
module.exports = list => {
  if (!Array.isArray(list)) throw new TypeError('"list" must be an array');

  const intervals = list.map(({ fn, timer }) => setInterval(fn, timer));

  return {
    clear: index => {
      const id = intervals[index];
      if (id == null) return;
      clearInterval(id);
      intervals[index] = null;
    },
    clearAll: () => intervals.forEach((id, i) => {
      if (id == null) return;
      clearInterval(id);
      intervals[i] = null;
    })
  };
};
