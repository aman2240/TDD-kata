export type UserRole = 'customer' | 'admin'

export interface User {
  id: string
  email: string
  role: UserRole
}

export interface AuthResponse {
  token: string
  user: User
}
