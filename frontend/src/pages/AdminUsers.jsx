import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../auth/authContext'
import ErrorMessage from '../components/ErrorMessage'
import LoadingSpinner from '../components/LoadingSpinner'
import Pagination from '../components/Pagination'
import { getAdminUsers, grantAdmin, USERS_PER_PAGE } from '../services/admin'
import { requestError } from '../services/subscription'

export default function AdminUsers() {
  const { token } = useAuth()
  const [offset, setOffset] = useState(0)
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState({ loading: true, users: [], total: 0, error: '' })
  const [busy, setBusy] = useState(null)
  const [mutationError, setMutationError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    getAdminUsers(token, offset, controller.signal)
      .then(({ users, total }) => {
        if (!controller.signal.aborted) setState({ loading: false, users, total, error: '' })
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setState({ loading: false, users: [], total: 0, error: requestError(error, 'Unable to load users. Please try again.') })
        }
      })
    return () => controller.abort()
  }, [token, offset, attempt])

  function loadPage(page) {
    setState((current) => ({ ...current, loading: true, users: [], error: '' }))
    setMutationError('')
    setOffset((page - 1) * USERS_PER_PAGE)
  }

  async function promote(user) {
    setBusy(user.id)
    setMutationError('')
    try {
      await grantAdmin(token, user.id)
      setState((current) => ({
        ...current, users: current.users.map((item) => item.id === user.id ? { ...item, is_admin: true } : item),
      }))
    } catch (error) {
      setMutationError(requestError(error, `Unable to grant admin access to ${user.username}. Please try again.`))
    } finally {
      setBusy(null)
    }
  }

  return (
    <section className="admin-page">
      <p className="eyebrow">ADMINISTRATION</p>
      <h1>Manage users</h1>
      <nav className="admin-nav" aria-label="Administration"><Link to="/admin/plans">Edit subscription plans</Link></nav>
      {state.loading ? <LoadingSpinner label="Loading users..." />
        : state.error ? <ErrorMessage message={state.error} onRetry={() => {
          setState((current) => ({ ...current, loading: true, error: '' }))
          setAttempt((value) => value + 1)
        }} />
          : <>
            {mutationError && <ErrorMessage message={mutationError} />}
            {state.users.length === 0 ? <p>No users on this page.</p> : (
              <ul className="admin-user-list">
                {state.users.map((user) => (
                  <li key={user.id}>
                    <div><strong>{user.username}</strong><p>{user.email}</p>
                      <p>{user.email_confirmed ? 'Email confirmed' : 'Email not confirmed'}</p></div>
                    {user.is_admin ? <span>Admin</span> : (
                      <button className="watchlist-button" type="button" disabled={busy !== null}
                        onClick={() => promote(user)} aria-label={`Grant admin to ${user.username}`}>
                        {busy === user.id ? 'Granting...' : 'Grant admin'}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <Pagination page={Math.floor(offset / USERS_PER_PAGE) + 1}
              totalPages={Math.max(1, Math.ceil(state.total / USERS_PER_PAGE))}
              onPageChange={loadPage} disabled={busy !== null} label="User pages" className="admin-pagination" />
          </>}
    </section>
  )
}
