import { Injectable } from '@nestjs/common';
import { and, or } from '@prisma/orm-postgres/orm-client';
import { DOCUMENT_SYSTEM_SECTIONS } from '../documents/document.types.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  ProjectPermission,
  ProjectVisibility,
} from './project.types.js';

@Injectable()
export class ProjectsRepository {
  constructor(private readonly prisma: PrismaService) {}

  private get projects() {
    return this.prisma.client.orm.public.Project;
  }

  private get members() {
    return this.prisma.client.orm.public.ProjectMember;
  }

  async listAccessible(userId: number) {
    return this.projects
      .where((project) =>
        or(
          project.visibility.eq('PUBLIC'),
          project.ownerId.eq(userId),
          project.members.some((member) => member.userId.eq(userId)),
        ),
      )
      .include('owner', (owner) =>
        owner.select('id', 'nickname', 'avatarKey', 'updatedAt'),
      )
      .include('members', (member) =>
        member
          .select('userId', 'permission', 'createdAt')
          .include('user', (user) =>
            user.select('id', 'nickname', 'avatarKey', 'updatedAt'),
          ),
      )
      .orderBy((project) => project.updatedAt.desc())
      .all();
  }

  async findBySlug(slug: string) {
    return this.projects
      .where({ slug })
      .include('owner', (owner) =>
        owner.select('id', 'nickname', 'avatarKey', 'updatedAt'),
      )
      .include('members', (member) =>
        member
          .select('userId', 'permission', 'createdAt')
          .include('user', (user) =>
            user.select('id', 'nickname', 'avatarKey', 'updatedAt'),
          ),
      )
      .first();
  }

  async findById(id: number) {
    return this.projects
      .where({ id })
      .include('owner', (owner) =>
        owner.select('id', 'nickname', 'avatarKey', 'updatedAt'),
      )
      .include('members', (member) =>
        member
          .select('userId', 'permission', 'createdAt')
          .include('user', (user) =>
            user.select('id', 'nickname', 'avatarKey', 'updatedAt'),
          ),
      )
      .first();
  }

  async findBasicBySlug(slug: string) {
    return this.projects.where({ slug }).first();
  }

  async slugExists(slug: string, excludeProjectId?: number): Promise<boolean> {
    const row = await this.projects
      .where((project) =>
        excludeProjectId === undefined
          ? project.slug.eq(slug)
          : and(project.slug.eq(slug), project.id.neq(excludeProjectId)),
      )
      .select('id')
      .first();

    return row !== null;
  }

  async create(data: {
    ownerId: number;
    title: string;
    slug: string;
    description: string;
    visibility: ProjectVisibility;
    coverImageKey?: string;
    coverImageMime?: string;
  }) {
    return this.prisma.client.transaction(async (tx) => {
      const project = await tx.orm.public.Project.create(data);
      for (const section of DOCUMENT_SYSTEM_SECTIONS) {
        await tx.orm.public.Document.create({
          projectId: project.id,
          parentId: null,
          position: section.position,
          type: 'SECTION',
          systemKey: section.key,
          icon: null,
          title: section.title,
          content: '',
        });
      }
      return project;
    });
  }

  async update(
    id: number,
    data: {
      title?: string;
      slug?: string;
      description?: string;
      visibility?: ProjectVisibility;
      coverImageKey?: string | null;
      coverImageMime?: string | null;
    },
  ) {
    return this.projects.where({ id }).updateFirst(data);
  }

  async findMemberWithUser(projectId: number, userId: number) {
    return this.members
      .where({ projectId, userId })
      .include('user', (user) =>
        user.select('id', 'nickname', 'avatarKey', 'updatedAt'),
      )
      .first();
  }

  async addMember(data: {
    projectId: number;
    userId: number;
    permission: ProjectPermission;
  }) {
    return this.members.create(data);
  }

  async updateMember(
    projectId: number,
    userId: number,
    permission: ProjectPermission,
  ) {
    return this.members
      .where({ projectId, userId })
      .updateFirst({ permission });
  }

  async removeMember(projectId: number, userId: number) {
    return this.members.where({ projectId, userId }).deleteFirst();
  }
}
