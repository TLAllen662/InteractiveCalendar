export const CSRF_KEY = 'interactive-calendar:csrf-token'

// React escapes rendered text, so this is defense in depth: drop control and bidi-override
// characters and collapse whitespace before user input is stored or placed in a token.
export function sanitizeText(value, maxLength = 200) {
  return String(value)
    .replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength)
}

// Per-session anti-CSRF token embedded in every form and checked on submit.
let memoryToken = null

export function getCsrfToken() {
  let token = null
  try {
    token = sessionStorage.getItem(CSRF_KEY)
  } catch {
    // Fall through to the in-memory token when storage is unavailable.
  }
  token ??= memoryToken
  if (!token) {
    token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('')
    memoryToken = token
    try {
      sessionStorage.setItem(CSRF_KEY, token)
    } catch {
      // The in-memory copy still protects this page load.
    }
  }
  return token
}

export function rotateCsrfToken() {
  memoryToken = null
  try {
    sessionStorage.removeItem(CSRF_KEY)
  } catch {
    // Nothing to clear.
  }
}

export function isValidCsrfToken(submitted) {
  const expected = getCsrfToken()
  if (typeof submitted !== 'string' || submitted.length !== expected.length) return false
  let diff = 0
  for (let i = 0; i < expected.length; i += 1) diff |= expected.charCodeAt(i) ^ submitted.charCodeAt(i)
  return diff === 0
}

// Reads the hidden field from a submitted form event.
export const csrfFromForm = (form) => new FormData(form).get('csrfToken')
