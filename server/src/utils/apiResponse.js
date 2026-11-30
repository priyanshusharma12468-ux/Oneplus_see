export function sendSuccess(res, data = {}, statusCode = 200) {
  return res.status(statusCode).json({
    success: true,
    ...data,
  });
}

export function sendError(res, { statusCode = 500, code = 'INTERNAL_ERROR', message = 'Unexpected error', details = null, requestId = null }) {
  const payload = {
    success: false,
    error: {
      code,
      message,
      ...(details ? { details } : {}),
      ...(requestId ? { requestId } : {}),
    },
  };
  return res.status(statusCode).json(payload);
}
