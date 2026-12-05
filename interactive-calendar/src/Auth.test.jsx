import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from './App.jsx'
import { TOKEN_KEY, createToken, decodeToken, verifyToken } from './utils/auth.js'

const renderApp = (path = '/') => render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>)

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

async function register(user) {
  await user.type(screen.getByLabelText('Name'), 'Ada')
  await user.type(screen.getByLabelText('Email'), 'ada@example.com')
  await user.type(screen.getByLabelText('Password'), 'password1')
  await user.type(screen.getByLabelText('Confirm password'), 'password1')
  await user.click(screen.getByRole('button', { name: 'Register' }))
}

describe('authentication', () => {
  it('redirects unauthenticated users to login', () => {
    renderApp('/courses')
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeTruthy()
  })

  it('validates registration fields', async () => {
    const user = userEvent.setup()
    renderApp('/register')
    await user.type(screen.getByLabelText('Email'), 'nope')
    await user.type(screen.getByLabelText('Password'), 'short')
    await user.click(screen.getByRole('button', { name: 'Register' }))
    expect(screen.getByText('Name is required.')).toBeTruthy()
    expect(screen.getByText('Enter a valid email address.')).toBeTruthy()
    expect(screen.getByText('Password must be at least 8 characters.')).toBeTruthy()
    expect(screen.getByText('Passwords do not match.')).toBeTruthy()
  })

  it('registers, stores a token, logs out and rejects bad credentials', async () => {
    const user = userEvent.setup()
    renderApp('/register')
    await register(user)
    expect(await screen.findByText(/Welcome, Ada/)).toBeTruthy()
    expect(sessionStorage.getItem(TOKEN_KEY)).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Log out' }))
    expect(sessionStorage.getItem(TOKEN_KEY)).toBeNull()
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeTruthy()

    await user.type(screen.getByLabelText('Email'), 'ada@example.com')
    await user.type(screen.getByLabelText('Password'), 'wrongpass1')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByText('Invalid email or password.')).toBeTruthy()

    await user.clear(screen.getByLabelText('Password'))
    await user.type(screen.getByLabelText('Password'), 'password1')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Log out' })).toBeTruthy())
  })

  it('rejects expired and tampered tokens', async () => {
    const user = { id: '1', email: 'a@b.co', name: 'A' }
    const old = await createToken(user, Date.now() - 2 * 3600 * 1000)
    expect(decodeToken(old)).toBeNull()
    const token = await createToken(user)
    expect(await verifyToken(token)).toBeTruthy()
    expect(await verifyToken(`${token}x`)).toBeNull()

    sessionStorage.setItem(TOKEN_KEY, old)
    renderApp('/')
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeTruthy()
    expect(sessionStorage.getItem(TOKEN_KEY)).toBeNull()
  })
})

describe('security', () => {
  it('sanitizes input and rejects forms with a bad CSRF token', async () => {
    const { sanitizeText, isValidCsrfToken, getCsrfToken } = await import('./utils/security.js')
    expect(sanitizeText('  a\u0000b\u202e  <i>c</i>\n d ')).toBe('a b <i>c</i> d')
    expect(isValidCsrfToken(getCsrfToken())).toBe(true)
    expect(isValidCsrfToken('forged')).toBe(false)

    const user = userEvent.setup()
    renderApp('/login')
    const hidden = document.querySelector('input[name="csrfToken"]')
    expect(hidden.value).toBe(getCsrfToken())
    await user.type(screen.getByLabelText('Email'), 'a@b.co')
    await user.type(screen.getByLabelText('Password'), 'password1')
    hidden.value = 'forged'
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(screen.getByText(/Security check failed/)).toBeTruthy()
  })
})
