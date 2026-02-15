import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpStatus,
} from '@nestjs/common';
import { Response } from 'express';
import { PrismaClientKnownRequestError } from '@prisma/client/runtime/library';

@Catch(PrismaClientKnownRequestError)
export class PrismaClientExceptionFilter implements ExceptionFilter {
  catch(exception: PrismaClientKnownRequestError, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'Internal server error';

    switch (exception.code) {
      case 'P2002': // Unique constraint failed
        statusCode = HttpStatus.CONFLICT;
        message = `A record with this ${exception.meta?.target} already exists`;
        break;

      case 'P2025': // Record not found
        statusCode = HttpStatus.NOT_FOUND;
        message = `Record not found`;
        break;

      default:
        message = exception.message;
        break;
    }

    response.status(statusCode).json({
      statusCode,
      message,
    });
  }
}
