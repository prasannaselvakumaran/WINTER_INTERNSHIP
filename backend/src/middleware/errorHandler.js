import { AppError } from '../utils/AppError.js';

export function notFoundHandler(req, res) {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: 'Endpoint not found.'
    }
  });
}

export function createErrorHandler(config = { nodeEnv: process.env.NODE_ENV }) {
  return function errorHandler(err, req, res, _next) {
    if (err instanceof AppError) {
      const payload = {
        error: {
          code: err.code,
          message: err.message
        }
      };
      if (err.fields) {
        payload.error.fields = err.fields;
      }
      return res.status(err.statusCode).json(payload);
    }

    if (err?.type === 'entity.parse.failed') {
      return res.status(400).json({
        error: {
          code: 'INVALID_JSON',
          message: 'Malformed JSON request body.'
        }
      });
    }

    if (config.nodeEnv !== 'test') {
      console.error('[Error]', err);
    }

    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'A server error occurred while processing your request. Please try again.'
      }
    });
  };
}
