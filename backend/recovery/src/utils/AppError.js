export class AppError extends Error {
  constructor(statusCode, message, code = 'INTERNAL_ERROR', fields = null) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.fields = fields;
  }
}
