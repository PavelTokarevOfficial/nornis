import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength } from 'class-validator';

const trimLower = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

export class SearchUsersQueryDto {
  @IsOptional()
  @Transform(trimLower)
  @IsString()
  @MaxLength(64)
  q?: string;
}
