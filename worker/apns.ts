import { base64url } from './base64'
import type { Device, Happened } from './group'
import { BUNDLE_ID } from './jws'

/**
 * Notifications from writing groups (worker/group), through Apple's push service, signed with the key made for Nib in
 * its Apple Developer account: APNS_KEY (the .p8 file's text), APNS_KEY_ID and APNS_TEAM_ID, the Worker's secrets.
 * They say only what happened, never in which group or by whom: the server can't read either. Each kind replaces the
 * last of its kind on the device. A device Apple says is gone is handed back, for the group to forget.
 */

const HOST = { production: 'https://api.push.apple.com', sandbox: 'https://api.sandbox.push.apple.com' }
export const SAID: Record<Happened, string> = {
  share: 'Something new was shared in one of your writing groups.',
  comment: 'Someone commented on your piece in a writing group.',
  sprint: 'A sprint just started in one of your writing groups.',
}
/** Apple takes the same token for up to an hour, and refuses one made too often: a new one a little before. */
const TOKEN_MS = 50 * 60_000
/** Not shown at all past a day. */
const EXPIRES_S = 86_400

export type ApnsKey = { key: string; keyId: string; teamId: string }

export function apns({ key, keyId, teamId }: ApnsKey, fetcher: typeof fetch = fetch, clock = Date.now) {
  let signing: Promise<CryptoKey> | null = null
  let made: { jwt: string; at: number } | null = null

  async function bearer(): Promise<string> {
    const now = clock()
    if (made && now - made.at < TOKEN_MS) return made.jwt
    signing ??= crypto.subtle.importKey('pkcs8', pkcs8(key), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
    const part = (value: object) => base64url(new TextEncoder().encode(JSON.stringify(value)))
    const signed = `${part({ alg: 'ES256', kid: keyId })}.${part({ iss: teamId, iat: Math.floor(now / 1000) })}`
    // WebCrypto's ECDSA signature is the two numbers side by side, as a JWT's is.
    const signature = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, await signing, new TextEncoder().encode(signed)))
    made = { jwt: `${signed}.${base64url(signature)}`, at: now }
    return made.jwt
  }

  /** Sent to each device; the tokens of those Apple says are gone. */
  return async function send(devices: Device[], what: Happened): Promise<string[]> {
    if (devices.length === 0) return []
    const authorization = `bearer ${await bearer()}`
    const gone: string[] = []
    await Promise.all(
      devices.map(async ({ token, sandbox }) => {
        try {
          const answer = await fetcher(`${sandbox ? HOST.sandbox : HOST.production}/3/device/${token}`, {
            method: 'POST',
            headers: {
              authorization,
              // The app's bundle id, on iPhone, iPad and Mac alike.
              'apns-topic': BUNDLE_ID,
              'apns-push-type': 'alert',
              'apns-collapse-id': what,
              'apns-expiration': String(Math.floor(clock() / 1000) + EXPIRES_S),
            },
            body: JSON.stringify({ aps: { alert: { body: SAID[what] }, sound: 'default', 'thread-id': 'writing-groups' } }),
          })
          if (answer.ok) return
          const reason = ((await answer.json().catch(() => ({}))) as { reason?: string }).reason ?? ''
          if (answer.status === 410 || reason === 'BadDeviceToken' || reason === 'DeviceTokenNotForTopic') gone.push(token)
          else console.warn(`Apple refused a notification: ${answer.status} ${reason}`)
        } catch (error) {
          console.warn('Apple’s push service could not be reached', error)
        }
      }),
    )
    return gone
  }
}

/** A .p8 file's text, as the bytes of its key. */
function pkcs8(pem: string): ArrayBuffer {
  const text = atob(pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, ''))
  return Uint8Array.from(text, (char) => char.charCodeAt(0)).buffer
}
