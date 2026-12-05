import { Outlet } from 'react-router-dom'
import { useTaskContext } from '../contexts/TaskContext.js'
import { useAuth } from '../contexts/AuthContext.js'
import Header from './Header.jsx'

function Layout() {
  const { error } = useTaskContext()
  const { isAuthenticated, notice, clearNotice } = useAuth()

  return (
    <>
      <Header />
      <main className="page">
        {error && <p className="storage-error" role="alert">{error}</p>}
        {isAuthenticated && notice && (
          <p className={notice.type === 'success' ? 'auth-success' : 'storage-error'} role={notice.type === 'success' ? 'status' : 'alert'}>
            {notice.message} <button className="text-button" type="button" onClick={clearNotice}>Dismiss</button>
          </p>
        )}
        <Outlet />
      </main>
    </>
  )
}

export default Layout
