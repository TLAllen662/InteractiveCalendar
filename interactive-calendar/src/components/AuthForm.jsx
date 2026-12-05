import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext.js'
import CsrfField from './CsrfField.jsx'
import { csrfFromForm, isValidCsrfToken, sanitizeText } from '../utils/security.js'
import { validateEmail, validatePassword } from '../utils/auth.js'

function AuthForm({ mode }) {
  const isRegister = mode === 'register'
  const { isAuthenticated, login, register, notice, clearNotice } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [values, setValues] = useState({ name: '', email: '', password: '', confirm: '' })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const destination = location.state?.from?.pathname ?? '/'

  if (isAuthenticated && !submitting) return <Navigate to={destination} replace />

  const update = (field) => (event) => setValues((current) => ({ ...current, [field]: event.target.value }))

  function validate() {
    const next = {}
    if (isRegister && !sanitizeText(values.name)) next.name = 'Name is required.'
    const emailError = validateEmail(values.email)
    if (emailError) next.email = emailError
    // Login only needs a non-empty password; strength rules apply at registration.
    const passwordError = isRegister ? validatePassword(values.password) : (values.password ? '' : 'Password is required.')
    if (passwordError) next.password = passwordError
    if (isRegister && values.confirm !== values.password) next.confirm = 'Passwords do not match.'
    return next
  }

  async function handleSubmit(event) {
    event.preventDefault()
    clearNotice()
    setFormError('')
    if (!isValidCsrfToken(csrfFromForm(event.currentTarget))) {
      setFormError('Security check failed. Please reload the page and try again.')
      return
    }
    const next = validate()
    setErrors(next)
    if (Object.keys(next).length > 0) return
    setSubmitting(true)
    try {
      await (isRegister ? register({ ...values, name: sanitizeText(values.name, 100) }) : login(values))
      navigate(destination, { replace: true })
    } catch (error) {
      setFormError(error.message)
      setSubmitting(false)
    }
  }

  const field = (id, label, type, autoComplete) => (
    <div className="auth-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id} type={type} autoComplete={autoComplete} value={values[id]} onChange={update(id)}
        aria-invalid={errors[id] ? 'true' : undefined} aria-describedby={errors[id] ? `${id}-error` : undefined}
      />
      {errors[id] && <p className="field-error" id={`${id}-error`}>{errors[id]}</p>}
    </div>
  )

  const bannerMessage = formError || notice?.message
  const bannerType = formError ? 'error' : notice?.type

  return (
    <section className="card auth-card">
      <h1>{isRegister ? 'Create account' : 'Sign in'}</h1>
      {bannerMessage && (
        <p className={bannerType === 'success' ? 'auth-success' : 'storage-error'} role={bannerType === 'success' ? 'status' : 'alert'}>
          {bannerMessage}
        </p>
      )}
      <form className="task-form" onSubmit={handleSubmit} noValidate>
        <CsrfField />
        {isRegister && field('name', 'Name', 'text', 'name')}
        {field('email', 'Email', 'email', 'email')}
        {field('password', 'Password', 'password', isRegister ? 'new-password' : 'current-password')}
        {isRegister && field('confirm', 'Confirm password', 'password', 'new-password')}
        <div className="form-actions">
          <button className="button button-primary" type="submit" disabled={submitting}>
            {submitting ? 'Please wait…' : isRegister ? 'Register' : 'Sign in'}
          </button>
        </div>
      </form>
      <p>
        {isRegister ? 'Already have an account? ' : 'Need an account? '}
        <Link to={isRegister ? '/login' : '/register'} onClick={clearNotice}>{isRegister ? 'Sign in' : 'Register'}</Link>
      </p>
    </section>
  )
}

export default AuthForm
