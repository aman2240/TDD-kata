import { createContext, useContext } from 'react'
import type { User } from '../types/api'

export interface Session {
  token: string
  user: User
}

export interface AuthContextValue {
  user: User | null
  token: string | null
  isAdmin: boolean
  login: (email: string, password: string) => Promise<User>
  register: (email: string, password: string) => Promise<User>
  logout: () => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)

  if (!context) {
    throw new Error('useAuth must be used inside an AuthProvider.')
  }

  return context
}
