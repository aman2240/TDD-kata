import { userEvent } from '@testing-library/user-event'
import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { jsonResponse } from '../test/responses'
import { renderApp } from '../test/render-app'

const fetchMock = vi.fn()

const alice = {
  id: 'user-1',
  email: 'alice@example.com',
  role: 'customer' as const,
}

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})

describe('LoginPage', () => {
  it('signs in, stores the session, and returns to the events page', async () => {
    const user = userEvent.setup()
    fetchMock.mockResolvedValueOnce(jsonResponse({ token: 'token-123', user: alice }))

    renderApp(['/login'])

    await user.type(screen.getByLabelText(/email/i), 'alice@example.com')
    await user.type(screen.getByLabelText(/password/i), 'supersecret123')
    await user.click(screen.getByRole('button', { name: /sign in/i }))

    expect(await screen.findByText('alice@example.com')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/auth/login'),
      expect.objectContaining({ method: 'POST' }),
    )
    expect(localStorage.getItem('event-tickets:session')).toContain('token-123')
  })

  it('shows the API error when credentials are rejected', async () => {
    const user = userEvent.setup()
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: 'Invalid email or password.' }, 401))

    renderApp(['/login'])

    await user.type(screen.getByLabelText(/email/i), 'alice@example.com')
    await user.type(screen.getByLabelText(/password/i), 'wrong-password')
    await user.click(screen.getByRole('button', { name: /sign in/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password.')
    expect(localStorage.getItem('event-tickets:session')).toBeNull()
  })

  it('requires an email and password before submitting', async () => {
    const user = userEvent.setup()
    renderApp(['/login'])

    await user.click(screen.getByRole('button', { name: /sign in/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/email/i)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('RegisterPage', () => {
  it('registers a customer and signs them in', async () => {
    const user = userEvent.setup()
    fetchMock.mockResolvedValueOnce(jsonResponse({ token: 'token-456', user: alice }, 201))

    renderApp(['/register'])

    await user.type(screen.getByLabelText(/email/i), 'alice@example.com')
    await user.type(screen.getByLabelText(/^password/i), 'supersecret123')
    await user.type(screen.getByLabelText(/confirm password/i), 'supersecret123')
    await user.click(screen.getByRole('button', { name: /create account/i }))

    expect(await screen.findByText('alice@example.com')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/auth/register'),
      expect.objectContaining({ method: 'POST' }),
    )
    expect(localStorage.getItem('event-tickets:session')).toContain('token-456')
  })

  it('rejects mismatched passwords without calling the API', async () => {
    const user = userEvent.setup()
    renderApp(['/register'])

    await user.type(screen.getByLabelText(/email/i), 'alice@example.com')
    await user.type(screen.getByLabelText(/^password/i), 'supersecret123')
    await user.type(screen.getByLabelText(/confirm password/i), 'different123')
    await user.click(screen.getByRole('button', { name: /create account/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/passwords do not match/i)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('shows the API error when registration fails', async () => {
    const user = userEvent.setup()
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: 'Email is already registered.' }, 409))

    renderApp(['/register'])

    await user.type(screen.getByLabelText(/email/i), 'alice@example.com')
    await user.type(screen.getByLabelText(/^password/i), 'supersecret123')
    await user.type(screen.getByLabelText(/confirm password/i), 'supersecret123')
    await user.click(screen.getByRole('button', { name: /create account/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Email is already registered.')
  })
})
