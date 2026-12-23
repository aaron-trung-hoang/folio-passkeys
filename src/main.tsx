import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { CircleHelp, LoaderCircle, LockKeyhole, LogOut } from 'lucide-react'
import { request } from './api'
import type { Notebook } from './models'
import { Notes } from './Notes'
import { Help, SignIn } from './SignIn'
import '@fontsource-variable/newsreader'
import '@fontsource-variable/dm-sans'
import './style.css'

const channel = new BroadcastChannel('folio-session')
function App() {
  const [data, setData] = useState<Notebook | null>()
  const [help, setHelp] = useState<'phone' | 'general' | null>(null)
  const [message, setMessage] = useState('')
  const [logoutFailed, setLogoutFailed] = useState(false)
  function end(reason = '') {
    setLogoutFailed(false)
    setMessage(reason)
    setData(null)
  }
  const expired = () => end('Your session ended. Sign in again to open your notes.')
  useEffect(() => {
    let changed = false
    request<Notebook | null>('session')
      .then((session) => {
        if (!changed) setData(session)
      })
      .catch((err) => {
        if (!changed) end(err.message)
      })
    channel.onmessage = () => {
      changed = true
      end('Your session changed in another tab.')
    }
    return () => {
      changed = true
      channel.onmessage = null
    }
  }, [])
  useEffect(() => {
    if (data) {
      const timer = setTimeout(expired, Math.max(0, data.expires - Date.now()))
      return () => clearTimeout(timer)
    }
  }, [data])
  function notifyTabs() {
    channel.postMessage('changed')
  }
  return (
    <>
      <header>
        <div className="brand">
          <img alt="" src="/folio.svg" />
          Folio
        </div>
        {data ? (
          <div className="flex items-center gap-4 min-w-0">
            <span className="truncate">{data.user}</span>
            <button
              className="link shrink-0"
              onClick={async () => {
                try {
                  await request('logout', 'POST', {})
                } catch {
                  setLogoutFailed(true)
                  return
                }
                end()
                notifyTabs()
              }}
            >
              <LogOut size={17} />
              Sign out
            </button>
          </div>
        ) : (
          <button className="link" onClick={() => setHelp('general')}>
            <CircleHelp size={18} />
            How it works
          </button>
        )}
      </header>
      {data === undefined ? (
        <div className="m-auto">
          <LoaderCircle className="animate-spin" />
        </div>
      ) : logoutFailed ? (
        <p role="alert" className="m-auto px-5 text-center">
          You may still be signed in. Check your connection and try signing out again.
        </p>
      ) : data ? (
        <Notes data={data} update={setData} expired={expired} />
      ) : (
        <SignIn
          message={message}
          phone={() => setHelp('phone')}
          signedIn={(next) => {
            setData(next)
            notifyTabs()
          }}
        />
      )}
      <footer>
        <LockKeyhole size={14} />
        <span>Accounts and notes clear when the server restarts.</span>
      </footer>
      {help && <Help phone={help === 'phone'} close={() => setHelp(null)} />}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
