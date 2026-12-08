
/**
 * @typedef {Object} IntervalConfig
 * @property {() => (void | Promise<void>)} fn - Function to execute at each interval.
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

  list.forEach((item, idx) => {
    if (!item || typeof item !== 'object') {
      throw new TypeError(`Item at index ${idx} must be an object`);
    }
    const { fn, timer } = item;
    if (typeof fn !== 'function') {
      throw new TypeError(`Item at index ${idx} has invalid "fn": expected function`);
    }
    if (typeof timer !== 'number' || !Number.isFinite(timer) || timer < 0 || timer > (2 ** 31 - 1)) {
      throw new TypeError(
        `Item at index ${idx} has invalid "timer": expected number between 0 and ${2 ** 31 - 1}`
      );
    }
  });

  const intervals = list.map(({ fn, timer }) => setInterval(fn, timer));

  const clear = index => {
    if (!Number.isInteger(index) || index < 0 || index >= intervals.length) {
      throw new RangeError('index out of range');
    }
    const id = intervals[index];
    if (id == null) return;
    clearInterval(id);
    intervals[index] = null;
  };

  const clearAll = () => intervals.forEach((id, i) => {
    if (id == null) return;
    clearInterval(id);
    intervals[i] = null;
  });

  return {
    clear,
    clearAll
  };
};
