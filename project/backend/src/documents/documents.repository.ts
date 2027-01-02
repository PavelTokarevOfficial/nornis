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

  async move(
    projectId: number,
    documentId: number,
    parentId: number,
    position: number,
  ): Promise<void> {
    await this.prisma.client.transaction(async (tx) => {
      const documents = tx.orm.public.Document;
      const rows = await documents
        .where({ projectId })
        .select('id', 'parentId', 'position')
        .all();
      const moved = rows.find((row) => row.id === documentId);
      if (!moved) {
        return;
      }
      const oldParentId = moved.parentId;
      const sortSiblings = (
        parent: number | null,
      ): Array<{ id: number; parentId: number | null; position: number }> =>
        rows
          .filter((row) => row.parentId === parent && row.id !== documentId)
          .sort(
            (left, right) =>
              left.position - right.position || left.id - right.id,
          );
      const oldSiblings = sortSiblings(oldParentId);
      const targetSiblings =
        oldParentId === parentId ? oldSiblings : sortSiblings(parentId);
      const targetIndex = Math.max(
        0,
        Math.min(position, targetSiblings.length),
      );
      const reorderedTarget = [...targetSiblings];
      reorderedTarget.splice(targetIndex, 0, {
        id: moved.id,
        parentId,
        position: targetIndex,
      });

      if (oldParentId !== parentId) {
        for (const [index, row] of oldSiblings.entries()) {
          if (row.position !== index) {
            await documents
              .where({ id: row.id })
              .updateFirst({ position: index });
          }
        }
      }

      for (const [index, row] of reorderedTarget.entries()) {
        if (row.id === documentId) {
          await documents
            .where({ id: row.id })
            .updateFirst({ parentId, position: index });
          continue;
        }
        if (row.position !== index) {
          await documents
            .where({ id: row.id })
            .updateFirst({ position: index });
        }
      }
    });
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
