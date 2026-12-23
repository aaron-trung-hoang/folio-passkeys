import { useState } from 'react'
import { ArrowLeft, ArrowUpRight, Fingerprint, LoaderCircle, Smartphone, UserPlus } from 'lucide-react'
import { authenticate } from './api'
import type { Notebook } from './models'
import { Dialog } from './Dialog'

export function Help({ phone, close }: { phone: boolean; close: () => void }) {
  const title = phone ? 'Use a nearby phone' : 'How Folio works'
  return (
    <Dialog label={title} close={close}>
      <div className="help">
        {phone ? <Smartphone size={28} /> : <Fingerprint size={32} />}
        <h2>{title}</h2>
        {phone ? (
          <>
            <p>
              Keep your phone close to your computer. Both devices need Bluetooth and an internet
              connection.
            </p>
            <ol className="list-decimal pl-5 space-y-3">
              <li>
                Choose <b>Sign in with passkey</b>. To save your first passkey on your phone, choose{' '}
                <b>Create account</b> instead.
              </li>
              <li>
                In the browser prompt, look under <b>Other options</b> for a phone or another device.
              </li>
              <li>
                Scan the QR code with your phone’s camera. Approve with Face ID, your fingerprint, or
                your device passcode.
              </li>
            </ol>
            <p>
              The exact options depend on your browser and device. For sign-in, your phone needs access
              to your Folio passkey.
            </p>
          </>
        ) : (
          <>
            <p>
              <b>Create an account.</b> Pick a username and save a passkey on your device or a nearby
              phone.
            </p>
            <p>
              <b>Sign in without typing.</b> Choose your passkey and unlock your device. Your fingerprint
              or face data stays on your device.
            </p>
            <p>
              <b>Keep notes separate.</b> Each account has its own notebook. Sign out when you’re
              finished.
            </p>
            <p>
              <b>This is a temporary demo.</b> The server holds notes in plain text in memory. Restarting
              it clears notes and accounts. Remove any old Folio passkeys in your password manager.
            </p>
          </>
        )}
        <button className="btn primary w-full" onClick={close}>
          Got it
        </button>
      </div>
    </Dialog>
  )
}

export function SignIn({
  signedIn,
  phone,
  message,
}: {
  signedIn: (data: Notebook) => void
  phone: () => void
  message: string
}) {
  const [register, setRegister] = useState(false)
  const [user, setUser] = useState('')
  const [error, setError] = useState(message)
  const [busy, setBusy] = useState(false)
  function toggle() {
    setRegister(!register)
    setError('')
  }
  async function submit() {
    setBusy(true)
    setError('')
    try {
      signedIn(await authenticate(register ? user.trim() : undefined))
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="entrance">
      <img className="cover" src="/notebook.svg" alt="" />
      <section className="auth">
        <h1>{register ? 'Create account' : 'Your private notes'}</h1>
        <p className="intro">
          {register
            ? 'Choose a username, then save a passkey to unlock your notes.'
            : 'Sign in with your fingerprint, face, or device PIN. No password needed.'}
        </p>
        <form
          className="flex flex-col gap-3.5"
          onSubmit={(e) => {
            e.preventDefault()
            void submit()
          }}
        >
          {register && (
            <label className="username">
              Username
              <input
                autoFocus
                autoComplete="username"
                required
                maxLength={32}
                placeholder="Choose a username"
                disabled={busy}
                value={user}
                onChange={(e) => setUser(e.target.value)}
              />
            </label>
          )}
          <button className="btn primary" disabled={busy || (register && !user.trim())}>
            {busy ? <LoaderCircle className="animate-spin" /> : <Fingerprint size={23} />}
            {busy ? 'Waiting for passkey…' : register ? 'Create passkey' : 'Sign in with passkey'}
          </button>
          <button
            className={register ? 'btn back' : 'btn secondary'}
            type="button"
            onClick={toggle}
            disabled={busy}
          >
            {register ? (
              <>
                <ArrowLeft />
                Back to sign in
              </>
            ) : (
              <>
                <UserPlus size={20} />
                Create account
              </>
            )}
          </button>
        </form>
        {error && <p role="alert">{error}</p>}
        <button className="link nearby" onClick={phone}>
          <Smartphone size={17} />
          Use a nearby phone
          <ArrowUpRight size={16} />
        </button>
      </section>
    </main>
  )
}
