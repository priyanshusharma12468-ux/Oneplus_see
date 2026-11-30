function formatEntry(level, message, meta = {}) {
  return JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    message,
    ...meta,
  });
}

export const logger = {
  info(message, meta) {
    console.log(formatEntry('info', message, meta));
  },
  warn(message, meta) {
    console.warn(formatEntry('warn', message, meta));
  },
  error(message, meta) {
    console.error(formatEntry('error', message, meta));
  },
};
