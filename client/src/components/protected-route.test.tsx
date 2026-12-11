import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { AuthContext, type AuthContextValue } from '../lib/auth-context'
import { RequireAdmin, RequireAuth } from './ProtectedRoute'

function authValue(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    user: null,
    token: null,
    isAdmin: false,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    ...overrides,
  }
}

function renderProtectedRoute(auth: AuthContextValue, path = '/protected') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthContext.Provider value={auth}>
        <Routes>
          <Route path="/" element={<p>Home page</p>} />
          <Route path="/login" element={<h1>Sign in page</h1>} />
          <Route
            path="/protected"
            element={
              <RequireAuth>
                <p>Protected content</p>
              </RequireAuth>
            }
          />
          <Route
            path="/admin"
            element={
              <RequireAdmin>
                <p>Admin content</p>
              </RequireAdmin>
            }
          />
        </Routes>
      </AuthContext.Provider>
    </MemoryRouter>,
  )
}

describe('RequireAuth', () => {
  it('redirects signed-out visitors to the login page', () => {
    renderProtectedRoute(authValue())

    expect(screen.getByRole('heading', { name: 'Sign in page' })).toBeInTheDocument()
  })

  it('renders protected content for signed-in users', () => {
    renderProtectedRoute(
      authValue({
        user: { id: 'u1', email: 'alice@example.com', role: 'customer' },
        token: 'token',
      }),
    )

    expect(screen.getByText('Protected content')).toBeInTheDocument()
  })
})

describe('RequireAdmin', () => {
  it('keeps customers out of admin pages', () => {
    renderProtectedRoute(
      authValue({
        user: { id: 'u1', email: 'alice@example.com', role: 'customer' },
        token: 'token',
      }),
      '/admin',
    )

    expect(screen.getByText('Home page')).toBeInTheDocument()
  })

  it('renders admin content for admins', () => {
    renderProtectedRoute(
      authValue({
        user: { id: 'u2', email: 'admin@example.com', role: 'admin' },
        token: 'token',
        isAdmin: true,
      }),
      '/admin',
    )

    expect(screen.getByText('Admin content')).toBeInTheDocument()
  })
})
