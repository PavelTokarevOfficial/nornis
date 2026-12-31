import { Injectable } from '@nestjs/common';
import { and } from '@prisma/orm-postgres/orm-client';
import { PrismaService } from '../prisma/prisma.service.js';
import type { DocumentSystemKey, DocumentType } from './document.types.js';

@Injectable()
export class DocumentsRepository {
  constructor(private readonly prisma: PrismaService) {}

  private get documents() {
    return this.prisma.client.orm.public.Document;
  }

  private get images() {
    return this.prisma.client.orm.public.DocumentImage;
  }

  async listByProject(projectId: number) {
    const rows = await this.documents
      .where({ projectId })
      .select(
        'id',
        'projectId',
        'parentId',
        'position',
        'type',
        'systemKey',
        'icon',
        'title',
        'startDate',
        'endDate',
        'createdAt',
        'updatedAt',
      )
      .orderBy((document) => document.position.asc())
      .all();

    return [...rows].sort(
      (left, right) => left.position - right.position || left.id - right.id,
    );
  }

  async findById(projectId: number, id: number) {
    return this.documents.where({ projectId, id }).first();
  }

  async findMaxPosition(
    projectId: number,
    parentId: number | null,
  ): Promise<number> {
    const row = await this.documents
      .where((document) =>
        and(
          document.projectId.eq(projectId),
          parentId === null
            ? document.parentId.isNull()
            : document.parentId.eq(parentId),
        ),
      )
      .select('position')
      .orderBy((document) => document.position.desc())
      .first();

    return row?.position ?? -1;
  }

  async create(data: {
    projectId: number;
    parentId: number | null;
    position: number;
    type: DocumentType;
    systemKey?: DocumentSystemKey | null;
    icon: string | null;
    title: string;
    content: string;
    startDate: string | null;
    endDate: string | null;
  }) {
    return this.documents.create(data);
  }

  async update(
    id: number,
    data: {
      title?: string;
      content?: string;
      type?: DocumentType;
      icon?: string | null;
      startDate?: string | null;
      endDate?: string | null;
    },
  ) {
    return this.documents.where({ id }).updateFirst(data);
  }

  async delete(id: number) {
    return this.documents.where({ id }).deleteFirst();
  }

  async listTreeIdentifiers(projectId: number) {
    return this.documents
      .where({ projectId })
      .select('id', 'parentId')
      .all();
  }

  async listStorageKeysByDocumentIds(
    documentIds: number[],
  ): Promise<string[]> {
    if (documentIds.length === 0) {
      return [];
    }
    const rows = await this.images
      .where((image) => image.documentId.in(documentIds))
      .select('storageKey')
      .all();
    return rows.map((row) => row.storageKey);
  }

  async createImage(data: {
    projectId: number;
    documentId: number;
    storageKey: string;
    mimeType: string;
    size: number;
  }) {
    return this.images.create(data);
  }

  async findImageById(id: number) {
    return this.images.where({ id }).first();
  }
}
