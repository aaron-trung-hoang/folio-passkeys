import express, { type Request, type Response, type ErrorRequestHandler } from 'express'
import { createServer } from 'node:http'
import { randomBytes, randomUUID } from 'node:crypto'
import { parseCookie } from 'cookie'
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
  type WebAuthnCredential,
} from '@simplewebauthn/server'
import type { Note, Notebook } from '../src/models'

const port = Number(process.env.PORT ?? 5173)
const site = new URL(process.env.ORIGIN ?? `http://localhost:${port}`)
if (site.protocol !== 'https:' && !(site.protocol === 'http:' && site.hostname === 'localhost')) {
  throw new Error('Use an HTTPS origin or http://localhost')
}
const rpID = site.hostname
const app = express()
const server = createServer(app)
app.disable('x-powered-by')
app.use((req, res, next) => {
  res.set('X-Frame-Options', 'DENY')
  res.set('X-Content-Type-Options', 'nosniff')
  if (req.get('host') !== site.host) {
    res.status(403).send(`Open Folio at ${site.origin}`)
    return
  }
  next()
})

type Account = {
  user: string
  accountId: string
  credential: WebAuthnCredential
  notes: Map<string, Note>
}
type Session = { account: Account; expires: number }
type Attempt = { challenge: string; expires: number; registration?: { user: string; accountId: string } }
const accounts = new Map<string, Account>() // Keyed by credential ID for username-free sign-in.
const names = new Set<string>()
const sessions = new Map<string, Session>()
const attempts = new Map<string, Attempt>()
const timeout = 120_000
const lifetime = 8 * 60 * 60 * 1000
const cookie = {
  httpOnly: true,
  sameSite: 'strict',
  secure: site.protocol === 'https:',
  path: '/api',
} as const
const prefix = `folio_${port}_`
const token = () => randomBytes(32).toString('base64url')
const read = (req: Request, name: string) => parseCookie(req.headers.cookie ?? '')[prefix + name] ?? ''

setInterval(() => {
  const now = Date.now()
  for (const [key, value] of attempts) if (value.expires <= now) attempts.delete(key)
  for (const [key, value] of sessions) if (value.expires <= now) sessions.delete(key)
}, 60_000).unref()

function fail(res: Response, status: number, error: string) {
  res.status(status).json({ error })
}

function notebook({ account, expires }: Session): Notebook {
  const { user, accountId, notes } = account
  return { user, accountId, notes: [...notes.values()], expires }
}

const api = express.Router()
app.use('/api', api)
api.use((req, res, next) => {
  res.set('Cache-Control', 'no-store')
  if (req.method !== 'GET' && (req.get('origin') !== site.origin || !req.is('application/json'))) {
    return fail(res, 403, 'Open the app in its original tab and try again.')
  }
  next()
})
api.use(express.json({ limit: '256kb' }))

api.post('/options', async (req, res) => {
  const key = token()
  attempts.delete(read(req, 'attempt'))
  const expires = Date.now() + timeout
  let options
  if (req.body?.action === 'register') {
    const user = typeof req.body.user === 'string' ? req.body.user.trim() : ''
    if (!/^[\p{L}\p{N}._-]{1,32}$/u.test(user)) {
      return fail(res, 400, 'Use 1 to 32 letters, numbers, dots, underscores or hyphens.')
    }
    if (names.has(user.toLowerCase()))
      return fail(res, 409, 'That username is taken. Try signing in instead.')
    options = await generateRegistrationOptions({
      rpName: 'Folio',
      rpID,
      userName: user,
      timeout,
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
    })
    attempts.set(key, {
      challenge: options.challenge,
      expires,
      registration: { user, accountId: options.user.id },
    })
  } else if (req.body?.action === 'login') {
    options = await generateAuthenticationOptions({ rpID, timeout, userVerification: 'required' })
    attempts.set(key, { challenge: options.challenge, expires })
  } else return fail(res, 400, 'Choose sign in or create account.')
  res.cookie(prefix + 'attempt', key, { ...cookie, maxAge: timeout }).json(options)
})

api.post('/verify', async (req, res) => {
  const key = read(req, 'attempt')
  const attempt = attempts.get(key)
  attempts.delete(key) // Consume even on failure, before awaiting signature verification.
  res.clearCookie(prefix + 'attempt', cookie)
  if (!attempt || attempt.expires <= Date.now())
    return fail(res, 400, 'This request expired. Please try again.')
  const response = req.body
  const expected = {
    expectedChallenge: attempt.challenge,
    expectedRPID: rpID,
    expectedOrigin: site.origin,
    requireUserVerification: true,
  }
  let account: Account
  const invalid = () => fail(res, 401, 'Could not verify this passkey. Please try again.')
  if (attempt.registration) {
    const result = await verifyRegistrationResponse({ response, ...expected }).catch(() => null)
    if (!result?.verified) return invalid()
    const { credential } = result.registrationInfo
    const name = attempt.registration.user.toLowerCase()
    if (names.has(name) || accounts.has(credential.id))
      return fail(res, 409, 'Account already registered. Try signing in.')
    account = { ...attempt.registration, credential, notes: new Map() }
    accounts.set(credential.id, account)
    names.add(name)
  } else {
    const owner = accounts.get(response?.id)
    if (!owner)
      return fail(
        res,
        401,
        'No account matches this passkey. If the server restarted, create a new account.',
      )
    if (owner.accountId !== response.response?.userHandle) return invalid()
    const result = await verifyAuthenticationResponse({
      response,
      credential: owner.credential,
      ...expected,
    }).catch(() => null)
    if (!result?.verified) return invalid()
    owner.credential.counter = result.authenticationInfo.newCounter
    account = owner
  }
  sessions.delete(read(req, 'session'))
  const id = token()
  const session = { account, expires: Date.now() + lifetime }
  sessions.set(id, session)
  res.cookie(prefix + 'session', id, { ...cookie, maxAge: lifetime }).json(notebook(session))
})

api.post('/logout', (req, res) => {
  sessions.delete(read(req, 'session'))
  res.clearCookie(prefix + 'session', cookie).json(null)
})

api.get('/session', (req, res) => {
  const session = sessions.get(read(req, 'session'))
  res.json(session && session.expires > Date.now() ? notebook(session) : null)
})

api.use('/notes', (req, res, next) => {
  const session = sessions.get(read(req, 'session'))
  if (!session || session.expires <= Date.now() || req.get('X-Account') !== session.account.accountId) {
    return fail(res, 401, 'Your session changed. Please sign in again.')
  }
  res.locals.session = session
  next()
})
api
  .route('/notes/:id')
  .put((req, res) => {
    const session: Session = res.locals.session
    const notes = session.account.notes
    const { title, body } = req.body ?? {}
    if (
      typeof title !== 'string' ||
      typeof body !== 'string' ||
      title.length > 120 ||
      body.length > 30000 ||
      !(title.trim() || body.trim())
    )
      return fail(res, 400, 'Enter a title or some text.')
    const id = req.params.id === 'new' ? randomUUID() : req.params.id
    if (req.params.id !== 'new' && !notes.has(id)) return fail(res, 404, 'Note no longer available.')
    notes.set(id, { id, title: title.trim(), body, updatedAt: Date.now() })
    res.json(notebook(session))
  })
  .delete((req, res) => {
    const session: Session = res.locals.session
    if (!session.account.notes.delete(req.params.id)) return fail(res, 404, 'Note no longer available.')
    res.json(notebook(session))
  })
api.use((_req, res) => fail(res, 404, 'Unknown request.'))
const onError: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err.status === 400 || err.status === 413) return fail(res, err.status, 'Invalid request.')
  console.error(err)
  fail(res, 500, 'Something went wrong. Please try again.')
}
api.use(onError)

if (process.argv.includes('--dev')) {
  const { createServer: createVite } = await import('vite')
  const vite = await createVite({ server: { middlewareMode: true, hmr: { server } } })
  app.use(vite.middlewares)
} else {
  app.use(express.static('dist'))
}
server.listen(port, 'localhost', () => console.log(`Folio is running at ${site.origin}`))
