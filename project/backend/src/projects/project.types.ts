export type ProjectVisibility = 'PUBLIC' | 'PRIVATE';
export type ProjectPermission = 'READ' | 'EDIT';

export interface ProjectMemberUser {
  id: number;
  nickname: string;
  avatarUrl: string | null;
}

export interface ProjectMemberSummary {
  userId: number;
  nickname: string;
  avatarUrl: string | null;
  permission: ProjectPermission;
}

export interface ProjectSummary {
  id: number;
  slug: string;
  title: string;
  description: string;
  visibility: ProjectVisibility;
  owner: ProjectMemberUser;
  members: ProjectMemberSummary[];
  coverUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ProjectDetail extends ProjectSummary {
  isOwner: boolean;
  myPermission: ProjectPermission | null;
}

export interface ProjectMembersResponse {
  owner: ProjectMemberUser;
  members: ProjectMemberSummary[];
}

export interface StoredProjectMember extends ProjectMemberSummary {
  createdAt: Date;
}
