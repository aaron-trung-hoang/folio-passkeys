import {
  startRegistration,
  startAuthentication,
  browserSupportsWebAuthn,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser'
import type { Notebook } from './models'

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}

export async function request<T>(
  path: string,
  method = 'GET',
  data?: unknown,
  accountId?: string,
): Promise<T> {
  const response = await fetch('/api/' + path, {
    method,
    body: JSON.stringify(data),
    headers: { 'Content-Type': 'application/json', ...(accountId && { 'X-Account': accountId }) },
  }).catch(() => {
    throw new Error('Folio is offline. Check your connection and try again.')
  })
  if (!response.headers.get('Content-Type')?.includes('application/json'))
    throw new Error('Could not reach Folio. Please reload.')
  const json = await response.json()
  if (!response.ok) throw new ApiError(json.error, response.status)
  return json
}

export async function authenticate(user?: string) {
  if (!window.isSecureContext || !browserSupportsWebAuthn()) {
    throw new Error('Passkeys need a supported browser on localhost or HTTPS.')
  }
  try {
    const credential =
      user !== undefined
        ? await startRegistration({
            optionsJSON: await request<PublicKeyCredentialCreationOptionsJSON>('options', 'POST', {
              action: 'register',
              user,
            }),
          })
        : await startAuthentication({
            optionsJSON: await request<PublicKeyCredentialRequestOptionsJSON>('options', 'POST', {
              action: 'login',
            }),
          })
    return await request<Notebook>('verify', 'POST', credential)
  } catch (error) {
    if (error instanceof ApiError || (error instanceof Error && error.name === 'Error')) throw error
    if (error instanceof Error && error.name === 'NotAllowedError') {
      throw new Error('Passkey request canceled or timed out. You can try again.')
    }
    throw new Error('Your device couldn’t complete the passkey request. Try another device or browser.')
  }
}
