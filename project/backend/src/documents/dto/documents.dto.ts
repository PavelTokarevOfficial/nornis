import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';
import { DATE_ONLY_PATTERN } from '../document-hierarchy.js';
import { DOCUMENT_TYPES, type DocumentType } from '../document.types.js';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

const trimOptionalText = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

const toNumber = ({ value }: { value: unknown }): unknown => {
  if (typeof value === 'string' && value.trim() !== '') {
    return Number(value);
  }
  return value;
};

export class CreateDocumentDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title!: string;

  @IsOptional()
  @IsEnum(DOCUMENT_TYPES)
  type?: DocumentType;

  @IsOptional()
  @Transform(trimOptionalText)
  @IsString()
  @MaxLength(32)
  icon?: string | null;

  @IsOptional()
  @IsString()
  @Matches(DATE_ONLY_PATTERN, { message: 'startDate must use YYYY-MM-DD format' })
  startDate?: string;

  @IsOptional()
  @IsString()
  @Matches(DATE_ONLY_PATTERN, { message: 'endDate must use YYYY-MM-DD format' })
  endDate?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  parentId?: number;
}

export class UpdateDocumentDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000000)
  content?: string;

  @IsOptional()
  @IsEnum(DOCUMENT_TYPES)
  type?: DocumentType;

  @IsOptional()
  @Transform(trimOptionalText)
  @IsString()
  @MaxLength(32)
  icon?: string | null;

  @IsOptional()
  @IsString()
  @Matches(DATE_ONLY_PATTERN, { message: 'startDate must use YYYY-MM-DD format' })
  startDate?: string;

  @IsOptional()
  @IsString()
  @Matches(DATE_ONLY_PATTERN, { message: 'endDate must use YYYY-MM-DD format' })
  endDate?: string;
}

export class MoveDocumentDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  parentId!: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  position!: number;
}

export class UploadDocumentImageDto {
  @Transform(toNumber)
  @IsInt()
  @Min(1)
  documentId!: number;
}
