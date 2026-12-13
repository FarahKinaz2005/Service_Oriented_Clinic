import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

// PIPE (custom): accepts only a real calendar date "YYYY-MM-DD".
// new ParseDatePipe({ optional: true }) lets the query parameter be left out.
@Injectable()
export class ParseDatePipe implements PipeTransform<string | undefined, string> {
  constructor(private readonly options: { optional?: boolean } = {}) {}

  transform(value: string | undefined): string {
    if (value === undefined && this.options.optional) return undefined as unknown as string;
    if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      throw new BadRequestException('date must be in the format YYYY-MM-DD');
    }
    const d = new Date(`${value}T00:00:00Z`);
    if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value) {
      throw new BadRequestException(`${value} is not a valid date`);
    }
    return value;
  }
}
