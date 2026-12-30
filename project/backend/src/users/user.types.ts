export type UserRole = 'ADMIN' | 'USER';

export interface PublicUser {
  id: number;
  email: string;
  role: UserRole;
}

export interface UserCredentials {
  user: PublicUser;
  passwordHash: string;
}
