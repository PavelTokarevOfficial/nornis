import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

const trimLower = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

export class SearchUsersQueryDto {
  @IsOptional()
  @Transform(trimLower)
  @IsString()
  @MaxLength(64)
  q?: string;
}

export class UpdateCurrentUserDto {
  @IsOptional()
  @Transform(trimLower)
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  nickname?: string;

  @IsOptional()
  @Transform(trimLower)
  @IsEmail()
  @MaxLength(320)
  email?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(4096)
  currentPassword?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(4096)
  password?: string;
}
