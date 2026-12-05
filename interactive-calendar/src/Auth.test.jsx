import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from './App.jsx'
import { useAuth } from './contexts/AuthContext.js'
import AuthProvider from './contexts/AuthProvider.jsx'
import {
  TOKEN_TTL_SECONDS, USERS_KEY, SECRET_KEY, TOKEN_KEY, createToken, decodeToken, loginUser, registerUser,
  validateEmail, validatePassword, verifyToken,
} from './utils/auth.js'
import { CSRF_KEY, rotateCsrfToken, sanitizeText } from './utils/security.js'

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

const testUser = { id: '1', email: 'a@b.co', name: 'A' }

async function signIn(name = 'Test User') {
  sessionStorage.setItem(TOKEN_KEY, await createToken({ ...testUser, name }))
}

describe('validation helpers', () => {
  it('validates emails and passwords', () => {
    expect(validateEmail('')).toBe('Email is required.')
    expect(validateEmail('a@b')).toBe('Enter a valid email address.')
    expect(validateEmail(' a@b.co ')).toBe('')
    expect(validatePassword('')).toBe('Password is required.')
    expect(validatePassword('short1')).toMatch(/at least 8/)
    expect(validatePassword('allletters')).toMatch(/letter and a number/)
    expect(validatePassword('12345678')).toMatch(/letter and a number/)
    expect(validatePassword('goodpass1')).toBe('')
  })

  it('sanitizes text and rotates CSRF tokens', () => {
    expect(sanitizeText('x'.repeat(300)).length).toBe(200)
    expect(sanitizeText('a\tb\u2066c')).toBe('a b c')
    sessionStorage.setItem(CSRF_KEY, 'old')
    rotateCsrfToken()
    expect(sessionStorage.getItem(CSRF_KEY)).toBeNull()
  })
})

describe('auth utilities', () => {
  it('hashes passwords, normalizes emails and rejects duplicates', async () => {
    const user = await registerUser({ name: ' Ada\u0000 ', email: 'Ada@Example.com ', password: 'password1' })
    expect(user.email).toBe('ada@example.com')
    expect(user.name).toBe('Ada')
    expect(localStorage.getItem(USERS_KEY)).not.toContain('password1')
    await expect(registerUser({ name: 'x', email: 'ada@example.com', password: 'password1' })).rejects.toThrow('already exists')
    await expect(loginUser({ email: 'ADA@example.com', password: 'password1' })).resolves.toMatchObject({ id: user.id })
    await expect(loginUser({ email: 'ada@example.com', password: 'nope' })).rejects.toThrow('Invalid email or password.')
    await expect(loginUser({ email: 'ghost@example.com', password: 'password1' })).rejects.toThrow('Invalid email or password.')
  })

  it('treats corrupted user storage as empty', async () => {
    localStorage.setItem(USERS_KEY, '{bad')
    await expect(loginUser({ email: 'a@b.co', password: 'password1' })).rejects.toThrow('Invalid')
    localStorage.setItem(USERS_KEY, '{"a":1}')
    await expect(registerUser({ name: 'A', email: 'a@b.co', password: 'password1' })).resolves.toBeTruthy()
  })

  it('issues tokens with the expected claims and rejects malformed ones', async () => {
    const claims = decodeToken(await createToken(testUser))
    expect(claims).toMatchObject({ sub: '1', email: 'a@b.co', name: 'A' })
    expect(claims.exp - claims.iat).toBe(TOKEN_TTL_SECONDS)
    expect(decodeToken('garbage')).toBeNull()
    expect(decodeToken('')).toBeNull()
    const [, payload, signature] = (await createToken(testUser)).split('.')
    const none = btoa(JSON.stringify({ alg: 'none', typ: 'JWT' })).replace(/=+$/, '')
    expect(decodeToken(`${none}.${payload}.${signature}`)).toBeNull()
  })

  it('rejects tokens signed with a different secret', async () => {
    const token = await createToken(testUser)
    localStorage.setItem(SECRET_KEY, 'another-secret')
    expect(await verifyToken(token)).toBeNull()
    expect(await verifyToken('a.b')).toBeNull()
  })
})

describe('AuthProvider and protected routes', () => {
  it('throws when useAuth is used outside the provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    function Bad() { useAuth(); return null }
    expect(() => render(<Bad />)).toThrow('within AuthProvider')
  })

  it('returns users to the page they requested after login', async () => {
    const user = userEvent.setup()
    await registerUser({ name: 'Ada', email: 'ada@example.com', password: 'password1' })
    renderApp('/assignments')
    await user.type(screen.getByLabelText('Email'), 'ada@example.com')
    await user.type(screen.getByLabelText('Password'), 'password1')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('button', { name: 'Log out' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Sign in' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Assignments' }).getAttribute('aria-current')).toBe('page')
  })

  it('keeps authenticated users away from login and register pages', async () => {
    await signIn()
    renderApp('/login')
    expect(screen.queryByRole('heading', { name: 'Sign in' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Log out' })).toBeTruthy()
  })

  it('shows the user name and hides navigation when signed out', async () => {
    await signIn('Grace')
    const view = renderApp('/')
    expect(screen.getByText('Grace')).toBeTruthy()
    view.unmount()
    sessionStorage.clear()
    renderApp('/login')
    expect(screen.queryByRole('navigation')).toBeNull()
  })

  it('signs out when a stored token has a bad signature', async () => {
    await signIn()
    localStorage.setItem(SECRET_KEY, 'rotated-secret')
    renderApp('/')
    expect(await screen.findByText(/session is invalid/)).toBeTruthy()
    expect(sessionStorage.getItem(TOKEN_KEY)).toBeNull()
  })

  it('signs out automatically when the token expires', async () => {
    sessionStorage.setItem(TOKEN_KEY, await createToken(testUser, Date.now() - TOKEN_TTL_SECONDS * 1000 + 1500))
    renderApp('/')
    expect(screen.getByRole('button', { name: 'Log out' })).toBeTruthy()
    expect(await screen.findByText(/session has expired/, {}, { timeout: 4000 })).toBeTruthy()
    expect(sessionStorage.getItem(TOKEN_KEY)).toBeNull()
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeTruthy()
  })

  it('shows and dismisses the sign-out notice, and links between forms', async () => {
    const user = userEvent.setup()
    await signIn()
    renderApp('/')
    await user.click(screen.getByRole('button', { name: 'Log out' }))
    expect(await screen.findByText('You have been signed out.')).toBeTruthy()
    await user.click(screen.getByRole('link', { name: 'Register' }))
    expect(screen.getByRole('heading', { name: 'Create account' })).toBeTruthy()
    expect(screen.queryByText('You have been signed out.')).toBeNull()
    await user.click(screen.getByRole('link', { name: 'Sign in' }))
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeTruthy()
  })

  it('dismisses the welcome notice', async () => {
    const user = userEvent.setup()
    renderApp('/register')
    await register(user)
    await screen.findByText(/Welcome, Ada/)
    await user.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByText(/Welcome, Ada/)).toBeNull()
  })

  it('reports duplicate registration and validates login fields', async () => {
    const user = userEvent.setup()
    await registerUser({ name: 'Ada', email: 'ada@example.com', password: 'password1' })
    const view = renderApp('/register')
    await register(user)
    expect(await screen.findByText('An account with this email already exists.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Register' }).disabled).toBe(false)
    view.unmount()

    renderApp('/login')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(screen.getByText('Email is required.')).toBeTruthy()
    expect(screen.getByText('Password is required.')).toBeTruthy()
  })

  it('provides context to consumers rendered directly under AuthProvider', async () => {
    await signIn('Direct')
    function Show() { const { user, isAuthenticated } = useAuth(); return <p>{isAuthenticated ? user.name : 'none'}</p> }
    render(<AuthProvider><Show /></AuthProvider>)
    expect(screen.getByText('Direct')).toBeTruthy()
  })
})

describe('task form security', () => {
  it('sanitizes saved task titles and rejects forged CSRF tokens', async () => {
    const user = userEvent.setup()
    await signIn()
    renderApp('/')
    await user.type(screen.getByLabelText('Task'), 'Read  chapter\u202e 1')
    await user.click(screen.getByRole('button', { name: 'Add task' }))
    expect(await screen.findByText('Read chapter 1')).toBeTruthy()

    document.querySelector('input[name="csrfToken"]').value = 'forged'
    await user.type(screen.getByLabelText('Task'), 'Blocked')
    document.querySelector('input[name="csrfToken"]').value = 'forged'
    await user.click(screen.getByRole('button', { name: 'Add task' }))
    expect(screen.getByRole('alert').textContent).toMatch(/Security check failed/)
    expect(screen.queryByText('Blocked', { selector: 'span' })).toBeNull()
  })
})
