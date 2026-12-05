import { Link } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext.js'
import Navigation from './Navigation.jsx'

function Header() {
  const { user, isAuthenticated, logout } = useAuth()

  return (
    <header className="site-header">
      <div className="header-content">
        <Link className="brand" to="/">Interactive Calendar</Link>
        {isAuthenticated && (
          <>
            <Navigation />
            <div className="user-menu">
              <span>{user.name}</span>
              <button className="button button-secondary" type="button" onClick={logout}>Log out</button>
            </div>
          </>
        )}
      </div>
    </header>
  )
}

export default Header
