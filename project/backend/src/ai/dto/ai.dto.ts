import { Transform } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  NotEquals,
} from 'class-validator';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class CreateAiChatDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  title?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  modelId?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  imageModelId?: number;
}

export class UpdateAiChatDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  modelId?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  imageModelId?: number;
}

export class SendAiMessageDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(20000)
  content!: string;

  @IsOptional()
  @IsInt()
  @NotEquals(0)
  currentDocumentId?: number | null;
}
