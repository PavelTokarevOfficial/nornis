export type UserRole = 'ADMIN' | 'USER';

export interface PublicUser {
  id: number;
  email: string;
  nickname: string;
  role: UserRole;
}

export interface UserCredentials {
  user: PublicUser;
  passwordHash: string;
}

export interface UserSearchResult {
  id: number;
  nickname: string;
}
