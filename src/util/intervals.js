/**
 * validate object have needed propertys
 * 
 * @param {Object} item 
 * @param {number} ndx 
 * 
 * @throws {TypeError} item is not an object or object foesn't have needed property
 */
function validate(item, ndx) {
  if (!item || typeof item !== 'object') {
    throw new TypeError(`Item at index ${ndx} must be an object`);
  }
  const { fn, timer } = item;
  if (typeof fn !== 'function') {
    throw new TypeError(`Item at index ${ndx} has invalid "fn": expected function`);
  }
  if (typeof timer !== 'number' || !Number.isFinite(timer) || timer < 0 || timer > (2 ** 31 - 1)) {
    throw new TypeError(
      `Item at index ${ndx} has invalid "timer": expected number between 0 and ${2 ** 31 - 1}`
    );
  }
}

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
 *   clear: (ndx: number) => void,
 *   clearAll: () => void
 * }}
 */
module.exports = list => {
  if (!Array.isArray(list)) throw new TypeError('"list" must be an array');

  list.forEach(validate);

  const intervals = list.map(({ fn, timer }) => setInterval(fn, timer));

  const clear = ndx => {
    if (!Number.isInteger(ndx) || ndx < 0 || ndx >= intervals.length) {
      throw new RangeError('index out of range');
    }
    const id = intervals[ndx];
    if (id == null) return;
    clearInterval(id);
    intervals[ndx] = null;
  };

  const clearAll = () => {
    intervals.filter(id => id != null).forEach(clearInterval);
    intervals.fill(null);
  };

  return {
    clear,
    clearAll
  };
};
