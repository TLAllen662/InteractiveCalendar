import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from './App.jsx'
import TaskProvider from './contexts/TaskProvider.jsx'
import { useTaskContext } from './contexts/TaskContext.js'
import CalendarPage from './pages/CalendarPage.jsx'
import { formatDate } from './utils/dates.js'
import { createToken, storeToken } from './utils/auth.js'
import { TASKS_KEY } from './utils/taskStorage.js'

function renderApp(path = '/') {
  return render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>)
}

beforeEach(async () => {
  localStorage.clear()
  sessionStorage.clear()
  storeToken(await createToken({ id: 'u1', email: 'a@b.co', name: 'Test User' }))
})

describe('shared task context', () => {
  it('updates independent consumers without mutating previous task state', async () => {
    localStorage.setItem(TASKS_KEY, JSON.stringify([
      { id: 'one', title: 'Study', date: formatDate(new Date()), completed: false },
    ]))
    let previousTasks

    function Summary() {
      const { tasks } = useTaskContext()
      return (
        <>
          <button type="button" onClick={() => { previousTasks = tasks }}>Capture tasks</button>
          <p>{tasks[0].completed ? 'Task complete' : 'Task incomplete'}</p>
        </>
      )
    }

    const user = userEvent.setup()
    render(<TaskProvider><CalendarPage /><Summary /></TaskProvider>)
    expect(screen.getByText('Task incomplete')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Capture tasks' }))
    await user.click(screen.getByLabelText('Study'))
    expect(screen.getByText('Task complete')).toBeTruthy()
    expect(previousTasks[0].completed).toBe(false)
    expect(JSON.parse(localStorage.getItem(TASKS_KEY))[0].completed).toBe(true)
  })
})

describe('calendar tasks', () => {
  it('rejects whitespace-only tasks and accepts a valid task afterward', async () => {
    const user = userEvent.setup()
    renderApp()
    const title = screen.getByLabelText('Task')
    await user.type(title, '   ')
    await user.click(screen.getByRole('button', { name: 'Add task' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a task and a valid date.')
    expect(localStorage.getItem(TASKS_KEY)).toBeNull()

    await user.clear(title)
    await user.type(title, 'Study group')
    await user.click(screen.getByRole('button', { name: 'Add task' }))
    expect(screen.getByRole('checkbox', { name: 'Study group' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('creates, completes, edits, persists, and deletes a task', async () => {
    const user = userEvent.setup()
    const view = renderApp()
    await user.type(screen.getByLabelText('Task'), 'Biology reading')
    await user.click(screen.getByRole('button', { name: 'Add task' }))

    expect(screen.getByLabelText('Biology reading').checked).toBe(false)
    await user.click(screen.getByLabelText('Biology reading'))
    expect(screen.getByLabelText('Biology reading').checked).toBe(true)

    await user.click(screen.getByRole('button', { name: 'Edit Biology reading' }))
    await user.clear(screen.getByLabelText('Task'))
    await user.type(screen.getByLabelText('Task'), 'Biology notes')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(screen.getByLabelText('Biology notes').checked).toBe(true)

    view.unmount()
    renderApp()
    expect(screen.getByLabelText('Biology notes').checked).toBe(true)

    vi.spyOn(window, 'confirm').mockReturnValue(true)
    await user.click(screen.getByRole('button', { name: 'Delete Biology notes' }))
    expect(screen.getByText('No tasks for this day yet.')).toBeTruthy()
    expect(JSON.parse(localStorage.getItem(TASKS_KEY))).toEqual([])
  })

  it('navigates months and associates tasks with their selected date', async () => {
    const user = userEvent.setup()
    renderApp()
    await user.click(screen.getByRole('button', { name: 'Next month' }))
    await user.type(screen.getByLabelText('Task'), 'Upcoming exam')
    await user.click(screen.getByRole('button', { name: 'Add task' }))
    expect(screen.getByLabelText('Upcoming exam')).toBeTruthy()
    const task = JSON.parse(localStorage.getItem(TASKS_KEY))[0]
    expect(screen.getByLabelText('Date').value).toBe(task.date)

    await user.click(screen.getByRole('button', { name: 'Today' }))
    expect(screen.queryByLabelText('Upcoming exam')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Next month' }))
    expect(screen.getByLabelText('Upcoming exam')).toBeTruthy()
  })

  it('moves an edited task to its new date and respects a canceled deletion', async () => {
    const user = userEvent.setup()
    renderApp()
    await user.type(screen.getByLabelText('Task'), 'Lab report')
    await user.click(screen.getByRole('button', { name: 'Add task' }))
    await user.click(screen.getByRole('button', { name: 'Edit Lab report' }))
    await user.clear(screen.getByLabelText('Date'))
    await user.type(screen.getByLabelText('Date'), '2024-02-29')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    const month = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(new Date(2024, 1, 1))
    expect(screen.getByText(month)).toBeTruthy()
    expect(screen.getByLabelText('Lab report')).toBeTruthy()
    expect(JSON.parse(localStorage.getItem(TASKS_KEY))[0].date).toBe('2024-02-29')

    vi.spyOn(window, 'confirm').mockReturnValue(false)
    await user.click(screen.getByRole('button', { name: 'Delete Lab report' }))
    expect(screen.getByLabelText('Lab report')).toBeTruthy()
  })

  it('protects invalid saved data and reports failed writes', async () => {
    localStorage.setItem(TASKS_KEY, '{bad data')
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const view = renderApp()
    expect(screen.getByRole('alert').textContent).toContain('Editing is disabled')
    expect(screen.queryByRole('button', { name: 'Add task' })).toBeNull()
    expect(localStorage.getItem(TASKS_KEY)).toBe('{bad data')
    view.unmount()

    localStorage.clear()
    storeToken(await createToken({ id: 'u1', email: 'a@b.co', name: 'Test User' }))
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Storage full') })
    const user = userEvent.setup()
    renderApp()
    await user.type(screen.getByLabelText('Task'), 'Unsaved task')
    await user.click(screen.getByRole('button', { name: 'Add task' }))
    expect(screen.getByRole('alert').textContent).toContain('could not be saved')
    expect(screen.getByLabelText('Unsaved task')).toBeTruthy()
    expect(consoleError).toHaveBeenCalled()
  })

  it('shows a not-found page for unknown routes', () => {
    renderApp('/unknown')
    expect(within(screen.getByRole('main')).getByRole('heading', { name: 'Page not found' })).toBeTruthy()
  })
})

describe('routing', () => {
  it.each([
    ['/', 'Your calendar', 'Calendar'],
    ['/courses', 'Courses', 'Courses'],
    ['/assignments', 'Assignments', 'Assignments'],
    ['/settings', 'Settings', 'Settings'],
  ])('renders %s directly and marks its navigation link active', (path, heading, link) => {
    renderApp(path)
    expect(within(screen.getByRole('main')).getByRole('heading', { name: heading })).toBeTruthy()
    expect(within(screen.getByRole('navigation')).getByRole('link', { name: link }).getAttribute('aria-current')).toBe('page')
  })

  it('navigates between all views and returns home from an unknown URL', async () => {
    const user = userEvent.setup()
    const view = renderApp()
    const nav = within(screen.getByRole('navigation'))
    for (const name of ['Courses', 'Assignments', 'Settings', 'Calendar']) {
      await user.click(nav.getByRole('link', { name }))
      const heading = name === 'Calendar' ? 'Your calendar' : name
      expect(within(screen.getByRole('main')).getByRole('heading', { name: heading })).toBeTruthy()
      expect(nav.getByRole('link', { name }).getAttribute('aria-current')).toBe('page')
    }

    view.unmount()
    renderApp('/unknown')
    await user.click(screen.getByRole('link', { name: 'Return home' }))
    expect(screen.getByRole('heading', { name: 'Your calendar' })).toBeTruthy()
  })

  it('retains unsaved tasks and their warning when navigating', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Storage full') })
    const user = userEvent.setup()
    renderApp()
    await user.type(screen.getByLabelText('Task'), 'Unsaved task')
    await user.click(screen.getByRole('button', { name: 'Add task' }))
    await user.click(screen.getByRole('link', { name: 'Courses' }))
    expect(screen.getByRole('alert').textContent).toContain('could not be saved')
    await user.click(screen.getByRole('link', { name: 'Calendar' }))
    expect(screen.getByLabelText('Unsaved task')).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toContain('could not be saved')
  })
})
