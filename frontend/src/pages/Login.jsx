import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { useAuth } from '../auth/authContext'
import ErrorMessage from '../components/ErrorMessage'
import LoadingSpinner from '../components/LoadingSpinner'
import { authError } from '../services/auth'

export default function Login() {
  const { status, error: sessionError, retry, login } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()

  async function submit(event) {
    event.preventDefault()
    if (!username.trim() || !password) {
      setError('Enter your username and password.')
      return
    }
    setError('')
    setBusy(true)
    try {
      await login({ username: username.trim(), password })
      const from = location.state?.from
      const destination = typeof from === 'string'
        && (['/account', '/watchlist', '/subscription', '/admin/users', '/admin/plans'].includes(from)
          || /^\/(movie|tv|person|checkout)\/\d+$/.test(from)
          || /^\/player\/(movie|tv)\/\d+$/.test(from) || /^\/search(?:\?[^#]*)?$/.test(from)) ? from : '/'
      navigate(destination, { replace: true })
    } catch (err) {
      setError(authError(err, 'Unable to sign in. Please try again.'))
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
        <p className="eyebrow">WELCOME BACK</p>
        <h1>Sign in</h1>
        {location.state?.confirmed && <p className="auth-success" role="status">Email confirmed. You can now sign in.</p>}
        {error && <ErrorMessage message={error} />}
        <form className="auth-form" onSubmit={submit}>
          <label htmlFor="login-username">Username</label>
          <input id="login-username" autoComplete="username" maxLength={255} required value={username} onChange={(event) => setUsername(event.target.value)} />
          <label htmlFor="login-password">Password</label>
          <input id="login-password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} />
          <button className="primary-action" type="submit" disabled={busy}>{busy ? 'Signing in...' : 'Sign in'}</button>
        </form>
        <p className="auth-switch">New here? <Link to="/register">Create an account</Link></p>
      </div>
    </section>
  )
}
