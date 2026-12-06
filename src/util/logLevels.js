/**
 * A mapping of log levels to their respective numeric severity values.
 * 
 * @constant
 * @type {Object}
 * @property {number} debug - The lowest log level, used for detailed debugging information.
 * @property {number} info - Informational messages that highlight the progress of the application.
 * @property {number} warning - A warning that indicates a potential problem or a situation that should be monitored.
 * @property {number} error - Indicates a serious issue that needs immediate attention, but doesn't stop the application.
 * @property {number} critical - The highest severity level, indicating a critical failure that likely causes the application to stop.
 */
module.exports = Object.freeze({
  debug: 0,
  info: 1,
  warning: 2,
  error: 3,
  critical: 4,
  security: 5
});