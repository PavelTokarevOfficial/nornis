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
import {
  AddProjectMemberDto,
  CreateProjectDto,
  UpdateProjectDto,
  UpdateProjectMemberDto,
} from './dto/projects.dto.js';
import type {
  ProjectDetail,
  ProjectMembersResponse,
  ProjectSummary,
} from './project.types.js';
import {
  MAX_COVER_BYTES,
  ProjectsService,
  type UploadedCover,
} from './projects.service.js';

@Controller('projects')
@Can(UserPolicy, 'access')
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Get()
  list(@CurrentUser() user: PublicUser): Promise<ProjectSummary[]> {
    return this.projects.listProjects(user);
  }

  @Post()
  @UseInterceptors(
    FileInterceptor('cover', {
      limits: { fileSize: MAX_COVER_BYTES, files: 1 },
    }),
  )
  create(
    @Body() dto: CreateProjectDto,
    @UploadedFile() cover: UploadedCover | undefined,
    @CurrentUser() user: PublicUser,
  ): Promise<ProjectDetail> {
    return this.projects.createProject(dto, cover, user);
  }

  @Get(':slug/cover')
  async cover(
    @Param('slug') slug: string,
    @CurrentUser() user: PublicUser,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const cover = await this.projects.getProjectCover(slug, user);
    res.set({
      'Content-Type': cover.mimetype,
      'Content-Length': String(cover.buffer.length),
      'Cache-Control': 'private, max-age=60',
    });
    return new StreamableFile(cover.buffer);
  }

  @Get(':slug/members')
  listMembers(
    @Param('slug') slug: string,
    @CurrentUser() user: PublicUser,
  ): Promise<ProjectMembersResponse> {
    return this.projects.listMembers(slug, user);
  }

  @Post(':slug/members')
  addMember(
    @Param('slug') slug: string,
    @Body() dto: AddProjectMemberDto,
    @CurrentUser() user: PublicUser,
  ) {
    return this.projects.addMember(slug, dto, user);
  }

  @Patch(':slug/members/:userId')
  updateMember(
    @Param('slug') slug: string,
    @Param('userId', ParseIntPipe) userId: number,
    @Body() dto: UpdateProjectMemberDto,
    @CurrentUser() user: PublicUser,
  ) {
    return this.projects.updateMember(slug, userId, dto, user);
  }

  @Delete(':slug/members/:userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async removeMember(
    @Param('slug') slug: string,
    @Param('userId', ParseIntPipe) userId: number,
    @CurrentUser() user: PublicUser,
  ): Promise<void> {
    await this.projects.removeMember(slug, userId, user);
  }

  @Get(':slug')
  detail(
    @Param('slug') slug: string,
    @CurrentUser() user: PublicUser,
  ): Promise<ProjectDetail> {
    return this.projects.getProject(slug, user);
  }

  @Patch(':slug')
  @UseInterceptors(
    FileInterceptor('cover', {
      limits: { fileSize: MAX_COVER_BYTES, files: 1 },
    }),
  )
  update(
    @Param('slug') slug: string,
    @Body() dto: UpdateProjectDto,
    @UploadedFile() cover: UploadedCover | undefined,
    @CurrentUser() user: PublicUser,
  ): Promise<ProjectDetail> {
    return this.projects.updateProject(slug, dto, cover, user);
  }
}
