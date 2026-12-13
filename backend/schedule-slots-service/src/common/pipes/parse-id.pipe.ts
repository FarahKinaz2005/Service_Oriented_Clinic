import { ArgumentMetadata, BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

// PIPE (custom): turns the ":id" route param into a positive integer, or rejects the request with 400.
@Injectable()
export class ParseIdPipe implements PipeTransform<string, number> {
  transform(value: string, metadata: ArgumentMetadata): number {
    const id = Number(value);
    if (!Number.isInteger(id) || id < 1) {
      throw new BadRequestException(`${metadata.data ?? 'id'} must be a positive integer`);
    }
    return id;
  }
}
