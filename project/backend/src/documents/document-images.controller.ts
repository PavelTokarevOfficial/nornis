import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { UserPolicy } from '../auth/user.policy.js';
import type { PublicUser } from '../users/user.types.js';
import type { DocumentImageInfo } from './document.types.js';
import { UploadDocumentImageDto } from './dto/documents.dto.js';
import {
  DocumentsService,
  MAX_DOCUMENT_IMAGE_BYTES,
  type UploadedDocumentImage,
} from './documents.service.js';

@Controller()
@Can(UserPolicy, 'access')
export class DocumentImagesController {
  constructor(private readonly documents: DocumentsService) {}

  @Post('projects/:slug/document-images')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_DOCUMENT_IMAGE_BYTES, files: 1 },
    }),
  )
  upload(
    @Param('slug') slug: string,
    @Body() dto: UploadDocumentImageDto,
    @UploadedFile() file: UploadedDocumentImage | undefined,
    @CurrentUser() user: PublicUser,
  ): Promise<DocumentImageInfo> {
    return this.documents.uploadImage(slug, dto.documentId, file, user);
  }

  @Get('document-images/:imageId')
  async image(
    @Param('imageId', ParseIntPipe) imageId: number,
    @CurrentUser() user: PublicUser,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const image = await this.documents.getImage(imageId, user);
    res.set({
      'Content-Type': image.mimetype,
      'Content-Length': String(image.buffer.length),
      'Cache-Control': 'private, max-age=60',
    });
    return new StreamableFile(image.buffer);
  }
}
