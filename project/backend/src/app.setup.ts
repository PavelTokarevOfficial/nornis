import {
  BadRequestException,
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import type { ValidationError } from 'class-validator';
import { ApiExceptionFilter } from './common/api-error.filter.js';

interface ValidationFieldError {
  field: string;
  messages: string[];
}

function flattenValidationErrors(
  errors: ValidationError[],
  parent = '',
): ValidationFieldError[] {
  return errors.flatMap((error) => {
    const field = parent ? `${parent}.${error.property}` : error.property;
    const messages = error.constraints
      ? Object.values(error.constraints)
      : [];
    const own = messages.length > 0 ? [{ field, messages }] : [];
    const children = error.children?.length
      ? flattenValidationErrors(error.children, field)
      : [];

    return [...own, ...children];
  });
}

export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: (errors) => {
        const fields = flattenValidationErrors(errors);
        return new BadRequestException({
          message: 'Validation failed',
          errorCode: 'validation_failed',
          details: { fields },
        });
      },
    }),
  );
  app.useGlobalFilters(new ApiExceptionFilter());
}
