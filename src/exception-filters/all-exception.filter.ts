import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { TokenExpiredError, JsonWebTokenError } from 'jsonwebtoken';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse();
    const request = ctx.getRequest();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'Internal server error';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const res = exception.getResponse();
      message = typeof res === 'string' ? res : (res as any).message;
    } else if (exception instanceof TokenExpiredError) {
      // JWT token has expired
      status = HttpStatus.UNAUTHORIZED;
      message = 'Token has expired. Please login again.';
    } else if (exception instanceof JsonWebTokenError) {
      // JWT token is invalid (malformed, wrong signature, etc.)
      status = HttpStatus.UNAUTHORIZED;
      message = 'Invalid token. Please login again.';
    } else if (exception instanceof Error) {
      // Check by error name as fallback (for cases where instanceof doesn't work)
      if (exception.name === 'TokenExpiredError') {
        status = HttpStatus.UNAUTHORIZED;
        message = 'Token has expired. Please login again.';
      } else if (exception.name === 'JsonWebTokenError') {
        status = HttpStatus.UNAUTHORIZED;
        message = 'Invalid token. Please login again.';
      } else if (exception.name === 'NotBeforeError') {
        status = HttpStatus.UNAUTHORIZED;
        message = 'Token not yet valid. Please try again later.';
      } else {
        message = exception.message;
      }
    }

    response.status(status).json({
      statusCode: status,
      path: request.url,
      timestamp: new Date().toISOString(),
      message,
    });
  }
}
