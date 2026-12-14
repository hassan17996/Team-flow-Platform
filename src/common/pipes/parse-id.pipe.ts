import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

// Postgres `integer` max. Larger values would cause a 500 instead of a clean 4xx.
const MAX_INT = 2147483647;

export const parseId = (value: unknown): number | null => {
  // Raw route params are strings, but the global ValidationPipe
  // (transform: true) may have already converted them to numbers.
  const n =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && /^\d+$/.test(value)
        ? Number(value)
        : NaN;

  return Number.isInteger(n) && n >= 1 && n <= MAX_INT ? n : null;
};

// Use it in the Controller to avoid database errors
// By checking the incoming request data

@Injectable()
export class ParseIdPipe implements PipeTransform<string, number> {
  transform(value: string): number {

    const id = parseId(value);
    if (id === null) throw new BadRequestException('Invalid id');
    return id;
  }
}
