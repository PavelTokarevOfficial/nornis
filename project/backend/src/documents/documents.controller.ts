import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { UserPolicy } from '../auth/user.policy.js';
import type { PublicUser } from '../users/user.types.js';
import type { DocumentDetail, DocumentSummary } from './document.types.js';
import {
  CreateDocumentDto,
  MoveDocumentDto,
  UpdateDocumentDto,
} from './dto/documents.dto.js';
import { DocumentsService } from './documents.service.js';

@Controller('projects/:slug/documents')
@Can(UserPolicy, 'access')
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  @Get()
  list(
    @Param('slug') slug: string,
    @CurrentUser() user: PublicUser,
  ): Promise<DocumentSummary[]> {
    return this.documents.listDocuments(slug, user);
  }

  @Post()
  create(
    @Param('slug') slug: string,
    @Body() dto: CreateDocumentDto,
    @CurrentUser() user: PublicUser,
  ): Promise<DocumentDetail> {
    return this.documents.createDocument(slug, dto, user);
  }

  @Get(':documentId')
  detail(
    @Param('slug') slug: string,
    @Param('documentId', ParseIntPipe) documentId: number,
    @CurrentUser() user: PublicUser,
  ): Promise<DocumentDetail> {
    return this.documents.getDocument(slug, documentId, user);
  }

  @Patch(':documentId/move')
  move(
    @Param('slug') slug: string,
    @Param('documentId', ParseIntPipe) documentId: number,
    @Body() dto: MoveDocumentDto,
    @CurrentUser() user: PublicUser,
  ): Promise<DocumentSummary[]> {
    return this.documents.moveDocument(slug, documentId, dto, user);
  }

  @Patch(':documentId')
  update(
    @Param('slug') slug: string,
    @Param('documentId', ParseIntPipe) documentId: number,
    @Body() dto: UpdateDocumentDto,
    @CurrentUser() user: PublicUser,
  ): Promise<DocumentDetail> {
    return this.documents.updateDocument(slug, documentId, dto, user);
  }

  @Delete(':documentId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Param('slug') slug: string,
    @Param('documentId', ParseIntPipe) documentId: number,
    @CurrentUser() user: PublicUser,
  ): Promise<void> {
    await this.documents.deleteDocument(slug, documentId, user);
  }
}
