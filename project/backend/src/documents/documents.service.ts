import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import type { ProjectPermission } from '../projects/project.types.js';
import { ProjectsRepository } from '../projects/projects.repository.js';
import { StorageService } from '../storage/storage.service.js';
import type { PublicUser } from '../users/user.types.js';
import type {
  DocumentDetail,
  DocumentImageInfo,
  DocumentSummary,
  DocumentSystemKey,
  DocumentType,
} from './document.types.js';
import {
  isDocumentTypeAllowedAsChild,
  isDatedDocumentType,
  isValidDateOnly,
} from './document-hierarchy.js';
import {
  type CreateDocumentDto,
  type MoveDocumentDto,
  type UpdateDocumentDto,
} from './dto/documents.dto.js';
import { DocumentsRepository } from './documents.repository.js';

export const MAX_DOCUMENT_IMAGE_BYTES = 5 * 1024 * 1024;

const DOCUMENT_IMAGE_EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

export interface UploadedDocumentImage {
  mimetype: string;
  size: number;
  buffer: Buffer;
}

interface ProjectAccess {
  project: {
    id: number;
    ownerId: number;
    title: string;
    description: string;
    visibility: 'PUBLIC' | 'PRIVATE';
    members: Array<{ userId: number; permission: ProjectPermission }>;
  };
  canEdit: boolean;
}

function projectNotFound(): never {
  throw new NotFoundException({
    message: 'Project not found',
    errorCode: 'project_not_found',
  });
}

function documentNotFound(): never {
  throw new NotFoundException({
    message: 'Document not found',
    errorCode: 'document_not_found',
  });
}

function documentParentNotFound(): never {
  throw new NotFoundException({
    message: 'Parent document not found',
    errorCode: 'document_parent_not_found',
  });
}

function editForbidden(): never {
  throw new ForbiddenException({
    message: 'You do not have edit access to this project',
    errorCode: 'edit_forbidden',
  });
}

function documentParentRequired(): never {
  throw new BadRequestException({
    message: 'A parent document is required',
    errorCode: 'document_parent_required',
  });
}

function systemDocumentProtected(): never {
  throw new ForbiddenException({
    message: 'Built-in project sections cannot be renamed, moved or deleted',
    errorCode: 'document_system_protected',
  });
}

function documentTypeNotAllowed(message: string): never {
  throw new BadRequestException({
    message,
    errorCode: 'document_type_not_allowed',
  });
}

function documentMoveInvalid(message: string): never {
  throw new BadRequestException({
    message,
    errorCode: 'document_move_invalid',
  });
}

function isEmbeddedWithin(
  documents: Array<{ id: number; parentId: number | null }>,
  candidateId: number,
  ancestorId: number,
): boolean {
  const byId = new Map(documents.map((entry) => [entry.id, entry]));
  const seen = new Set<number>();
  let current = byId.get(candidateId);
  while (current && current.parentId !== null && !seen.has(current.id)) {
    if (current.parentId === ancestorId) {
      return true;
    }
    seen.add(current.id);
    current = byId.get(current.parentId);
  }
  return false;
}

function documentDatesInvalid(message: string): never {
  throw new BadRequestException({
    message,
    errorCode: 'document_dates_invalid',
  });
}

function assertAllowedChildType(
  parent: { type: DocumentType; systemKey: DocumentSystemKey | null },
  type: DocumentType,
): void {
  if (type === 'SECTION') {
    documentTypeNotAllowed(
      'SECTION documents are reserved for built-in project sections',
    );
  }
  if (!isDocumentTypeAllowedAsChild(parent, type)) {
    documentTypeNotAllowed(
      `Document type ${type} is not allowed inside this document`,
    );
  }
}

function assertNoDatesForType(
  type: DocumentType,
  startDate: string | null | undefined,
  endDate: string | null | undefined,
): void {
  if (!isDatedDocumentType(type) && (startDate != null || endDate != null)) {
    documentDatesInvalid(
      'startDate and endDate are only allowed for STORY and EVENT documents',
    );
  }
}

function resolveRequiredDates(
  type: DocumentType,
  input: {
    startDate?: string | null;
    endDate?: string | null;
  },
  existing?: { startDate: string | null; endDate: string | null },
): { startDate: string; endDate: string } {
  if (!isDatedDocumentType(type)) {
    documentDatesInvalid('Only STORY and EVENT documents have dates');
  }
  const startDate =
    input.startDate !== undefined ? input.startDate : (existing?.startDate ?? null);
  const endDate =
    input.endDate !== undefined ? input.endDate : (existing?.endDate ?? null);
  if (!startDate || !endDate) {
    documentDatesInvalid(
      'STORY and EVENT documents require startDate and endDate',
    );
  }
  if (!isValidDateOnly(startDate) || !isValidDateOnly(endDate)) {
    documentDatesInvalid('Dates must be valid YYYY-MM-DD calendar dates');
  }
  if (endDate < startDate) {
    documentDatesInvalid('endDate must be greater than or equal to startDate');
  }
  return { startDate, endDate };
}

function documentImageNotFound(): never {
  throw new NotFoundException({
    message: 'Document image not found',
    errorCode: 'document_image_not_found',
  });
}

function toSummary(document: {
  id: number;
  projectId: number;
  parentId: number | null;
  position: number;
  type: DocumentType;
  systemKey: DocumentSystemKey | null;
  icon: string | null;
  title: string;
  startDate: string | null;
  endDate: string | null;
  createdAt: Date;
  updatedAt: Date;
}): DocumentSummary {
  return {
    id: document.id,
    projectId: document.projectId,
    parentId: document.parentId,
    position: document.position,
    type: document.type,
    systemKey: document.systemKey,
    icon: document.icon,
    title: document.title,
    startDate: document.startDate,
    endDate: document.endDate,
    createdAt: document.createdAt,
    updatedAt: document.updatedAt,
  };
}

function toDetail(document: {
  id: number;
  projectId: number;
  parentId: number | null;
  position: number;
  type: DocumentType;
  systemKey: DocumentSystemKey | null;
  icon: string | null;
  title: string;
  content: string;
  startDate: string | null;
  endDate: string | null;
  createdAt: Date;
  updatedAt: Date;
}): DocumentDetail {
  return {
    ...toSummary(document),
    content: document.content,
  };
}

function normalizeOptionalText(value: string | null | undefined): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

@Injectable()
export class DocumentsService {
  private readonly logger = new Logger(DocumentsService.name);

  constructor(
    private readonly documents: DocumentsRepository,
    private readonly projects: ProjectsRepository,
    private readonly storage: StorageService,
  ) {}

  async getEditableProjectContext(
    slug: string,
    user: PublicUser,
  ): Promise<{ id: number; title: string; description: string }> {
    const access = await this.resolveEditAccess(slug, user);
    return {
      id: access.project.id,
      title: access.project.title,
      description: access.project.description,
    };
  }

  async listDocuments(
    slug: string,
    user: PublicUser,
  ): Promise<DocumentSummary[]> {
    const access = await this.resolveAccess(slug, user);
    const documents = await this.documents.listByProject(access.project.id);
    return documents.map(toSummary);
  }

  async createDocument(
    slug: string,
    dto: CreateDocumentDto,
    user: PublicUser,
  ): Promise<DocumentDetail> {
    const access = await this.resolveEditAccess(slug, user);
    const projectId = access.project.id;
    const parentId = dto.parentId ?? null;
    if (parentId === null) {
      documentParentRequired();
    }

    const parent = await this.documents.findById(projectId, parentId);
    if (!parent) {
      documentParentNotFound();
    }

    const type = dto.type ?? 'NOTE';
    assertAllowedChildType(parent, type);

    let startDate: string | null = null;
    let endDate: string | null = null;
    if (isDatedDocumentType(type)) {
      const dates = resolveRequiredDates(type, {
        startDate: dto.startDate,
        endDate: dto.endDate,
      });
      startDate = dates.startDate;
      endDate = dates.endDate;
    } else {
      assertNoDatesForType(type, dto.startDate, dto.endDate);
    }

    const position =
      (await this.documents.findMaxPosition(projectId, parentId)) + 1;
    const created = await this.documents.create({
      projectId,
      parentId,
      position,
      type,
      systemKey: null,
      icon: normalizeOptionalText(dto.icon),
      title: dto.title,
      content: '',
      startDate,
      endDate,
    });

    return toDetail(created);
  }

  async getDocument(
    slug: string,
    documentId: number,
    user: PublicUser,
  ): Promise<DocumentDetail> {
    const access = await this.resolveAccess(slug, user);
    const document = await this.documents.findById(
      access.project.id,
      documentId,
    );
    if (!document) {
      documentNotFound();
    }
    return toDetail(document);
  }

  async updateDocument(
    slug: string,
    documentId: number,
    dto: UpdateDocumentDto,
    user: PublicUser,
  ): Promise<DocumentDetail> {
    const access = await this.resolveEditAccess(slug, user);
    const document = await this.documents.findById(
      access.project.id,
      documentId,
    );
    if (!document) {
      documentNotFound();
    }

    if (
      document.systemKey !== null &&
      (dto.title !== undefined ||
        dto.type !== undefined ||
        dto.icon !== undefined ||
        dto.startDate !== undefined ||
        dto.endDate !== undefined)
    ) {
      systemDocumentProtected();
    }

    const data: {
      title?: string;
      content?: string;
      type?: DocumentType;
      icon?: string | null;
      startDate?: string | null;
      endDate?: string | null;
    } = {};

    if (dto.title !== undefined) {
      data.title = dto.title;
    }
    if (dto.content !== undefined) {
      data.content = dto.content;
    }
    if (dto.type !== undefined) {
      data.type = dto.type;
    }
    if (dto.icon !== undefined) {
      data.icon = normalizeOptionalText(dto.icon);
    }

    const targetType = dto.type ?? document.type;
    const typeChangeRequested =
      dto.type !== undefined && dto.type !== document.type;

    if (typeChangeRequested) {
      if (document.parentId === null) {
        documentTypeNotAllowed('Root documents cannot change type');
      }
      const tree = await this.documents.listByProject(
        access.project.id,
      );
      const parent = tree.find((entry) => entry.id === document.parentId);
      if (!parent) {
        documentTypeNotAllowed(
          'The document type is not allowed without a valid parent',
        );
      }
      assertAllowedChildType(parent, targetType);
      const children = tree.filter(
        (entry) => entry.parentId === document.id,
      );
      for (const child of children) {
        if (
          !isDocumentTypeAllowedAsChild(
            { type: targetType, systemKey: null },
            child.type,
          )
        ) {
          documentTypeNotAllowed(
            `Document type ${targetType} cannot contain child type ${child.type}`,
          );
        }
      }
    }

    const datesRequested =
      dto.type !== undefined ||
      dto.startDate !== undefined ||
      dto.endDate !== undefined;
    if (isDatedDocumentType(targetType)) {
      if (datesRequested) {
        const dates = resolveRequiredDates(
          targetType,
          { startDate: dto.startDate, endDate: dto.endDate },
          { startDate: document.startDate, endDate: document.endDate },
        );
        if (
          document.startDate !== dates.startDate ||
          document.endDate !== dates.endDate
        ) {
          data.startDate = dates.startDate;
          data.endDate = dates.endDate;
        }
      }
    } else {
      assertNoDatesForType(targetType, dto.startDate, dto.endDate);
      if (document.startDate !== null || document.endDate !== null) {
        data.startDate = null;
        data.endDate = null;
      }
    }

    if (Object.keys(data).length === 0) {
      return toDetail(document);
    }

    const updated = await this.documents.update(document.id, data);
    if (!updated) {
      documentNotFound();
    }
    return toDetail(updated);
  }

  async moveDocument(
    slug: string,
    documentId: number,
    dto: MoveDocumentDto,
    user: PublicUser,
  ): Promise<DocumentSummary[]> {
    const access = await this.resolveEditAccess(slug, user);
    const projectId = access.project.id;
    const tree = await this.documents.listByProject(projectId);
    const document = tree.find((entry) => entry.id === documentId);
    if (!document) {
      documentNotFound();
    }
    if (document.systemKey !== null) {
      systemDocumentProtected();
    }

    const parent = tree.find((entry) => entry.id === dto.parentId);
    if (!parent) {
      documentParentNotFound();
    }
    if (
      dto.parentId === document.id ||
      isEmbeddedWithin(tree, dto.parentId, document.id)
    ) {
      documentMoveInvalid(
        'A document cannot be moved into itself or its descendant',
      );
    }
    if (!isDocumentTypeAllowedAsChild(parent, document.type)) {
      documentTypeNotAllowed(
        `Document type ${document.type} is not allowed inside this document`,
      );
    }

    await this.documents.move(projectId, document.id, dto.parentId, dto.position);
    const updated = await this.documents.listByProject(projectId);
    return updated.map(toSummary);
  }

  async deleteDocument(
    slug: string,
    documentId: number,
    user: PublicUser,
  ): Promise<void> {
    const access = await this.resolveEditAccess(slug, user);
    const projectId = access.project.id;
    const document = await this.documents.findById(projectId, documentId);
    if (!document) {
      documentNotFound();
    }
    if (document.systemKey !== null) {
      systemDocumentProtected();
    }

    const identifiers = await this.documents.listTreeIdentifiers(projectId);
    const childrenByParent = new Map<number | null, number[]>();
    for (const identifier of identifiers) {
      const siblings = childrenByParent.get(identifier.parentId) ?? [];
      siblings.push(identifier.id);
      childrenByParent.set(identifier.parentId, siblings);
    }
    const subtreeIds: number[] = [];
    const queue = [document.id];
    while (queue.length > 0) {
      const current = queue.shift();
      if (current === undefined) {
        break;
      }
      subtreeIds.push(current);
      queue.push(...(childrenByParent.get(current) ?? []));
    }

    const storageKeys =
      await this.documents.listStorageKeysByDocumentIds(subtreeIds);
    await this.documents.delete(document.id);
    for (const key of storageKeys) {
      await this.deleteStorageObjectQuietly(key);
    }
  }

  async uploadImage(
    slug: string,
    documentId: number,
    file: UploadedDocumentImage | undefined,
    user: PublicUser,
  ): Promise<DocumentImageInfo> {
    const access = await this.resolveEditAccess(slug, user);
    const projectId = access.project.id;
    const document = await this.documents.findById(projectId, documentId);
    if (!document) {
      documentNotFound();
    }

    if (!file || file.size === 0 || !DOCUMENT_IMAGE_EXTENSIONS[file.mimetype]) {
      throw new BadRequestException({
        message: 'Document image must be a PNG, JPEG, WebP or GIF file',
        errorCode: 'invalid_document_image_type',
      });
    }
    if (file.size > MAX_DOCUMENT_IMAGE_BYTES) {
      throw new PayloadTooLargeException({
        message: 'Document image must not exceed 5 MB',
        errorCode: 'document_image_too_large',
      });
    }

    const extension = DOCUMENT_IMAGE_EXTENSIONS[file.mimetype];
    const storageKey = `projects/${projectId}/documents/${randomUUID()}.${extension}`;
    await this.storage.uploadObject(storageKey, file.buffer, file.mimetype);

    try {
      const created = await this.documents.createImage({
        projectId,
        documentId,
        storageKey,
        mimeType: file.mimetype,
        size: file.size,
      });
      return {
        id: created.id,
        url: `/api/document-images/${created.id}`,
        mimeType: created.mimeType,
        size: created.size,
        createdAt: created.createdAt,
      };
    } catch (error) {
      await this.deleteStorageObjectQuietly(storageKey);
      throw error;
    }
  }

  async getImage(
    imageId: number,
    user: PublicUser,
  ): Promise<{ buffer: Buffer; mimetype: string }> {
    const image = await this.documents.findImageById(imageId);
    if (!image) {
      documentImageNotFound();
    }

    const project = await this.projects.findById(image.projectId);
    if (!project || !this.hasProjectAccess(project, user)) {
      documentImageNotFound();
    }

    const buffer = await this.storage.getObject(image.storageKey);
    if (!buffer) {
      documentImageNotFound();
    }

    return { buffer, mimetype: image.mimeType };
  }

  private async resolveAccess(
    slug: string,
    user: PublicUser,
  ): Promise<ProjectAccess> {
    const project = await this.projects.findBySlug(slug);
    if (!project || !this.hasProjectAccess(project, user)) {
      projectNotFound();
    }

    const isOwner = project.ownerId === user.id;
    const member = project.members.find((entry) => entry.userId === user.id);
    return {
      project,
      canEdit: isOwner || member?.permission === 'EDIT',
    };
  }

  private async resolveEditAccess(
    slug: string,
    user: PublicUser,
  ): Promise<ProjectAccess> {
    const access = await this.resolveAccess(slug, user);
    if (!access.canEdit) {
      editForbidden();
    }
    return access;
  }

  private hasProjectAccess(
    project: {
      ownerId: number;
      visibility: 'PUBLIC' | 'PRIVATE';
      members: Array<{ userId: number }>;
    },
    user: PublicUser,
  ): boolean {
    if (project.visibility === 'PUBLIC') {
      return true;
    }
    return (
      project.ownerId === user.id ||
      project.members.some((member) => member.userId === user.id)
    );
  }

  private async deleteStorageObjectQuietly(key: string): Promise<void> {
    try {
      await this.storage.deleteObject(key);
    } catch {
      this.logger.warn(`Failed to remove document image object ${key}`);
    }
  }
}
