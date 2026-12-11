export type UserRole = 'customer' | 'admin';

export interface UserDocument {
  email: string;
  password_hash: string;
  role: UserRole;
  created_at: Date;
}

export interface PublicUser {
  id: string;
  email: string;
  role: UserRole;
}
