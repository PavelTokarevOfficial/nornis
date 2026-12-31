import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { MAX_SLUG_LENGTH, SLUG_PATTERN } from '../slug.js';
import type {
  ProjectPermission,
  ProjectVisibility,
} from '../project.types.js';

const VISIBILITIES: ProjectVisibility[] = ['PUBLIC', 'PRIVATE'];
const PERMISSIONS: ProjectPermission[] = ['READ', 'EDIT'];

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

const trimLower = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

export class CreateProjectDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  title!: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsEnum(VISIBILITIES)
  visibility?: ProjectVisibility;
}

export class UpdateProjectDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  title?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsEnum(VISIBILITIES)
  visibility?: ProjectVisibility;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(MAX_SLUG_LENGTH)
  @Matches(SLUG_PATTERN, {
    message:
      'slug must contain only lowercase latin letters, digits and single hyphens between segments',
  })
  slug?: string;
}

export class AddProjectMemberDto {
  @Transform(trimLower)
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  nickname!: string;

  @IsOptional()
  @IsEnum(PERMISSIONS)
  permission?: ProjectPermission;
}

export class UpdateProjectMemberDto {
  @IsEnum(PERMISSIONS)
  permission!: ProjectPermission;
}
