import { describe, expect, it } from 'vitest'
import { apns, SAID } from './apns'
import { base64, fromBase64url } from './base64'
import { BUNDLE_ID } from './jws'

/** Notifications from writing groups through Apple's push service, signed with Nib's key, against a stand-in for Apple. */

async function key() {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair
  const der = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey))
  const pem = `-----BEGIN PRIVATE KEY-----\n${base64(der).replace(/(.{64})/g, '$1\n')}\n-----END PRIVATE KEY-----\n`
  return { pem, verifying: pair.publicKey }
}

/** Apple, as far as these sends go: each device's answer by its token, and every request kept. */
function apple(answers: Record<string, { status: number; reason?: string }>) {
  const asked: { url: string; headers: Record<string, string>; body: unknown }[] = []
  const fetcher = (async (url: string, init: RequestInit) => {
    asked.push({ url, headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) })
    const token = url.split('/').pop()!
    const answer = answers[token] ?? { status: 200 }
    return new Response(answer.reason ? JSON.stringify({ reason: answer.reason }) : null, { status: answer.status })
  }) as unknown as typeof fetch
  return { asked, fetcher }
}

const decode = (part: string) => JSON.parse(new TextDecoder().decode(fromBase64url(part)))

describe('a notification from a writing group', () => {
  it('goes to each device, signed as Nib, saying only what happened; a device Apple says is gone is handed back', async () => {
    const { pem, verifying } = await key()
    const [ok, uninstalled, bad, busy] = ['a', 'b', 'c', 'd'].map((letter) => letter.repeat(64))
    const { asked, fetcher } = apple({
      [uninstalled]: { status: 410, reason: 'Unregistered' },
      [bad]: { status: 400, reason: 'BadDeviceToken' },
      [busy]: { status: 503, reason: 'ServiceUnavailable' },
    })
    const now = Date.UTC(2027, 0, 1)
    const send = apns({ key: pem, keyId: 'KEY1234567', teamId: 'TEAM123456' }, fetcher, () => now)

    const gone = await send([ok, uninstalled, bad].map((token) => ({ token, sandbox: false })).concat({ token: busy, sandbox: true }), 'comment')
    expect(gone.sort()).toEqual([uninstalled, bad].sort())
    expect(asked.map((one) => one.url)).toEqual([
      `https://api.push.apple.com/3/device/${ok}`,
      `https://api.push.apple.com/3/device/${uninstalled}`,
      `https://api.push.apple.com/3/device/${bad}`,
      `https://api.sandbox.push.apple.com/3/device/${busy}`,
    ])
    const [first] = asked
    expect(first.headers).toMatchObject({ 'apns-topic': BUNDLE_ID, 'apns-push-type': 'alert', 'apns-collapse-id': 'comment' })
    expect(first.body).toEqual({ aps: { alert: { body: SAID.comment }, sound: 'default', 'thread-id': 'writing-groups' } })

    // Apple's token: ES256 with Nib's key, its id and the team's.
    const jwt = first.headers.authorization.replace(/^bearer /, '')
    const [header, claims, signature] = jwt.split('.')
    expect(decode(header)).toEqual({ alg: 'ES256', kid: 'KEY1234567' })
    expect(decode(claims)).toEqual({ iss: 'TEAM123456', iat: now / 1000 })
    const signed = new TextEncoder().encode(`${header}.${claims}`)
    expect(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, verifying, fromBase64url(signature), signed)).toBe(true)
  })

  it('keeps Apple’s token for most of an hour, and makes another after', async () => {
    const { pem } = await key()
    const { asked, fetcher } = apple({})
    const clock = { now: Date.UTC(2027, 0, 1) }
    const send = apns({ key: pem, keyId: 'K', teamId: 'T' }, fetcher, () => clock.now)
    const device = [{ token: 'a'.repeat(64), sandbox: false }]
    await send(device, 'share')
    clock.now += 40 * 60_000
    await send(device, 'sprint')
    clock.now += 20 * 60_000
    await send(device, 'share')
    const tokens = asked.map((one) => one.headers.authorization)
    expect(tokens[1]).toBe(tokens[0])
    expect(tokens[2]).not.toBe(tokens[0])
    expect(await send([], 'share')).toEqual([])
    expect(asked.length).toBe(3)
  })
})
