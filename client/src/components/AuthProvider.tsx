import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { apiRequest } from '../lib/api'
import { AuthContext, type Session } from '../lib/auth-context'
import type { AuthResponse, User } from '../types/api'

const SESSION_STORAGE_KEY = 'event-tickets:session'

function readStoredSession(): Session | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY)

    if (!raw) {
      return null
    }

    const parsed = JSON.parse(raw) as Partial<Session>

    if (
      typeof parsed.token !== 'string' ||
      !parsed.user ||
      typeof parsed.user.id !== 'string' ||
      typeof parsed.user.email !== 'string' ||
      (parsed.user.role !== 'customer' && parsed.user.role !== 'admin')
    ) {
      return null
    }

    return { token: parsed.token, user: parsed.user }
  } catch {
    return null
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(readStoredSession)

  const persistSession = useCallback((next: Session) => {
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(next))
    setSession(next)
  }, [])

  const login = useCallback(
    async (email: string, password: string): Promise<User> => {
      const result = await apiRequest<AuthResponse>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      })

      persistSession({ token: result.token, user: result.user })
      return result.user
    },
    [persistSession],
  )

  const register = useCallback(
    async (email: string, password: string): Promise<User> => {
      const result = await apiRequest<AuthResponse>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      })

      persistSession({ token: result.token, user: result.user })
      return result.user
    },
    [persistSession],
  )

  const logout = useCallback(() => {
    localStorage.removeItem(SESSION_STORAGE_KEY)
    setSession(null)
  }, [])

  const value = useMemo(
    () => ({
      user: session?.user ?? null,
      token: session?.token ?? null,
      isAdmin: session?.user.role === 'admin',
      login,
      register,
      logout,
    }),
    [session, login, register, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
