import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { StorageService } from '../storage/storage.service.js';
import type { PublicUser } from '../users/user.types.js';
import { UsersRepository } from '../users/users.repository.js';
import type {
  AddProjectMemberDto,
  CreateProjectDto,
  UpdateProjectDto,
  UpdateProjectMemberDto,
} from './dto/projects.dto.js';
import type {
  ProjectDetail,
  ProjectMemberSummary,
  ProjectMembersResponse,
  ProjectPermission,
  ProjectSummary,
} from './project.types.js';
import { ProjectsRepository } from './projects.repository.js';
import {
  MAX_SLUG_LENGTH,
  isValidManualSlug,
  slugify,
} from './slug.js';

export const MAX_COVER_BYTES = 10 * 1024 * 1024;

const COVER_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export interface UploadedCover {
  mimetype: string;
  size: number;
  buffer: Buffer;
}

interface PreparedCover {
  buffer: Buffer;
  mimetype: string;
  key: string;
}

interface ProjectUser {
  id: number;
  nickname: string;
  avatarKey: string | null;
  updatedAt: Date;
}

interface ProjectWithRelations {
  id: number;
  slug: string;
  title: string;
  description: string;
  visibility: 'PUBLIC' | 'PRIVATE';
  ownerId: number;
  coverImageKey: string | null;
  coverImageMime: string | null;
  createdAt: Date;
  updatedAt: Date;
  owner: ProjectUser | null;
  members: Array<{
    userId: number;
    permission: ProjectPermission;
    createdAt: Date;
    user: ProjectUser | null;
  }>;
}

function userAvatarUrl(user: ProjectUser): string | null {
  return user.avatarKey
    ? `/users/${user.id}/avatar?v=${user.updatedAt.getTime()}`
    : null;
}

function projectOwner(project: ProjectWithRelations): ProjectUser {
  if (!project.owner) {
    throw new Error(`Project ${project.id} is missing its owner`);
  }
  return project.owner;
}

function memberUser(member: {
  userId: number;
  user: ProjectUser | null;
}): ProjectUser {
  if (!member.user) {
    throw new Error(`Project member ${member.userId} is missing its user`);
  }
  return member.user;
}

function toSummary(project: ProjectWithRelations): ProjectSummary {
  const owner = projectOwner(project);
  return {
    id: project.id,
    slug: project.slug,
    title: project.title,
    description: project.description,
    visibility: project.visibility,
    owner: {
      id: owner.id,
      nickname: owner.nickname,
      avatarUrl: userAvatarUrl(owner),
    },
    members: project.members.map((member) => {
      const user = memberUser(member);
      return {
        userId: member.userId,
        nickname: user.nickname,
        avatarUrl: userAvatarUrl(user),
        permission: member.permission,
      };
    }),
    coverUrl: project.coverImageKey
      ? `/projects/${project.slug}/cover?v=${project.updatedAt.getTime()}`
      : null,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
  };
}

function projectNotFound(): never {
  throw new NotFoundException({
    message: 'Project not found',
    errorCode: 'project_not_found',
  });
}

function coverNotFound(): never {
  throw new NotFoundException({
    message: 'Project cover not found',
    errorCode: 'cover_not_found',
  });
}

function ownerOnly(): never {
  throw new ForbiddenException({
    message: 'Only the project owner can perform this action',
    errorCode: 'owner_only',
  });
}

@Injectable()
export class ProjectsService {
  private readonly logger = new Logger(ProjectsService.name);

  constructor(
    private readonly projects: ProjectsRepository,
    private readonly users: UsersRepository,
    private readonly storage: StorageService,
  ) {}

  async listProjects(user: PublicUser): Promise<ProjectSummary[]> {
    const projects = await this.projects.listAccessible(user.id);
    return projects.map((project) => toSummary(project));
  }

  async getProject(slug: string, user: PublicUser): Promise<ProjectDetail> {
    const project = await this.projects.findBySlug(slug);
    const access = this.resolveAccess(project, user);
    const member = access.members.find((entry) => entry.userId === user.id);

    return {
      ...toSummary(access),
      isOwner: access.ownerId === user.id,
      myPermission: access.ownerId === user.id ? null : (member?.permission ?? null),
    };
  }

  async createProject(
    dto: CreateProjectDto,
    cover: UploadedCover | undefined,
    user: PublicUser,
  ): Promise<ProjectDetail> {
    const preparedCover = cover ? this.prepareCover(cover) : null;
    const slug = await this.generateUniqueSlug(dto.title);

    if (preparedCover) {
      await this.storage.uploadObject(
        preparedCover.key,
        preparedCover.buffer,
        preparedCover.mimetype,
      );
    }

    try {
      await this.projects.create({
        ownerId: user.id,
        title: dto.title,
        slug,
        description: dto.description ?? '',
        visibility: dto.visibility ?? 'PUBLIC',
        ...(preparedCover
          ? {
              coverImageKey: preparedCover.key,
              coverImageMime: preparedCover.mimetype,
            }
          : {}),
      });
    } catch (error) {
      if (preparedCover) {
        await this.deleteCoverQuietly(preparedCover.key);
      }
      throw error;
    }

    return this.getProject(slug, user);
  }

  async updateProject(
    slug: string,
    dto: UpdateProjectDto,
    cover: UploadedCover | undefined,
    user: PublicUser,
  ): Promise<ProjectDetail> {
    const project = await this.loadOwnedProject(slug, user.id);
    const data: {
      title?: string;
      slug?: string;
      description?: string;
      visibility?: 'PUBLIC' | 'PRIVATE';
      coverImageKey?: string;
      coverImageMime?: string;
    } = {};

    if (dto.title !== undefined) {
      data.title = dto.title;
    }
    if (dto.description !== undefined) {
      data.description = dto.description;
    }
    if (dto.visibility !== undefined) {
      data.visibility = dto.visibility;
    }
    if (dto.slug !== undefined && dto.slug !== project.slug) {
      if (!isValidManualSlug(dto.slug)) {
        throw new BadRequestException({
          message: 'Invalid project slug',
          errorCode: 'invalid_slug',
        });
      }
      if (await this.projects.slugExists(dto.slug, project.id)) {
        throw new ConflictException({
          message: 'Project slug is already in use',
          errorCode: 'slug_taken',
        });
      }
      data.slug = dto.slug;
    }

    const preparedCover = cover ? this.prepareCover(cover) : null;
    if (preparedCover) {
      await this.storage.uploadObject(
        preparedCover.key,
        preparedCover.buffer,
        preparedCover.mimetype,
      );
      data.coverImageKey = preparedCover.key;
      data.coverImageMime = preparedCover.mimetype;
    }

    try {
      if (Object.keys(data).length > 0) {
        await this.projects.update(project.id, data);
      }
    } catch (error) {
      if (preparedCover) {
        await this.deleteCoverQuietly(preparedCover.key);
      }
      throw error;
    }

    if (preparedCover && project.coverImageKey) {
      await this.deleteCoverQuietly(project.coverImageKey);
    }

    const updatedSlug = data.slug ?? project.slug;
    return this.getProject(updatedSlug, user);
  }

  async getProjectCover(
    slug: string,
    user: PublicUser,
  ): Promise<{ buffer: Buffer; mimetype: string }> {
    const project = await this.projects.findBySlug(slug);
    const access = this.resolveAccess(project, user);

    if (!access.coverImageKey || !access.coverImageMime) {
      coverNotFound();
    }

    const buffer = await this.storage.getObject(access.coverImageKey);
    if (!buffer) {
      coverNotFound();
    }

    return { buffer, mimetype: access.coverImageMime };
  }

  async listMembers(
    slug: string,
    user: PublicUser,
  ): Promise<ProjectMembersResponse> {
    const project = await this.loadOwnedProject(slug, user.id);
    const owner = projectOwner(project);

    return {
      owner: {
        id: owner.id,
        nickname: owner.nickname,
        avatarUrl: userAvatarUrl(owner),
      },
      members: project.members.map((member) => {
        const user = memberUser(member);
        return {
          userId: member.userId,
          nickname: user.nickname,
          avatarUrl: userAvatarUrl(user),
          permission: member.permission,
        };
      }),
    };
  }

  async addMember(
    slug: string,
    dto: AddProjectMemberDto,
    user: PublicUser,
  ): Promise<ProjectMemberSummary> {
    const project = await this.loadOwnedProject(slug, user.id);
    const target = await this.users.findActiveByNickname(dto.nickname);

    if (!target) {
      throw new NotFoundException({
        message: 'User not found',
        errorCode: 'user_not_found',
      });
    }
    if (target.id === project.ownerId) {
      throw new BadRequestException({
        message: 'Project owner is already a member',
        errorCode: 'owner_cannot_be_member',
      });
    }
    if (project.members.some((member) => member.userId === target.id)) {
      throw new ConflictException({
        message: 'User is already a member of this project',
        errorCode: 'member_exists',
      });
    }

    const permission = dto.permission ?? 'READ';
    await this.projects.addMember({
      projectId: project.id,
      userId: target.id,
      permission,
    });

    return {
      userId: target.id,
      nickname: target.nickname,
      avatarUrl: target.avatarUrl,
      permission,
    };
  }

  async updateMember(
    slug: string,
    targetUserId: number,
    dto: UpdateProjectMemberDto,
    user: PublicUser,
  ): Promise<ProjectMemberSummary> {
    const project = await this.loadOwnedProject(slug, user.id);

    if (targetUserId === project.ownerId) {
      throw new BadRequestException({
        message: 'Project owner cannot be changed',
        errorCode: 'owner_cannot_be_modified',
      });
    }

    const member = project.members.find(
      (entry) => entry.userId === targetUserId,
    );
    if (!member) {
      throw new NotFoundException({
        message: 'Project member not found',
        errorCode: 'member_not_found',
      });
    }

    await this.projects.updateMember(
      project.id,
      targetUserId,
      dto.permission,
    );

    const memberProfile = memberUser(member);
    return {
      userId: member.userId,
      nickname: memberProfile.nickname,
      avatarUrl: userAvatarUrl(memberProfile),
      permission: dto.permission,
    };
  }

  async removeMember(
    slug: string,
    targetUserId: number,
    user: PublicUser,
  ): Promise<void> {
    const project = await this.loadOwnedProject(slug, user.id);

    if (targetUserId === project.ownerId) {
      throw new BadRequestException({
        message: 'Project owner cannot be removed',
        errorCode: 'owner_cannot_be_modified',
      });
    }

    const removed = await this.projects.removeMember(project.id, targetUserId);
    if (!removed) {
      throw new NotFoundException({
        message: 'Project member not found',
        errorCode: 'member_not_found',
      });
    }
  }

  private resolveAccess(
    project: ProjectWithRelations | null,
    user: PublicUser,
  ): ProjectWithRelations {
    if (!project) {
      projectNotFound();
    }

    const isOwner = project.ownerId === user.id;
    const isMember = project.members.some((member) => member.userId === user.id);

    if (project.visibility === 'PRIVATE' && !isOwner && !isMember) {
      projectNotFound();
    }

    return project;
  }

  private async loadOwnedProject(
    slug: string,
    userId: number,
  ): Promise<ProjectWithRelations> {
    const project = await this.projects.findBySlug(slug);
    if (!project) {
      projectNotFound();
    }

    const isOwner = project.ownerId === userId;
    const isMember = project.members.some((member) => member.userId === userId);

    if (project.visibility === 'PRIVATE' && !isOwner && !isMember) {
      projectNotFound();
    }
    if (!isOwner) {
      ownerOnly();
    }

    return project;
  }

  private prepareCover(file: UploadedCover): PreparedCover {
    const extension = COVER_EXTENSIONS[file.mimetype];
    if (!extension || file.size === 0) {
      throw new BadRequestException({
        message: 'Cover image must be a JPEG, PNG or WebP file',
        errorCode: 'invalid_cover_type',
      });
    }
    if (file.size > MAX_COVER_BYTES) {
      throw new PayloadTooLargeException({
        message: 'Cover image must not exceed 10 MB',
        errorCode: 'cover_too_large',
      });
    }

    return {
      buffer: file.buffer,
      mimetype: file.mimetype,
      key: `projects/${randomUUID()}/cover.${extension}`,
    };
  }

  private async generateUniqueSlug(title: string): Promise<string> {
    const base = slugify(title) || 'project';

    if (!(await this.projects.slugExists(base))) {
      return base;
    }

    for (let index = 1; ; index += 1) {
      const suffix = `-${index}`;
      const prefix =
        base.slice(0, MAX_SLUG_LENGTH - suffix.length).replace(/-+$/g, '') ||
        'project';
      const candidate = `${prefix}${suffix}`;
      if (!(await this.projects.slugExists(candidate))) {
        return candidate;
      }
    }
  }

  private async deleteCoverQuietly(key: string): Promise<void> {
    try {
      await this.storage.deleteObject(key);
    } catch {
      this.logger.warn(`Failed to remove obsolete cover object ${key}`);
    }
  }
}
