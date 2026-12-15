import { ed25519 } from '@noble/curves/ed25519'
import bs58 from 'bs58'
import { expect } from 'vitest'
import type { SessionDto } from '@eq/shared'
import type { Deps } from '../server/lib/deps.ts'
import { testServer } from './server.ts'

const ORIGIN = 'http://localhost:5174'

/** A browser-like client: keeps the session cookie and echoes the CSRF token. */
export function client(deps: Deps) {
  const handle = testServer(deps)
  let cookie = ''
  let csrf = ''
  async function call<T>(method: string, path: string, body?: unknown): Promise<{ status: number; body: T }> {
    const res = await handle(new Request(`http://localhost/api/v1${path}`, {
      method,
      headers: { origin: ORIGIN, cookie, 'x-csrf-token': csrf, ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    }))
    const set = res.headers.get('set-cookie')
    if (set) cookie = set.split(';')[0]!
    const json = (await res.json()) as T
    if (json && typeof json === 'object' && 'csrf' in json) csrf = (json as unknown as SessionDto).csrf
    return { status: res.status, body: json }
  }
  return {
    get: <T>(path: string) => call<T>('GET', path),
    post: <T>(path: string, body?: unknown) => call<T>('POST', path, body ?? {}),
  }
}

export async function signIn(c: ReturnType<typeof client>, secret = ed25519.utils.randomPrivateKey()): Promise<string> {
  const address = bs58.encode(ed25519.getPublicKey(secret))
  await c.get('/session')
  const ch = await c.post<{ challenge_id: string; message: string }>('/auth/challenge', { address })
  expect(ch.status).toBe(200)
  expect(ch.body.message).toContain('Sign in to Slipstream')
  const signature = Buffer.from(ed25519.sign(new TextEncoder().encode(ch.body.message), secret)).toString('base64')
  const login = await c.post<SessionDto>('/auth/login', { challenge_id: ch.body.challenge_id, signature })
  expect(login.status).toBe(200)
  expect(login.body.wallet).toBe(address)
  return address
}
