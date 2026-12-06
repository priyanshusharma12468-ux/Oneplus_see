import { ApiError } from '../utils/apiError.js';

export function validate(schema, target = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[target]);
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }));
      return next(new ApiError(400, 'VALIDATION_ERROR', 'Invalid request input.', details));
    }
    if (target === 'query') {
      try {
        req.query = result.data;
      } catch {
        Object.defineProperty(req, 'query', {
          value: result.data,
          writable: true,
          configurable: true,
        });
      }
    } else {
      req[target] = result.data;
    }
    return next();
  };
}
