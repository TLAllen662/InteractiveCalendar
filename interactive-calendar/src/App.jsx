import { Route, Routes } from 'react-router-dom'
import Layout from './components/Layout.jsx'
import TaskProvider from './contexts/TaskProvider.jsx'
import CalendarPage from './pages/CalendarPage.jsx'
import CoursesPage from './pages/CoursesPage.jsx'
import AssignmentsPage from './pages/AssignmentsPage.jsx'
import SettingsPage from './pages/SettingsPage.jsx'
import NotFoundPage from './pages/NotFoundPage.jsx'
import AuthProvider from './contexts/AuthProvider.jsx'
import ProtectedRoute from './components/ProtectedRoute.jsx'
import LoginPage from './pages/LoginPage.jsx'
import RegisterPage from './pages/RegisterPage.jsx'
import './App.css'

function App() {
  return (
    <AuthProvider>
      <TaskProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route path="login" element={<LoginPage />} />
            <Route path="register" element={<RegisterPage />} />
            <Route element={<ProtectedRoute />}>
              <Route index element={<CalendarPage />} />
              <Route path="courses" element={<CoursesPage />} />
              <Route path="assignments" element={<AssignmentsPage />} />
              <Route path="settings" element={<SettingsPage />} />
            </Route>
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </TaskProvider>
    </AuthProvider>
  )
}

export default App
