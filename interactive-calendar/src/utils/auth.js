// Client-only auth: there is no backend, so accounts and the JWT signing key live in the browser.
// Replace the "server" functions (registerUser/loginUser) with API calls when a backend exists.
import { sanitizeText } from './security.js'

export const USERS_KEY = 'interactive-calendar:users'
export const SECRET_KEY = 'interactive-calendar:jwt-secret'
export const TOKEN_KEY = 'interactive-calendar:auth-token'
export const TOKEN_TTL_SECONDS = 60 * 60
const PBKDF2_ITERATIONS = 100000
const encoder = new TextEncoder()

const toBase64Url = (bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

const fromBase64Url = (value) => {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/')
  return Uint8Array.from(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')), (c) => c.charCodeAt(0))
}

const encodeJson = (value) => toBase64Url(encoder.encode(JSON.stringify(value)))
const decodeJson = (value) => JSON.parse(new TextDecoder().decode(fromBase64Url(value)))

export const normalizeEmail = (email) => email.trim().toLowerCase()

export function validateEmail(email) {
  if (!email.trim()) return 'Email is required.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return 'Enter a valid email address.'
  return ''
}

export function validatePassword(password) {
  if (!password) return 'Password is required.'
  if (password.length < 8) return 'Password must be at least 8 characters.'
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return 'Password must include a letter and a number.'
  return ''
}

function getSecret() {
  let secret = localStorage.getItem(SECRET_KEY)
  if (!secret) {
    secret = toBase64Url(crypto.getRandomValues(new Uint8Array(32)))
    localStorage.setItem(SECRET_KEY, secret)
  }
  return secret
}

const importKey = () =>
  crypto.subtle.importKey('raw', encoder.encode(getSecret()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])

export async function createToken(user, now = Date.now()) {
  const iat = Math.floor(now / 1000)
  const unsigned = `${encodeJson({ alg: 'HS256', typ: 'JWT' })}.${encodeJson({
    sub: user.id, email: user.email, name: user.name, iat, exp: iat + TOKEN_TTL_SECONDS,
  })}`
  const signature = await crypto.subtle.sign('HMAC', await importKey(), encoder.encode(unsigned))
  return `${unsigned}.${toBase64Url(signature)}`
}

// Decodes without verifying the signature; returns null when malformed or expired.
export function decodeToken(token, now = Date.now()) {
  try {
    const [header, payload] = token.split('.')
    if (decodeJson(header).alg !== 'HS256') return null
    const claims = decodeJson(payload)
    if (typeof claims.exp !== 'number' || claims.exp * 1000 <= now) return null
    return claims
  } catch {
    return null
  }
}

export async function verifyToken(token, now = Date.now()) {
  const claims = decodeToken(token, now)
  if (!claims) return null
  try {
    const [header, payload, signature] = token.split('.')
    const valid = await crypto.subtle.verify(
      'HMAC', await importKey(), fromBase64Url(signature), encoder.encode(`${header}.${payload}`),
    )
    return valid ? claims : null
  } catch {
    return null
  }
}

// sessionStorage keeps the token out of long-lived storage; it is cleared when the tab closes.
export const getStoredToken = () => sessionStorage.getItem(TOKEN_KEY)
export const storeToken = (token) => sessionStorage.setItem(TOKEN_KEY, token)
export const clearToken = () => sessionStorage.removeItem(TOKEN_KEY)

function readUsers() {
  try {
    const users = JSON.parse(localStorage.getItem(USERS_KEY) ?? '[]')
    return Array.isArray(users) ? users : []
  } catch {
    return []
  }
}

async function hashPassword(password, salt) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' }, key, 256,
  )
  return toBase64Url(bits)
}

export async function registerUser({ name, email, password }) {
  const normalized = normalizeEmail(email)
  const users = readUsers()
  if (users.some((user) => user.email === normalized)) throw new Error('An account with this email already exists.')
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const user = {
    id: crypto.randomUUID(), name: sanitizeText(name, 100), email: normalized,
    salt: toBase64Url(salt), passwordHash: await hashPassword(password, salt),
  }
  localStorage.setItem(USERS_KEY, JSON.stringify([...users, user]))
  return user
}

export async function loginUser({ email, password }) {
  const user = readUsers().find((candidate) => candidate.email === normalizeEmail(email))
  const salt = user ? fromBase64Url(user.salt) : new Uint8Array(16)
  const hash = await hashPassword(password, salt)
  if (!user || hash !== user.passwordHash) throw new Error('Invalid email or password.')
  return user
}
