import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import { useAuth } from '../auth/authContext'
import ErrorMessage from '../components/ErrorMessage'
import LoadingSpinner from '../components/LoadingSpinner'
import { authError, confirmEmail, registerRequest } from '../services/auth'

export default function Register() {
  const { status, error: sessionError, retry } = useAuth()
  const [fields, setFields] = useState({ username: '', email: '', password: '', confirmPassword: '' })
  const [confirmation, setConfirmation] = useState(null)
  const [registered, setRegistered] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()

  function update(event) {
    setFields((current) => ({ ...current, [event.target.name]: event.target.value }))
  }

  async function submit(event) {
    event.preventDefault()
    if (!fields.username.trim() || !fields.email.trim() || !fields.password) {
      setError('Complete all fields.')
      return
    }
    if (fields.password !== fields.confirmPassword) {
      setError('Passwords do not match.')
      return
    }
    setError('')
    setBusy(true)
    try {
      const data = await registerRequest({
        username: fields.username.trim(),
        email: fields.email.trim(),
        password: fields.password,
      })
      setFields({ username: '', email: '', password: '', confirmPassword: '' })
      setRegistered(true)
      if (typeof data?.confirmation_token === 'string' && data.confirmation_token
        && Number.isInteger(data.user?.id) && data.user.id > 0) {
        setConfirmation({ userId: data.user.id, token: data.confirmation_token })
      }
    } catch (err) {
      setError(authError(err, 'Unable to register. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  async function confirm() {
    setError('')
    setBusy(true)
    try {
      await confirmEmail(confirmation.userId, confirmation.token)
      navigate('/login', { replace: true, state: { confirmed: true } })
    } catch (err) {
      setError(authError(err, 'Unable to confirm your email. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  if (status === 'loading') return <div className="auth-page"><LoadingSpinner label="Checking your session..." /></div>
  if (status === 'error') return <div className="auth-page"><ErrorMessage message={sessionError} onRetry={retry} /></div>
  if (status === 'authenticated') return <Navigate to="/" replace />

  return (
    <section className="auth-page">
      <div className="auth-panel">
        <p className="eyebrow">JOIN NORNAVIND</p>
        <h1>{registered ? 'Confirm your email' : 'Create an account'}</h1>
        {error && <ErrorMessage message={error} />}
        {registered ? (
          confirmation ? (
            <>
              <p>This development environment simulates email delivery. Confirm your email to activate your account.</p>
              <button className="primary-action" type="button" onClick={confirm} disabled={busy}>
                {busy ? 'Confirming...' : 'Simulate email confirmation'}
              </button>
              <p className="auth-note">Confirm now; this temporary confirmation is lost if you leave this page.</p>
            </>
          ) : (
            <p role="status">Your account was created, but email confirmation is unavailable. An administrator must enable the development confirmation service before registration.</p>
          )
        ) : (
          <form className="auth-form" onSubmit={submit}>
            <label htmlFor="register-username">Username</label>
            <input id="register-username" name="username" autoComplete="username" maxLength={255} required value={fields.username} onChange={update} />
            <label htmlFor="register-email">Email</label>
            <input id="register-email" name="email" type="email" autoComplete="email" maxLength={255} required value={fields.email} onChange={update} />
            <label htmlFor="register-password">Password</label>
            <input id="register-password" name="password" type="password" autoComplete="new-password" required value={fields.password} onChange={update} />
            <label htmlFor="register-confirm">Confirm password</label>
            <input id="register-confirm" name="confirmPassword" type="password" autoComplete="new-password" required value={fields.confirmPassword} onChange={update} />
            <button className="primary-action" type="submit" disabled={busy}>{busy ? 'Creating account...' : 'Create account'}</button>
          </form>
        )}
        <p className="auth-switch">Already have an account? <Link to="/login">Sign in</Link></p>
      </div>
    </section>
  )
}
