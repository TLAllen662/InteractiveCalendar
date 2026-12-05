import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AuthContext } from './AuthContext.js'
import { rotateCsrfToken } from '../utils/security.js'
import {
  clearToken, createToken, decodeToken, getStoredToken, loginUser, registerUser, storeToken, verifyToken,
} from '../utils/auth.js'

const toUser = (claims) => ({ id: claims.sub, email: claims.email, name: claims.name })

function readInitialSession() {
  const token = getStoredToken()
  const claims = token && decodeToken(token)
  if (token && !claims) clearToken()
  return claims ? { token, claims } : null
}

function AuthProvider({ children }) {
  const [session, setSession] = useState(readInitialSession)
  const [notice, setNotice] = useState(null)
  const initialToken = useRef(session?.token)

  const endSession = useCallback((message) => {
    clearToken()
    rotateCsrfToken()
    setSession(null)
    if (message) setNotice({ type: 'error', message })
  }, [])

  const startSession = useCallback(async (user) => {
    const token = await createToken(user)
    storeToken(token)
    rotateCsrfToken()
    setSession({ token, claims: decodeToken(token) })
  }, [])

  // Reject tampered tokens found in storage on first load.
  useEffect(() => {
    const token = initialToken.current
    if (!token) return
    verifyToken(token).then((claims) => {
      if (!claims) endSession('Your session is invalid. Please sign in again.')
    })
  }, [endSession])

  // Log out automatically when the token expires.
  const expiresAt = session?.claims.exp
  useEffect(() => {
    if (!expiresAt) return undefined
    const timer = setTimeout(
      () => endSession('Your session has expired. Please sign in again.'),
      Math.max(0, expiresAt * 1000 - Date.now()),
    )
    return () => clearTimeout(timer)
  }, [expiresAt, endSession])

  const register = useCallback(async (details) => {
    const user = await registerUser(details)
    await startSession(user)
    setNotice({ type: 'success', message: `Welcome, ${user.name}! Your account has been created.` })
  }, [startSession])

  const login = useCallback(async (credentials) => {
    const user = await loginUser(credentials)
    await startSession(user)
    setNotice({ type: 'success', message: `Welcome back, ${user.name}!` })
  }, [startSession])

  const logout = useCallback(() => {
    endSession()
    setNotice({ type: 'success', message: 'You have been signed out.' })
  }, [endSession])

  const clearNotice = useCallback(() => setNotice(null), [])

  const value = useMemo(() => ({
    user: session ? toUser(session.claims) : null,
    isAuthenticated: session !== null,
    notice, register, login, logout, clearNotice,
  }), [session, notice, register, login, logout, clearNotice])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export default AuthProvider
