import { Injectable } from '@nestjs/common';
import { and } from '@prisma/orm-postgres/orm-client';
import { PrismaService } from '../prisma/prisma.service.js';
import type { DocumentSystemKey, DocumentType } from './document.types.js';

export type DocumentParentTarget =
  | { parentId: number; sectionKey: null }
  | { parentId: null; sectionKey: DocumentSystemKey };

interface DocumentTreeRow {
  id: number;
  parentId: number | null;
  sectionKey: DocumentSystemKey | null;
  position: number;
}

function sameGroup(
  left: Pick<DocumentTreeRow, 'parentId' | 'sectionKey'>,
  right: Pick<DocumentTreeRow, 'parentId' | 'sectionKey'>,
): boolean {
  return left.parentId === right.parentId && left.sectionKey === right.sectionKey;
}

@Injectable()
export class DocumentsRepository {
  constructor(private readonly prisma: PrismaService) {}

  private get documents() {
    return this.prisma.client.orm.public.Document;
  }

  private get images() {
    return this.prisma.client.orm.public.DocumentImage;
  }

  private get sections() {
    return this.prisma.client.orm.public.ProjectSection;
  }

  async listByProject(projectId: number) {
    const rows = await this.documents
      .where({ projectId })
      .select(
        'id',
        'projectId',
        'parentId',
        'sectionKey',
        'position',
        'type',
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
    target: DocumentParentTarget,
  ): Promise<number> {
    const row = await this.documents
      .where((document) =>
        and(
          document.projectId.eq(projectId),
          target.parentId !== null
            ? document.parentId.eq(target.parentId)
            : and(
                document.parentId.isNull(),
                document.sectionKey.eq(target.sectionKey),
              ),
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
    sectionKey: DocumentSystemKey | null;
    position: number;
    type: DocumentType;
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
      startDate?: string | null;
      endDate?: string | null;
    },
  ) {
    return this.documents.where({ id }).updateFirst(data);
  }

  async move(
    projectId: number,
    documentId: number,
    target: DocumentParentTarget,
    position: number,
  ): Promise<void> {
    await this.prisma.client.transaction(async (tx) => {
      const documents = tx.orm.public.Document;
      const rows = await documents
        .where({ projectId })
        .select('id', 'parentId', 'sectionKey', 'position')
        .all();
      const moved = rows.find((row) => row.id === documentId);
      if (!moved) {
        return;
      }
      const oldGroup = {
        parentId: moved.parentId,
        sectionKey: moved.sectionKey,
      };
      const targetGroup = {
        parentId: target.parentId,
        sectionKey: target.sectionKey,
      };
      const sortSiblings = (group: {
        parentId: number | null;
        sectionKey: DocumentSystemKey | null;
      }): DocumentTreeRow[] =>
        rows
          .filter(
            (row) =>
              row.id !== documentId && sameGroup(row, group),
          )
          .sort(
            (left, right) =>
              left.position - right.position || left.id - right.id,
          );
      const oldSiblings = sortSiblings(oldGroup);
      const sameTargetGroup = sameGroup(oldGroup, targetGroup);
      const targetSiblings = sameTargetGroup
        ? oldSiblings
        : sortSiblings(targetGroup);
      const targetIndex = Math.max(
        0,
        Math.min(position, targetSiblings.length),
      );
      const reorderedTarget = [...targetSiblings];
      reorderedTarget.splice(targetIndex, 0, {
        id: moved.id,
        parentId: target.parentId,
        sectionKey: target.sectionKey,
        position: targetIndex,
      });

      if (!sameTargetGroup) {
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
          await documents.where({ id: row.id }).updateFirst({
            parentId: target.parentId,
            sectionKey: target.sectionKey,
            position: index,
          });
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

  async deleteSubtree(projectId: number, documentIds: number[]): Promise<void> {
    if (documentIds.length === 0) {
      return;
    }
    await this.prisma.client.transaction(async (tx) => {
      const documents = tx.orm.public.Document;
      const orderedIds = [...new Set(documentIds)].reverse();
      for (const id of orderedIds) {
        await documents.where({ projectId, id }).deleteFirst();
      }
    });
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
    documentId: number | null;
    sectionId: number | null;
    storageKey: string;
    mimeType: string;
    size: number;
  }) {
    return this.images.create(data);
  }

  async deleteImage(id: number) {
    await this.images.where({ id }).deleteFirst();
  }

  async findImageById(id: number) {
    return this.images.where({ id }).first();
  }

  async findSection(projectId: number, key: DocumentSystemKey) {
    return this.sections.where({ projectId, key }).first();
  }

  async saveSectionContent(
    projectId: number,
    key: DocumentSystemKey,
    content: string,
  ) {
    return this.prisma.client.transaction(async (tx) => {
      const sections = tx.orm.public.ProjectSection;
      const existing = await sections.where({ projectId, key }).first();
      if (content.length === 0) {
        if (!existing) {
          return null;
        }
        const image = await tx.orm.public.DocumentImage.where({
          sectionId: existing.id,
        })
          .select('id')
          .first();
        if (!image) {
          await sections.where({ id: existing.id }).deleteFirst();
          return null;
        }
        if (existing.content.length === 0) {
          return existing;
        }
        return sections.where({ id: existing.id }).updateFirst({ content });
      }
      if (!existing) {
        return sections.create({ projectId, key, content });
      }
      if (existing.content === content) {
        return existing;
      }
      return sections.where({ id: existing.id }).updateFirst({ content });
    });
  }

  async createSectionImage(data: {
    projectId: number;
    key: DocumentSystemKey;
    storageKey: string;
    mimeType: string;
    size: number;
  }) {
    return this.prisma.client.transaction(async (tx) => {
      const sections = tx.orm.public.ProjectSection;
      const existing = await sections
        .where({ projectId: data.projectId, key: data.key })
        .first();
      const section =
        existing ??
        (await sections.create({
          projectId: data.projectId,
          key: data.key,
          content: '',
        }));
      return tx.orm.public.DocumentImage.create({
        projectId: data.projectId,
        documentId: null,
        sectionId: section.id,
        storageKey: data.storageKey,
        mimeType: data.mimeType,
        size: data.size,
      });
    });
  }
}
