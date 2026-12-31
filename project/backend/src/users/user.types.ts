export type UserRole = 'ADMIN' | 'USER';

export interface PublicUser {
  id: number;
  email: string;
  nickname: string;
  role: UserRole;
  avatarUrl: string | null;
}

export interface UserCredentials {
  user: PublicUser;
  passwordHash: string;
}

export interface UserSearchResult {
  id: number;
  nickname: string;
}

export interface UserAvatarLocation {
  avatarKey: string;
  avatarMime: string;
}
