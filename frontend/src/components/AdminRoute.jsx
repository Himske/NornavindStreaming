import { Link, Outlet } from 'react-router'
import { useAuth } from '../auth/authContext'

export default function AdminRoute() {
  const { user } = useAuth()
  if (!user?.is_admin) {
    return <section className="auth-page"><div className="auth-panel">
      <h1>Admin access required</h1>
      <p>Only administrators can access this page.</p>
      <Link to="/">Back to home</Link>
    </div></section>
  }
  return <Outlet />
}
