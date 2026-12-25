import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BUNDLE_ID, PRODUCT_IDS } from '../worker/jws'
import { KEPT_MONTHS, UNUSED_DAYS } from '../worker/library'
import { OPENS_PER_WIDE_PER_DAY, REVEALED_KEPT_MS } from '../worker/share'
import { KEPT_DAYS } from '../worker/sweeps'
import { GROUP_IDLE_MS } from '../worker/group'
import { LIBRARY_IDLE_MS, MAX_GROUPS, MAX_LIBRARIES, MAX_MEMBERS_PAID, MEMBER_IDLE_MS } from '../worker/subscriber'
import { FILES_LIMIT, FREE_DAYS, INBOX_BYTES, INBOX_DAILY, INBOX_DAYS, INBOX_WAITING, INVITE_DAYS, MAX_FILE, MAX_MEMBERS, MAX_POST, MAX_SEALED_POST, SHARE_DAYS } from '../worker/wire.mjs'
import config from '../capacitor.config'
import { FORMATS } from './editor/formats'
import { RICH_FORMATS } from './lib/documentExport'
import { SHARE_ORIGIN, SYNC_ORIGIN } from './lib/hosts'
import { linkAction } from './lib/inbox'
import { BODY } from './components/NibMark'
import { LOCK_AFTER } from './lib/lock'
import { MOTIONS } from './lib/look'
import { MIRROR_DIR, MIRROR_FILE, MIRROR_TEMP } from './lib/mirror'
import { NAMED, SHELL, WINTER } from './lib/theme'
import { SERVER_HISTORY_MS } from './sync/engine'
import { WORDS_KEPT } from './lib/collection'
import type { Item } from './db/db'
import { report } from './groups/report'
import { BACKUP, LIST, pathOf } from './lib/backupFolder'
import { outward } from './lib/markdown'
import { INBOX_HELP_URL, PRIVACY_URL, TERMS_URL } from './lib/plus'
import { writeReviewLink } from './lib/review'

/**
 * Swift and JavaScript can't share a constant, so what crosses between them
 * is read here as text and held against the TypeScript: a name changed on one
 * side fails this instead of doing nothing without a word in the app.
 */

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const app = (file: string) => read(`ios/App/App/${file}`)

/** Every match, and at least one: what was looked for having moved is a failure, not nothing to compare. */
function found(text: string, pattern: RegExp): RegExpExecArray[] {
  const matches = [...text.matchAll(pattern)]
  expect(matches, `${pattern} found nothing`).not.toEqual([])
  return matches
}
const firsts = (text: string, pattern: RegExp) => found(text, pattern).map((match) => match[1])

/** All of the app's own code, tests aside. */
const page = readdirSync(new URL('.', import.meta.url), { recursive: true, encoding: 'utf8' })
  .filter((file) => /\.tsx?$/.test(file) && !file.includes('.test.'))
  .map((file) => read(`src/${file}`))
  .join('\n')
const html = read('index.html')
const menu = app('AppDelegate.swift')
const main = app('MainViewController.swift')
const lockPlugin = app('NibLockPlugin.swift')
const pbxproj = read('ios/App/App.xcodeproj/project.pbxproj')
const plist = app('Info.plist')

const pluginFiles = readdirSync(new URL('../ios/App/App/', import.meta.url)).filter((file) => /^Nib\w+Plugin\.swift$/.test(file))
const swiftPlugins = pluginFiles.map((file) => {
  const swift = app(file)
  return { className: file.replace('.swift', ''), jsName: firsts(swift, /jsName = "(\w+)"/g)[0], methods: firsts(swift, /CAPPluginMethod\(name: "(\w+)"/g).sort() }
})

/** The methods a plugin's TypeScript type gives it, inline in registerPlugin<{…}> or by an interface's name. `addListener` is Capacitor's own. */
function typedMethods(jsName: string): string[] {
  const end = `>('${jsName}')`
  const part = page.split('registerPlugin<').find((one) => one.includes(end))
  expect(part, `no registerPlugin for ${jsName}`).toBeDefined()
  const type = part!.slice(0, part!.indexOf(end))
  const body = type.startsWith('{') ? type : found(page, new RegExp(`interface ${type} \\{([\\s\\S]*?)\\n\\}`, 'g'))[0][1]
  return firsts(body, /(?:^\s*|\{ )([a-z]\w*)\(/gm).filter((name) => name !== 'addListener').sort()
}

describe('the native plugins and the page', () => {
  it('registers every plugin in the app', () => {
    expect(firsts(main, /registerPluginInstance\((\w+)\(\)\)/g).sort()).toEqual(swiftPlugins.map((plugin) => plugin.className).sort())
  })

  // `painted` comes from index.html, by name, before any of the app's own code has loaded.
  it.each(swiftPlugins)('has the same methods on both sides of $jsName', ({ jsName, methods }) => {
    expect(typedMethods(jsName)).toEqual(methods.filter((name) => !(jsName === 'NibWindow' && name === 'painted')))
  })

  // MainViewController's BridgeGate drops a call to any plugin not on its list, without a word: the voice notes'
  // recorder answered nothing till it was added (2026-11-27).
  it('lets the page through to every plugin it calls', () => {
    const gate = found(main, /private static let plugins: Set<String> = \[([\s\S]*?)\]/g)[0][1]
    const allowed = firsts(gate, /"(\w+)"/g)
    for (const { jsName } of swiftPlugins) expect(allowed, jsName).toContain(jsName)
  })

  it('finds the one method only index.html calls', () => {
    expect(swiftPlugins.find((plugin) => plugin.jsName === 'NibWindow')?.methods).toContain('painted')
    expect(html).toContain("cap.nativePromise('NibWindow', 'painted', {})")
  })
})

describe('what the store and Apple know Nib by', () => {
  it('has the one set of product ids', () => {
    const storekit = JSON.parse(read('ios/App/Nib.storekit')) as { subscriptionGroups: { subscriptions: { productID: string }[] }[] }
    const swift = firsts(app('NibStorePlugin.swift'), /productIDs = \[([^\]]+)\]/g)[0]
    expect(firsts(swift, /"([^"]+)"/g)).toEqual(PRODUCT_IDS)
    expect(storekit.subscriptionGroups.flatMap((group) => group.subscriptions.map((subscription) => subscription.productID))).toEqual(PRODUCT_IDS)
  })

  it('has the one bundle id, with its two extensions under it', () => {
    expect(config.appId).toBe(BUNDLE_ID)
    expect(firsts(pbxproj, /\bPRODUCT_BUNDLE_IDENTIFIER = ([^;]+);/g).sort()).toEqual([BUNDLE_ID, BUNDLE_ID, `${BUNDLE_ID}.share`, `${BUNDLE_ID}.share`, `${BUNDLE_ID}.widgets`, `${BUNDLE_ID}.widgets`])
    expect(firsts(plist, /<key>CFBundleURLName<\/key>\s*<string>([^<]+)</g)).toEqual([BUNDLE_ID])
  })

  // Apple's notifications for writing groups (worker/apns) go to the bundle id's devices: the apps must be allowed them.
  it('is let have notifications from Nib’s server, on iPhone, iPad and Mac', () => {
    expect(firsts(app('App.entitlements'), /<key>aps-environment<\/key>\s*<string>(\w+)</g)).toEqual(['development'])
    expect(firsts(app('App-Mac.entitlements'), /<key>com\.apple\.developer\.aps-environment<\/key>\s*<string>(\w+)</g)).toEqual(['development'])
  })

  it('has the one App Group, under the bundle id', () => {
    const group = `group.${BUNDLE_ID}`
    expect(firsts(app('NibInbox.swift'), /static let group = "([^"]+)"/g)).toEqual([group])
    expect(firsts(app('App.entitlements'), /application-groups<\/key>\s*<array>\s*<string>([^<]+)</g)).toEqual([group])
    expect(firsts(read('ios/App/NibShare/NibShare.entitlements'), /application-groups<\/key>\s*<array>\s*<string>([^<]+)</g)).toEqual([group])
  })

  it('names the same alternate icons in the project, the page and the asset catalogue', () => {
    const page = firsts(read('src/components/Customize.tsx'), /name: '(AppIcon-\w+)'/g)
    const lines = firsts(pbxproj, /ALTERNATE_APPICON_NAMES\[sdk=iphone\*\]" = "([^"]+)"/g)
    expect(lines).toHaveLength(2)
    for (const line of lines) expect(line.split(' ')).toEqual(page)
    const catalogue = readdirSync(new URL('../ios/App/App/Assets.xcassets/', import.meta.url))
    for (const icon of page) expect(catalogue).toContain(`${icon}.appiconset`)
  })

  it('has the hosts in wrangler.jsonc and the scripts as the app has them', () => {
    const wrangler = read('wrangler.jsonc')
    for (const origin of [SYNC_ORIGIN, SHARE_ORIGIN]) expect(wrangler).toContain(`"pattern": "${new URL(origin).host}"`)
    for (const script of ['scripts/coin-code.mjs', 'scripts/counts.mjs']) expect(read(script)).toContain(`process.env.NIB_SERVER ?? '${SYNC_ORIGIN}'`)
    const release = read('scripts/release-web.mjs')
    expect(release).toContain(`'${SYNC_ORIGIN}/privacy'`)
    expect(release).toContain(`'${SHARE_ORIGIN}/reader.js'`)
  })
})

/**
 * iOS's file picker greys out a file whose kind it doesn't know, and it knows a kind by its ending only where the
 * system or an app says what that ending is. So every ending the import control lists is one the system knows of
 * itself, or one Nib's Info.plist says it reads (seen on the simulator: `UTType(filenameExtension:)` is a made-up
 * kind for the rest, as it was for the theme file that couldn't be picked).
 */
describe('the files the import control can be handed on an iPhone', () => {
  // What iOS knows without being told (asked of the iOS 27 simulator, 2026-11-11).
  const SYSTEM = ['md', 'markdown', 'txt', 'html', 'htm', 'json', 'zip', 'tgz', 'docx']
  const declared = [...plist.matchAll(/<key>public\.filename-extension<\/key>\s*<array>([\s\S]*?)<\/array>/g)].flatMap((found) => [...found[1].matchAll(/<string>([^<]+)<\/string>/g)].map((one) => one[1]))

  it('are each of a kind the system knows, or one Nib says it reads', () => {
    const listed = /export const IMPORT_ACCEPT = \[([\s\S]*?)\]\.join/.exec(read('src/lib/importApps.ts'))![1]
    const endings = [...listed.matchAll(/'\.([a-z0-9]+)'/g)].map((one) => one[1])
    expect(endings.length).toBeGreaterThan(10)
    expect(endings.filter((ending) => !SYSTEM.includes(ending)).sort()).toEqual([...declared].sort())
    expect(declared.sort()).toEqual(['backup', 'bear2bk', 'enex', 'fdx', 'fountain', 'jex', 'textpack'])
  })

  it('are said to be read, not owned: each a kind of Nib’s own naming that is data, under the imported kinds', () => {
    const imported = /<key>UTImportedTypeDeclarations<\/key>\s*<array>([\s\S]*?)\n\t<\/array>/.exec(plist)?.[1] ?? ''
    expect((imported.match(/<key>UTTypeIdentifier<\/key>\s*<string>app\.nib\.import\.[a-z-]+<\/string>/g) ?? []).length).toBe(7)
    expect((imported.match(/<string>public\.data<\/string>/g) ?? []).length).toBe(7)
    expect(plist).not.toContain('UTExportedTypeDeclarations')
    expect(plist).not.toContain('CFBundleDocumentTypes')
  })

  // Seen with real taps on the iOS 27 simulator, 2026-11-11: a kind declared by its ending alone stays greyed out in the picker. With a MIME type it can be picked.
  it('each have a MIME type of their own, without which the picker leaves them greyed out', () => {
    const types = [...plist.matchAll(/<key>public\.mime-type<\/key>\s*<array>\s*<string>([^<]+)<\/string>\s*<\/array>/g)].map((found) => found[1])
    expect(types.length).toBe(declared.length)
    expect(new Set(types).size).toBe(types.length)
    for (const type of types) expect(type).toMatch(/^application\/x-[a-z-]+$/)
  })
})

/** What site/privacy.html promises: a constant changed here makes a published promise false until the page says so too. */
describe('what the privacy policy promises', () => {
  const policy = read('site/privacy.html')

  it('says invitations to write and the daily reminder are made on the device, and what makes them sends nothing', () => {
    expect(policy).toContain('The daily reminder and invitations to write are made on your device too.')
    expect(policy).toContain('Nothing about them is sent to us or to anyone else. With Lock Nib on, no line names a book.')
    for (const file of ['src/lib/invitations.ts', 'src/lib/invitationSwitch.ts', 'src/lib/dailyReminder.ts']) {
      expect(read(file)).not.toMatch(/\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket/)
    }
  })
  // Voice notes (2026-11-27): recorded and turned into text on the device, and nothing that makes one reaches out.
  it('says voice notes are turned into text on the device, and what makes them sends nothing', () => {
    expect(policy).toContain('Nib turns it into text on your device, with Apple’s speech recognition running there. Nothing you record is sent to us, to Apple or to anyone else to do it.')
    expect(policy).toContain('Nib deletes it from your device once the note is made, unless you attach it to the note')
    for (const file of ['src/lib/voiceNotes.ts', 'src/lib/useVoiceNote.ts', 'src/components/RecordingBar.tsx', 'src/components/VoiceReady.tsx']) {
      expect(read(file)).not.toMatch(/\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket/)
    }
    expect(app('NibRecorderPlugin.swift')).not.toMatch(/URLSession|URLRequest|NWConnection/)
  })
  const days = (ms: number) => ms / 86_400_000
  const word = (n: number) => ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n - 1]

  // Each device's words of each day, in iCloud with the stamps (lib/collection WORDS_KEPT, lib/dayWords).
  it('keeps each device’s words of each day as long as it says, for what it says, and only the counts', () => {
    expect(Math.round(WORDS_KEPT / (365.25 / 12))).toBe(13)
    expect(policy).toContain('how many words each of your devices wrote each day, under a name made up for each device, so that a day written on two devices counts as one.')
    expect(policy).toContain('Each device’s words are kept for each day of about the last thirteen months, so that your daily goal, its streak, the writing calendar, your stats and the year’s card count the words of every device.')
    expect(policy).toContain('Your writing is never kept there, only those counts. With iCloud turned off, they stay on your device.')
  })

  // Writing groups (2026-11-27): their limits as the server keeps them, what's sealed, and blocking never sent.
  it('says what a writing group holds, for how long, and what its server can and can’t read', () => {
    expect(policy).toContain(`a private group of up to ${word(MAX_MEMBERS)} writers`)
    expect(policy).toContain(`which lasts ${word(INVITE_DAYS)} days`)
    expect(policy).toContain(`One subscription can have up to ${word(MAX_GROUPS)} groups at a time, each counted until it’s deleted, even once its maker has left it.`)
    // 1.21.0 (copy draft §51): the one piece shared without Nib Plus, and the two places that remember which it was.
    expect(policy).toContain('Making a group and starting a group sprint take Nib Plus. So does sharing a piece, but for one: without Nib Plus, each member can share one piece, once, and keep it up to date.')
    expect(policy).toContain('is kept in your device’s Keychain too, so that it’s the only one. It stays there after Nib is deleted, isn’t synced, and never leaves your device.')
    expect(policy).toContain('for a member who shared a piece without Nib Plus, which piece it was, by its random identifier, so that it’s the only one; deleted when they leave;')
    expect(policy).toContain('If none of a group’s members opens Nib for a year, the group is deleted too.')
    expect(days(GROUP_IDLE_MS)).toBe(365)
    expect(policy).toContain('Our server stores only the encrypted copies, and neither we nor anyone outside the group can read them.')
    expect(policy).toContain('It says only which of those happened, never in which group or by whom')
    // Whom a writer blocks stays with the writer (groups/store), and the server is never asked about it.
    expect(policy).toContain('Whom you block in a group is kept the same way, and never told to our server or to them.')
    expect(read('src/groups/api.ts')).not.toMatch(/block/i)
  })

  it('keeps the history it says', () => {
    expect(policy).toContain(`kept on the server for ${days(SERVER_HISTORY_MS)} days`)
    expect(policy).toContain(`at most ${days(SERVER_HISTORY_MS)} days of history`)
  })

  it('deletes a lapsed library when it says', () => {
    expect(policy).toContain(`your library is deleted from the server ${KEPT_MONTHS} months after that`)
  })

  it('deletes a file no device names, and keeps the record of what its check deleted, as long as it says', () => {
    expect(policy).toContain(`A file that none of your devices has named for ${UNUSED_DAYS} days is deleted from the server`)
    expect(policy).toContain('it keeps a record of that for a year:')
    expect(KEPT_DAYS).toBe(365)
    // What the record holds, and nothing more (worker/sweeps).
    expect(policy).toContain('the file’s name on the server, its size, the identifier of the library folder it was in, why it was deleted, and when')
    expect(read('worker/sweeps.ts')).toContain('CREATE TABLE IF NOT EXISTS gone (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, why TEXT NOT NULL, home TEXT NOT NULL, k TEXT NOT NULL, size INTEGER NOT NULL, left INTEGER NOT NULL)')
  })

  it('holds a draft read once, counts a link’s openings, and keeps a subscription’s record, as it says', () => {
    expect(policy).toContain(`The copy is deleted from the server ${word(REVEALED_KEPT_MS / 60_000)} minutes later;`)
    expect(policy).toContain(`once a day for each network it’s opened from and at most ${word(OPENS_PER_WIDE_PER_DAY)} times a day for the wider network around it`)
    // After a refund the record runs to the date the purchase would have (worker/subscriber `forgetAt`): said so since the audit of 2026-11-29.
    expect(policy).toContain(`That record is deleted ${KEPT_MONTHS} months after the latest date it holds: the end of what was paid for or, for a purchase that was refunded, the date it would have run to`)
    expect(policy).toContain('After a refund of a yearly purchase, that can be nearly two years.')
    // Tries at a draft to be read once, and signed requests that fail: counted by network and by the wider one, for the day.
    expect(policy).toContain('the server counts tries at the link for the day against the network they come from and the wider network around it')
    expect(policy).toContain('If a signed request to send changes fails its check, the server counts it for the day against the library, the network it came from and the wider network around it')
  })

  it('offers links as long as it says', () => {
    expect(policy).toContain(`for ${FREE_DAYS} days, and readers can only read it`)
    expect(policy).toContain(`a link can last ${SHARE_DAYS.slice(0, -1).join(', ')} or ${SHARE_DAYS.at(-1)} days`)
  })

  it('gives full-quality pictures and attached files the room it says, together', () => {
    expect(policy).toContain(`a library’s originals and attached files can take up to ${FILES_LIMIT / 1_000_000_000} GB on the server, and each can be up to ${MAX_FILE / 1024 / 1024} MB`)
  })

  it('keeps a note sent to the inbox as long, and takes as many, as it says; and so does the page on how to send one', () => {
    expect(policy).toContain(`A note that no device takes in is deleted after ${INBOX_DAYS} days.`)
    expect(policy).toContain(`An inbox holds at most ${INBOX_WAITING} notes waiting, and takes at most ${INBOX_DAILY} in a day.`)
    // By its whole address: the policy is published on nibprivacy.com too, where the page isn't.
    expect(policy).toContain(`<a href="${SYNC_ORIGIN}/inbox">how to send to it</a>`)
    const howTo = read('site/inbox.html')
    expect(read('src/lib/plus.ts')).toContain('export const INBOX_HELP_URL = `${SYNC_ORIGIN}/inbox`')
    expect(howTo).toContain(`A post can be up to ${MAX_POST / 1000} KB.`)
    expect(howTo).toContain(`<code>413</code>: the post was over ${MAX_POST / 1000} KB;`)
    expect(howTo).toContain(`<code>429</code>: the inbox has taken ${INBOX_DAILY} notes today`)
    expect(howTo).toContain(`<code>507</code>: ${INBOX_WAITING} notes are waiting, or ${INBOX_BYTES / 1_000_000} MB of them, which is the most it holds.`)
    expect(howTo).toContain(`A note waits on the server for up to ${INBOX_DAYS} days.`)
    // Its examples are sent to where the app's own address begins (sync/inbox), and name the fields the server reads (worker/inbox).
    expect(howTo).toContain(`curl ${SYNC_ORIGIN}/v1/in/YOUR-ADDRESS`)
    for (const field of ['title', 'text', 'url']) {
      expect(howTo).toContain(`<li><code>${field}</code>:`)
      expect(read('worker/inbox.ts')).toMatch(new RegExp(`const FIELDS = \\[.*'${field}'.*\\] as const`))
    }
    expect(read('src/sync/inbox.ts')).toContain('`${SERVER || location.origin}/v1/in/${keys.libraryId}.${secret}`')
  })

  it('says of Nib Web Clipper what the extension does: what it keeps, what it reads, where it sends, and how much', () => {
    expect(policy).toContain(`A clip can be up to ${MAX_SEALED_POST / 1_000_000} MB once encrypted, and an inbox holds at most ${INBOX_BYTES / 1_000_000} MB waiting.`)
    // It keeps the code, and nothing else, in the browser's own storage for the extension: not the kind a browser syncs to an account.
    expect(policy).toContain('The extension keeps one thing, in your browser on that computer: the clipper code')
    const code = ['popup', 'background', 'picker', 'clip'].map((file) => read(`src/clipper/${file}.ts`)).join('\n')
    expect(new Set(code.match(/chrome\.storage\.\w+/g))).toEqual(new Set(['chrome.storage.local']))
    expect(new Set(code.match(/chrome\.storage\.local\s*\.\w+\([^)]*\)/g)?.map((call) => call.replace(/^chrome\.storage\.local\s*/, '')))).toEqual(new Set(['.set({ code })', ".get('code')", ".remove('code')"]))
    // It reads a page when its button is pressed, and at no other time: no script of its own in any page, and leave for the tab in front alone.
    expect(policy).toContain('It reads a page only when you click its button on that page')
    const manifest = JSON.parse(read('extension/manifest.json')) as { permissions: string[]; host_permissions: string[]; content_scripts?: unknown }
    expect(manifest.permissions).toEqual(['activeTab', 'scripting', 'storage'])
    expect(manifest.content_scripts).toBeUndefined()
    // It sends to Nib's server and nowhere else.
    expect(policy).toContain('sent to our server and nowhere else')
    expect(manifest.host_permissions).toEqual([`${SYNC_ORIGIN}/*`])
    expect(code.match(/\bfetch(?:ing)?\(/g)).toEqual(['fetching('])
    expect(code).not.toMatch(/XMLHttpRequest|sendBeacon|WebSocket|EventSource/)

    // The page on how to use it names the buttons as they're written.
    const howTo = read('site/inbox.html')
    const popup = read('extension/popup.html')
    for (const label of ['Use this code', 'Pick parts of the page', 'Save to Nib', 'Use another clipper code']) {
      expect(popup).toContain(`>${label}</button>`)
      expect(howTo).toContain(`“${label}”`)
    }
    expect(read('src/components/SyncPanel.tsx')).toContain("'Copy the code for Nib’s browser extension'")
    expect(howTo).toContain('“Copy the code for Nib’s browser extension”')
    expect(read('src/clipper/clip.ts')).toMatch(/\['link', 'Link only'\],\s*\['selection', 'Selection'\],\s*\['article', 'Article'\],\s*\['visible', 'Part on screen'\],\s*\['whole', 'Whole page'\]/)
    expect(howTo).toContain('the link only, what you’ve selected, the article, the part on screen or the whole page')
    // A link or a selection is a note, anything more a page (sync/inbox `postKind`).
    expect(howTo).toContain('A link or a selection becomes a note, and anything more becomes a page.')
    expect(read('src/sync/inbox.ts')).toContain("(said(post.page) && post.part !== 'selection' ? 'page' : 'note')")
  })

  it('says an import stays on the device, and a backup’s password with it; and Settings names every app Nib imports from', () => {
    expect(policy).toContain('Importing reads the files you choose on your device, and sends nothing of them anywhere.')
    expect(policy).toContain('If a backup you import needs a password, as ColorNote’s can, Nib uses it on your device to open the file, and doesn’t keep it.')
    // What reads an import, and what opens a backup with its password, sends and stores nothing.
    for (const file of ['src/lib/importApps.ts', 'src/lib/colornote.ts', 'src/lib/tar.ts', 'src/lib/fdx.ts', 'src/lib/fountain.ts', 'src/components/PasswordDialog.tsx']) {
      expect(read(file)).not.toMatch(/\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|localStorage|sessionStorage|indexedDB|Preferences\b/)
    }
    expect(read('src/components/PasswordDialog.tsx')).toContain('on this device, and doesn’t keep it.')
    const settings = read('src/components/Settings.tsx')
    const line = /Markdown, a Word document, a Fountain or Final Draft screenplay, or an export from ([^<"]+)[<"]/.exec(settings)?.[1] ?? ''
    expect(line.split(/, | or /)).toEqual(['Simplenote', 'Bear', 'Evernote', 'Notesnook', 'Obsidian', 'Apple Notes', 'Google Keep', 'Joplin', 'UpNote', 'Zoho Notebook', 'FuseBase', 'ColorNote'])
    // Each is one the importer has words for.
    const importer = read('src/lib/importApps.ts')
    for (const app of ['Keep', 'Joplin', 'UpNote', 'Zoho Notebook', 'FuseBase', 'ColorNote']) expect(importer).toContain(app)
  })

  it('counts the libraries it says', () => {
    expect(policy).toContain(`sync up to ${word(MAX_LIBRARIES)} libraries`)
    expect(policy).toContain(`renewed for ${days(LIBRARY_IDLE_MS)} days stops counting toward the ${word(MAX_LIBRARIES)}.`)
  })

  // What the audit of 2026-11-29 found the policy saying that the code didn't do, said as the code does (approved 30 November).
  it('says of files, groups, notifications and recordings what the server and the app do', () => {
    expect(policy).toContain('but only once your devices have been saying which files they use, never more than a week apart, for that long. The server can’t tell one of your devices from another')
    expect(policy).toContain('only each group’s random identifier is also kept outside it, in the record of the subscription that made it, so that we can count them.')
    expect(policy).toContain('A device gives the same token to every group it has notifications on for, so our server could tell those memberships are one device’s.')
    expect(policy).toContain('when each member was last notified of a new piece and of a comment, so no one is notified more than once in ten minutes; deleted when they leave;')
    expect(policy).toContain(`a one-way hash of which member of which group it was for, so that one subscription pays for at most ${MAX_MEMBERS_PAID}.`)
    expect(MEMBER_IDLE_MS).toBe(60 * 86_400_000)
    expect(policy).toContain('It isn’t included in your device’s backups.')
    expect(app('NibRecorderPlugin.swift')).toContain('isExcludedFromBackup')
    expect(policy).toContain('If it can’t be turned into text, Nib says so and offers to delete it.')
  })
})

describe('the version', () => {
  it('is the same in package.json and all six Xcode configurations', () => {
    const { version } = JSON.parse(read('package.json')) as { version: string }
    expect(firsts(pbxproj, /\bMARKETING_VERSION = ([^;]+);/g)).toEqual(Array(6).fill(version))
  })

  it('has the one build number in all six', () => {
    const builds = firsts(pbxproj, /\bCURRENT_PROJECT_VERSION = ([^;]+);/g)
    expect(builds).toHaveLength(6)
    expect(new Set(builds).size).toBe(1)
  })
})

describe('what the app tells the page', () => {
  it('sends the window events the page listens for', () => {
    const sent = pluginFiles.concat('MainViewController.swift').flatMap((file) => [...app(file).matchAll(/triggerWindowJSEvent\(eventName: "(\w+)"/g)].map((match) => match[1]))
    expect([...new Set(sent)].sort()).toEqual([...new Set(firsts(page, /window\.addEventListener\('(nib\w+)'/g))].sort())
  })

  it.each([
    ['nibkeyboard', 'lib/keyboard.ts'],
    ['nibmenu', 'App.tsx'],
    ['nibfullscreen', 'lib/macWindow.ts'],
  ])('sends %s with the fields the page reads', (event, file) => {
    const keys = found(main, new RegExp(`eventName: "${event}", data: "(.*)"\\)`, 'g'))[0][1]
    const [, read_] = found(read(`src/${file}`), /event as Event & \{ ([^}]*) \}/g)[0]
    expect(firsts(keys, /\\"(\w+)\\":/g).sort()).toEqual(firsts(read_, /(\w+)\?:/g).sort())
  })

  it('sets the globals the page reads before it runs', () => {
    expect(main).toContain(`"window.nibPlatform = 'mac'"`)
    expect(page).toContain(`(window as { nibPlatform?: string }).nibPlatform === 'mac'`)
    expect(main).toContain('"window.nibLaunchedLocked = true"')
    expect(html).toContain('window.nibLaunchedLocked === true')
  })

  // On the Mac, asked at once at a launch, Touch ID's panel came up over the app in front and the window stayed behind it.
  it('asks for Touch ID on the Mac only once the window is in front, or after a moment and a half', () => {
    expect(lockPlugin).toContain('if locked { if !askedHere { askOnceShown() } }')
    const waiting = lockPlugin.slice(lockPlugin.indexOf('private func askOnceShown()'), lockPlugin.indexOf('private func ask()'))
    expect(waiting).toContain('#if targetEnvironment(macCatalyst)')
    expect(waiting).toContain('NSNotification.Name("NSWindowDidBecomeMainNotification")')
    expect(waiting).toContain('.now() + 1.5')
  })

  it('offers the delays Settings offers', () => {
    expect(firsts(lockPlugin, /static let delays = \[([^\]]+)\]/g)[0].split(', ').map(Number)).toEqual(LOCK_AFTER.map(([seconds]) => seconds))
  })

  // Privacy mode (src/lib/lock `privacy`): the page's switch is only as good as these.
  it('covers Nib on both steps of leaving in privacy mode, off the Mac, and tells the page the setting under the name it reads', () => {
    const leaving = found(lockPlugin, /#if !targetEnvironment\(macCatalyst\)\n\s+if !enabled, vaultOpen \|\| privacy \{ return show\((keepingKeyboard: true)?\) \}\n\s+#endif/g)
    expect(leaving).toHaveLength(2)
    expect(lockPlugin).toContain('CAPPluginMethod(name: "privacy", returnType: CAPPluginReturnPromise)')
    expect(lockPlugin).toContain('"privacy": NibLock.shared.privacy')
    expect(lockPlugin).toContain('call.getBool("on")')
  })

  it('covers Nib while the screen is recorded or shared in privacy mode: watched for, kept up through what would take the cover down, and never on the Mac', () => {
    // Only with privacy mode on, and only off the Mac.
    expect(lockPlugin).toMatch(/private var watched: Bool \{\n\s+#if targetEnvironment\(macCatalyst\)\n\s+return false\n\s+#else\n\s+return privacy && scene\?\.screen\.isCaptured == true\n\s+#endif/)
    // Told when a recording starts or stops, at a launch into one, and when the switch changes during one.
    expect(lockPlugin).toMatch(/addObserver\(forName: UIScreen\.capturedDidChangeNotification[^\n]+\n\s+self\?\.captureChanged\(\)/)
    expect(lockPlugin).toMatch(/if enabled \{ lock\(arriving: true\) \}\n\s+\/\/[^\n]+\n\s+else if watched \{ show\(arriving: true\) \}/)
    expect(lockPlugin).toMatch(/UserDefaults\.standard\.set\(newValue, forKey: Self\.privacyKey\)\n\s+\/\/[^\n]+\n\s+captureChanged\(\)/)
    // Up when it starts; down when it stops only with Nib in front and nothing to unlock.
    expect(lockPlugin).toMatch(/private func captureChanged\(\) \{\n\s+if watched \{ show\(\) \}\n\s+\/\/[^\n]+\n\s+else if !locked, scene\?\.activationState == \.foregroundActive \{ hide\(\) \}/)
    // And nothing else takes it down meanwhile: unlocking, or coming back to the front.
    expect(lockPlugin).toMatch(/private func hide\(\) \{\n\s+guard let cover, !cover\.isHidden else \{ return \}\n\s+\/\/[^\n]+\n\s+if watched \{[^}]+return\n\s+\}\n\s+cover\.isHidden = true/)
    // The cover says why, in words that say where to turn it off.
    expect(firsts(lockPlugin, /static let watchedReason = "([^"]+)"/g)).toEqual(['Covered while the screen is being recorded or shared. Privacy mode is on in Nib’s Settings.'])
  })

  // The cover's Inkwell (2026-11-27): drawn natively, as the page draws it, from what the page says.
  it('draws Inkwell on the cover in the nib’s own outline, with Caveat from the asset catalog, and reads what the page says of it', () => {
    expect(firsts(lockPlugin, /static let body =\n\s+"([^"]+)"/g)).toEqual([BODY])
    expect(lockPlugin).toContain('line.text = "Inkwell is keeping your pages locked and secure."')
    const caveat = JSON.parse(app('Assets.xcassets/Caveat.dataset/Contents.json')) as { data: { filename: string }[] }
    expect(caveat.data.map((one) => one.filename)).toEqual(['Caveat-Medium.woff2'])
    expect(lockPlugin).toContain('NSDataAsset(name: "Caveat")')
    const windowPlugin = app('NibWindowPlugin.swift')
    for (const said of ['call.getBool("inkwell")', 'call.getBool("plus")', 'call.getString("motion")']) expect(windowPlugin).toContain(said)
    expect(firsts(lockPlugin, /if let motion, \[([^\]]+)\]\.contains\(motion\)/g)[0]).toBe(MOTIONS.map((one) => `"${one}"`).join(', '))
  })

  // Cancel on Face ID (2026-11-27): closing Nib's own sheet makes Nib active again, and that asked again at once,
  // so the sheet came straight back and the cover's button was never there to use. Seen in builds 60 and 63.
  it('asks on coming back to Nib, not on coming back from its own Face ID sheet, and again once Nib has been left', () => {
    const body = (name: string) => found(lockPlugin, new RegExp(`func ${name}\\(\\) \\{([\\s\\S]*?)\\n    \\}\\n`, 'g'))[0][1]
    // Asked once on coming back; Cancel leaves the cover and its button.
    expect(body('sceneDidBecomeActive')).toMatch(/if locked \{ if !askedHere \{ askOnceShown\(\) \} \}/)
    expect(body('ask')).toMatch(/^\s+askedHere = true\n[\s\S]*authenticate\(reason: "unlock your notes"\)/)
    // The button asks whenever it's pressed.
    expect(lockPlugin).toMatch(/CoverController \{ \[weak self\] in\n\s+self\?\.ask\(\)/)
    // Leaving Nib, for real and not for the sheet, clears it, so coming back asks again.
    expect(body('sceneWillResignActive')).toMatch(/guard enabled, !authenticating else \{ return \}\n\s+askedHere = false/)
    expect(body('sceneDidEnterBackground')).toMatch(/guard enabled else \{ return \}\n\s+askedHere = false/)
  })

  // Asked for Face ID: Inkwell and the words stay where they are, and only the button goes, which the system's panel
  // stands in for. From 27 November they moved aside, Inkwell up and the words down; as Face ID came up it looked
  // wrong (the owner's word on build 64, 11 December).
  it('keeps Inkwell and the words in place while Face ID asks, and only puts the button away, back if the asking is put away', () => {
    const ask = found(lockPlugin, /private func ask\(\) \{([\s\S]*?)\n    \}\n/g)[0][1]
    expect(ask).toContain('controller?.asking(true)')
    expect(ask).toMatch(/if ok \{ self\.unlock\(\) \}\n\s+\/\/[^\n]+\n\s+else if !self\.authenticating \{ controller\?\.asking\(false\) \}/)
    const asking = found(lockPlugin, /func asking\(_ on: Bool\) \{([\s\S]*?)\n    \}\n/g)[0][1]
    expect(asking).toContain('self.unlock.alpha = on ? 0 : 1')
    // Nothing on the cover is moved, by the asking or by anything else.
    expect(asking).not.toMatch(/transform|translationX/)
    // The button is the one thing on the cover the asking touches: every `self.` in it is the button's, and it
    // changes no place, size or constraint.
    expect([...asking.matchAll(/self\.(\w+)/g)].map((m) => m[1])).toEqual(['unlock'])
    expect(asking).not.toMatch(/constant|center|frame|bounds|isActive|layoutIfNeeded/)
    const cover = lockPlugin.slice(lockPlugin.indexOf('func settle(arriving: Bool)'), lockPlugin.indexOf('func wake(then done'))
    expect(cover).not.toMatch(/translationX/)
  })

  // Voice notes (2026-11-27): the microphone asked for in words of Nib's own, recording kept going with the screen
  // locked, and on the Mac the sandbox letting the microphone in.
  it('may record a voice note: says why it wants the microphone, records on behind a locked screen, and the Mac lets it', () => {
    expect(plist).toMatch(/<key>NSMicrophoneUsageDescription<\/key>\s*<string>Nib records a voice note only when you ask it to, and turns it into text on this device\.<\/string>/)
    // Never asked for (Apple's on-device recognizer needs only the microphone), but in Nib's words should a system ever show it.
    expect(plist).toMatch(/<key>NSSpeechRecognitionUsageDescription<\/key>\s*<string>Nib turns your voice notes into text on this device\. What you record isn’t sent to Apple or anyone else to do it\.<\/string>/)
    // Attach a file's own picker offers Take Photo or Video, and iOS ends an app that opens the camera without saying why (the audit of 2026-11-29).
    expect(plist).toMatch(/<key>NSCameraUsageDescription<\/key>\s*<string>Nib uses the camera only when you choose to take a photo or a video to attach to a note\.<\/string>/)
    // And the share sheet offers Save Image for a picture Nib shares (Your year's card), which iOS ends an app for doing without saying why.
    expect(plist).toMatch(/<key>NSPhotoLibraryAddUsageDescription<\/key>\s*<string>Nib saves a picture to your photos only when you choose Save Image\.<\/string>/)
    expect(found(plist, /<key>UIBackgroundModes<\/key>\s*<array>([\s\S]*?)<\/array>/g)[0][1]).toContain('<string>audio</string>')
    expect(app('App-Mac.entitlements')).toMatch(/<key>com\.apple\.security\.device\.audio-input<\/key>\s*<true\/>/)
    // The menu's New Voice Note, only where the page can make one.
    expect(menu).toMatch(/if #available\(macCatalyst 26, \*\) \{[^}]*item\("New Voice Note", "voice-note"\)/)
  })

  // Asked 2026-11-27: once a call is over, a voice note goes on by itself, where iOS says it may; one the writer paused stays paused.
  it('goes on recording by itself once a call is over, where iOS says it may, and leaves one the writer paused alone', () => {
    const recorder = app('NibRecorderPlugin.swift')
    const watch = recorder.slice(recorder.indexOf('AVAudioSession.interruptionNotification'), recorder.indexOf('guard let folder = Self.folder(id)'))
    expect(watch).toMatch(/case \.began:[\s\S]*guard !recording\.paused/)
    expect(watch).toMatch(/case \.ended:[\s\S]*\.shouldResume[\s\S]*recording\.interrupted[\s\S]*self\.goOn\(recording\)/)
    // As Resume does: the microphone as it is now, and not paused any more.
    const goOn = recorder.slice(recorder.indexOf('private func goOn('), recorder.indexOf('/// Ends it'))
    expect(goOn).toMatch(/try listen\(recording\)[\s\S]*recording\.paused = false[\s\S]*recording\.interrupted = false/)
    expect(recorder).toMatch(/@objc func resume[\s\S]*try self\.goOn\(recording\)/)
  })

  // The Mac's Dock menu (desktop extras): New Note and New Page, each the link a widget would open.
  describe('the Dock icon’s menu', () => {
    const scene = app('SceneDelegate.swift')

    it('offers New Note and New Page, as links the page knows, and only on the Mac', () => {
      const items = found(menu, /UIApplicationShortcutItem\(type: "(nib:\/\/[a-z-]+)", localizedTitle: "([^"]+)"\)/g).map((match) => [match[1], match[2]])
      expect(items).toEqual([
        ['nib://new-note', 'New Note'],
        ['nib://new-page', 'New Page'],
      ])
      for (const [link] of items) expect(linkAction(link)).not.toBeNull()
      // An iPhone or iPad would show them on a long press of the icon: set only in the Mac's build, and nowhere in Info.plist.
      expect(menu).toMatch(/#if targetEnvironment\(macCatalyst\)\n(?:\s+\/\/[^\n]+\n)+\s+application\.shortcutItems = \[[^\]]+\]\n\s+#endif/)
      expect(found(menu, /shortcutItems/g)).toHaveLength(1)
      expect(app('Info.plist')).not.toContain('UIApplicationShortcutItems')
    })

    it('passes a choice on as its link, with Nib running or launched by it, and nothing that isn’t a nib:// link', () => {
      expect(scene).toMatch(/performActionFor shortcutItem: UIApplicationShortcutItem, completionHandler: @escaping \(Bool\) -> Void\) \{\n\s+completionHandler\(follow\(shortcutItem\)\)/)
      // At a launch: after Capacitor's own proxy, by when the plugin that passes links on is listening.
      expect(scene).toMatch(/SceneDelegateProxy\.shared\.scene\(scene, willConnectTo: session, options: connectionOptions\)\n\s+\/\/[^\n]+\n\s+if let chosen = connectionOptions\.shortcutItem \{ follow\(chosen\) \}/)
      expect(scene).toMatch(/guard let url = URL\(string: item\.type\), url\.scheme == "nib" else \{ return false \}\n\s+NotificationCenter\.default\.post\(name: \.capacitorOpenURL, object: \["url": url,/)
      // Heard where a widget's link is (NibInboxPlugin), and held there till the page is listening.
      expect(app('NibInboxPlugin.swift')).toMatch(/forName: \.capacitorOpenURL[\s\S]+?url\.scheme == "nib"[\s\S]+?notifyListeners\("openUrl", data: \["url": url\.absoluteString\], retainUntilConsumed: true\)/)
    })
  })

  // "Open Nib at login" (Settings, on the Mac): macOS's own list of login items, asked and changed through the app.
  it('asks macOS itself whether Nib opens at login, only on a Mac that can be asked, and tells the page in the words it reads', () => {
    const login = app('NibWindowPlugin.swift')
    expect(login).toMatch(/#if targetEnvironment\(macCatalyst\)\nimport ServiceManagement\n#endif/)
    // What the page reads (src/lib/keyboard `LoginItem`): on only when macOS says enabled; turned off in System Settings is its own answer.
    expect(login).toContain('return ["available": true, "on": status == .enabled, "approval": status == .requiresApproval]')
    expect(login).toContain('return ["available": false, "on": false, "approval": false]')
    expect(read('src/lib/keyboard.ts')).toContain('export type LoginItem = { available: boolean; on: boolean; approval: boolean }')
    // Added and taken off through macOS, and nowhere else kept.
    expect(login).toContain('if on { try SMAppService.mainApp.register() } else { try SMAppService.mainApp.unregister() }')
    expect(login).not.toMatch(/UserDefaults[^\n]*login/i)
    // A refusal because it's turned off in System Settings is answered with the state, not as a failure; any other is a failure.
    expect(login).toMatch(/\} catch \{\n\s+\/\/[^\n]+\n\s+if SMAppService\.mainApp\.status != \.requiresApproval \{ return call\.reject\(error\.localizedDescription\) \}\n\s+\}\n\s+return call\.resolve\(loginState\)/)
    // Both behind the Mac's build and macOS 13: elsewhere there's nothing to ask.
    expect(found(login, /#if targetEnvironment\(macCatalyst\)\n\s+if #available\(macCatalyst 16\.0, \*\) \{/g)).toHaveLength(2)
    expect(login).toMatch(/#endif\n\s+call\.reject\("Not on this device\."\)/)
  })

  // As a window on an iPad, the system's controls lie in Nib's top-left corner.
  it('asks for the window controls the top safe area counts, on an iPad only, where the page keeps clear of that area', () => {
    expect(app('SceneDelegate.swift')).toMatch(
      /#if !targetEnvironment\(macCatalyst\)\n\s+@available\(iOS 26\.0, \*\)\n\s+func preferredWindowingControlStyle\(for windowScene: UIWindowScene\) -> UIWindowScene\.WindowingControlStyle \{\n\s+windowScene\.traitCollection\.userInterfaceIdiom == \.pad \? \.minimal : \.automatic\n\s+\}\n\s+#endif/,
    )
    for (const file of ['App.tsx', 'components/Library.tsx', 'components/Settings.tsx']) expect(read(`src/${file}`), file).toContain('pt-[env(safe-area-inset-top)]')
  })

  it('opens only the nib:// links the page knows', () => {
    const links = firsts(app('../NibWidgets/NibWidgets.swift'), /"(nib:\/\/[a-z-]+)"/g)
    for (const link of links) expect(linkAction(link)).not.toBeNull()
    expect(firsts(app('NibInboxPlugin.swift'), /url\.scheme == "(\w+)"/g)).toEqual(['nib'])
    expect(firsts(plist, /CFBundleURLSchemes<\/key>\s*<array>\s*<string>(\w+)</g)).toEqual(['nib'])
  })

  // Taken out in 1.21.0, at the owner's word (21 December): Shortcuts and Siri are offered nothing of Nib's. A widget's
  // own choice of book or note is an intent too, and only the widget's.
  it('offers Shortcuts and Siri nothing: no actions, and no phrases', () => {
    const swift = ['App', 'NibWidgets', 'NibShare'].flatMap((folder) =>
      readdirSync(new URL(`../ios/App/${folder}/`, import.meta.url)).filter((file) => file.endsWith('.swift')).map((file) => read(`ios/App/${folder}/${file}`)),
    )
    expect(swift.length).toBeGreaterThan(20)
    for (const code of swift) expect(code).not.toMatch(/AppShortcut|: AppIntent\b|: OpenIntent\b|INIntent|\.donate\(/)
    expect(firsts(swift.join('\n'), /struct (\w+): WidgetConfigurationIntent/g).sort()).toEqual(['ChooseBook', 'ChooseNote'])
    expect(pbxproj).not.toContain('NibIntents')
  })

  it('gives each thing in the Xcode project an id of its own: two files under one id, and only one of them is built', () => {
    const ids = firsts(pbxproj, /^\t\t([0-9A-F]{24}) (?:\/\* .*? \*\/ )?= \{/gm)
    expect(ids.length).toBeGreaterThan(100)
    expect(ids.filter((id, at) => ids.indexOf(id) !== at)).toEqual([])
  })

  it('offers the share sheet no note to add to while Lock Nib is on, and never more than the app means to', () => {
    // Whatever the page sends, none is kept while the lock is on; and those kept go as it's turned on.
    expect(app('NibInboxPlugin.swift')).toContain('NibInbox.setTargets(NibLock.shared.enabled ? [] : asked)')
    expect(app('NibLockPlugin.swift')).toContain('if turningOn { NibInbox.setTargets([]) }')
    expect(firsts(app('NibInbox.swift'), /static let maxTargets = (\d+)/g)).toEqual(firsts(read('src/lib/inbox.ts'), /const TARGETS = (\d+)/g))
    // The sheet reads that list and nothing of the library, and a capture says which of them it's for.
    const sheet = read('ios/App/NibShare/ShareViewController.swift')
    expect(sheet).toContain('private let targets = NibInbox.targets()')
    expect(sheet).toContain('try NibInbox.add(text: text.text ?? "", url: sharedURL, into: into?.id, files:')
    // Its own sheet: the system's compose sheet was handed the Save to row on iOS 27 and didn't draw it.
    expect(sheet).not.toContain('SLComposeServiceViewController {')
    expect(app('NibInbox.swift')).toContain('into: into.flatMap { validId($0) ? $0 : nil }')
    expect(app('NibInboxPlugin.swift')).toContain('if let into = capture.into { described["into"] = into }')
  })

  // Lock Nib's cover is its own window, up while locked and, in privacy mode, while the screen is recorded (not locked
  // then); and a share sheet or a picker is presented over Nib, out of the page's sight.
  it('puts the review ask to Apple only with Nib in front, its cover down and nothing presented over it, in Apple’s own words for it', () => {
    const review = found(app('NibStorePlugin.swift'), /@objc func review\(_ call: CAPPluginCall\) \{([\s\S]*?)\n {4}\}\n/g)[0][1]
    const [, guard, after] = found(review, /guard ([\s\S]*?) else \{ return call\.resolve\(\["asked": false\]\) \}([\s\S]*)/g)[0]
    for (const holds of ['!NibLock.shared.locked', '!NibLock.shared.covering', 'controller.presentedViewController == nil', 'scene.activationState == .foregroundActive']) expect(guard).toContain(holds)
    expect(after).toContain('AppStore.requestReview(in: scene)')
    expect(after).toContain('SKStoreReviewController.requestReview(in: scene)')
    expect(lockPlugin).toMatch(/var covering: Bool \{ cover\.map \{ !\$0\.isHidden \} \?\? false \}/)
  })

  it('takes into the share sheet what the app can keep: as many, as big, and pictures of the kinds a note holds', () => {
    const inbox = app('NibInbox.swift')
    const sheet = read('ios/App/NibShare/ShareViewController.swift')
    const plist = read('ios/App/NibShare/Info.plist')
    const most = firsts(inbox, /static let maxFiles = (\d+)/g)[0]
    expect(firsts(plist, /SupportsImageWithMaxCount<\/key>\s*<integer>(\d+)</g)).toEqual([most])
    expect(firsts(plist, /SupportsFileWithMaxCount<\/key>\s*<integer>(\d+)</g)).toEqual([most])
    // One file as big as the file store keeps, and no bigger.
    expect(firsts(inbox, /static let maxFile = (\d+) \* 1024 \* 1024/g).map(Number)).toEqual([MAX_FILE / 1024 / 1024])
    expect(sheet).toContain('size > NibInbox.maxFile ? "over 25 MB, the most Nib keeps of one file"')
    // A file that isn't a picture is an attachment, which is Plus: refused in the sheet without it.
    expect(sheet).toContain('!picture && !NibInbox.plus ? "attaching files is part of Nib Plus"')
    expect(sheet).toContain('files.filter { $0.refused == nil }')
    // Pictures as they come where a note holds that kind (lib/image), a JPEG made of any other.
    expect(firsts(sheet, /private static let kept: \[UTType\] = \[([^\]]+)\]/g)[0].toLowerCase().replace(/[. ]/g, '').split(',').sort()).toEqual(firsts(read('src/lib/image.ts'), /const IMAGE_TYPES = '([^']+)'/g)[0].split('|').sort())
    // The files go with their capture, and are the last thing written of it.
    expect(inbox).toMatch(/copyItem[\s\S]+JSONEncoder\(\)\.encode\(capture\)/)
    expect(inbox).toContain('if let files = filesFolder(id) { try? FileManager.default.removeItem(at: files) }')
  })

  it('has Safari hand the share sheet the page, a part of it kept only when asked for, more than a selection only with Plus, and none longer than Nib keeps', () => {
    const inbox = app('NibInbox.swift')
    const sheet = read('ios/App/NibShare/ShareViewController.swift')
    const plist = read('ios/App/NibShare/Info.plist')
    const script = read('ios/App/NibShare/Page.js')
    // Safari runs the script by its name, which has to be in the extension to be run.
    expect(firsts(plist, /NSExtensionJavaScriptPreprocessingFile<\/key>\s*<string>(\w+)</g)).toEqual(['Page'])
    expect(firsts(plist, /SupportsWebPageWithMaxCount<\/key>\s*<integer>(\d+)</g)).toEqual(['1'])
    expect(pbxproj).toMatch(/files = \(\s*\w+ \/\* Page\.js in Resources \*\/,/)
    expect(script).toContain('var ExtensionPreprocessingJS = new NibPage()')
    // As long a page as the script hands over, the inbox keeps; and only with the address it's the page of.
    expect(firsts(inbox, /static let maxPage = ([\d_]+)/g).map((n) => Number(n.replace(/_/g, '')))).toEqual(firsts(script, /NibPage\.LIMIT = (\d+)/g).map(Number))
    expect(inbox).toContain('page.flatMap { url != nil && part != nil && !$0.isEmpty && $0.utf16.count <= maxPage ? $0 : nil }')
    // The parts are the same four to the script, the sheet, the inbox and the app, the whole body being the script's `html`.
    const parts = firsts(inbox, /static let parts = \[([^\]]+)\]/g)[0].split(', ').map((part) => part.replace(/"/g, ''))
    expect(parts).toEqual(['selection', 'article', 'visible', 'whole'])
    expect(firsts(read('src/lib/inbox.ts'), /const PARTS = \[([^\]]+)\]/g)[0].replace(/'/g, '').split(', ')).toEqual(parts)
    expect(firsts(sheet, /private static let named = \[(.+)\]\n/g)[0].match(/\("(\w+)", /g)!.map((pair) => pair.slice(2, -3))).toEqual(parts)
    expect(sheet).toContain('for (part, key) in [("selection", "selection"), ("article", "article"), ("visible", "visible"), ("whole", "html")] {')
    for (const key of ['html', 'selection', 'article', 'visible']) expect(script).toMatch(new RegExp(`\\n    ${key}: NibPage\\.part\\(`))
    expect(inbox).toContain('let part = part.flatMap { parts.contains($0) ? $0 : nil }')
    // Saved only as the part chosen: the link alone unless something was selected, and nothing but a selection without Plus.
    expect(sheet).toContain('page: keep.flatMap { parts[$0] }, part: keep)')
    expect(sheet).toContain('keep = parts[Self.free] == nil ? nil : Self.free')
    expect(sheet).toContain('private static let free = "selection"')
    expect(sheet).toContain('let locked = part != nil && part != Self.free && !NibInbox.plus')
    expect(sheet).toContain('attributes: locked ? [.disabled] : []')
    expect(sheet.match(/\bkeep = /g)).toHaveLength(2)
    // What the script hands over is the page, not a file to attach.
    expect(sheet).toContain('if types.contains(where: { $0.conforms(to: .propertyList) }) { return nil }')
    expect(app('NibInboxPlugin.swift')).toContain('if let page = capture.page { described["page"] = page }')
    expect(app('NibInboxPlugin.swift')).toContain('if let part = capture.part { described["part"] = part }')
  })

  it('shows only what Nib made a copy of to open, in the one folder', () => {
    const folder = firsts(read('src/lib/files.ts'), /const OPENED = '(\w+)'/g)[0]
    expect(folder).toBe('opened')
    expect(app('NibPreviewPlugin.swift')).toContain(`appendingPathComponent("${folder}", isDirectory: true)`)
    // Both of its methods take a file by that check, and nothing by any other.
    expect(found(app('NibPreviewPlugin.swift'), /Self\.opened\(call\.getString\("uri"\)\)/g)).toHaveLength(2)
    expect(app('NibPreviewPlugin.swift')).not.toMatch(/getString\("path"\)|URL\(fileURLWithPath: (?!"\/dev\/null")/)
  })

  it('keeps exports in the one folder', () => {
    const folder = firsts(read('src/lib/exportFile.ts'), /const FOLDER = '(\w+)'/g)[0]
    for (const file of ['NibSavePlugin.swift', 'NibPdfPlugin.swift']) expect(app(file)).toContain(`appendingPathComponent("${folder}", isDirectory: true)`)
  })

  // The daily reminder has no snooze buttons: the device knows it by the start of its id, which is the page's to choose.
  // Turning Lock Nib on takes down what's already shown and renames what's waiting, the daily slot's too: an invitation may name a book.
  it('puts the daily slot’s line, as the page has it, on invitations waiting when Lock Nib is turned on', () => {
    const line = read('src/lib/dailyReminder.ts').match(/export const DAILY_TITLE = '([^']+)'/)![1]
    const plugin = app('NibRemindersPlugin.swift')
    expect(plugin).toContain(`private static let dailyLine = "${line}"`)
    expect(plugin).toContain('guard let names else { return true }')
    expect(app('NibLockPlugin.swift')).toContain('NibRemindersPlugin.retitle(nil,')
  })

  it('knows the daily reminder by the page’s own prefix', () => {
    const daily = read('src/lib/reminders.ts').match(/export const DAILY = '([^']+)'/)![1]
    expect(app('NibRemindersPlugin.swift')).toContain(`itemId.hasPrefix("${daily}")`)
  })

  // Said by name from the page, and back to it by `list`: one the device doesn't know is a reminder that rings once and is set again at every look.
  it('repeats a reminder in the four ways the page has', () => {
    const page = read('src/lib/reminders.ts').match(/REPEATS = \[([^\]]+)\]/)![1].split(',').map((word) => word.trim().replace(/'/g, ''))
    const device = app('NibRemindersPlugin.swift').match(/static let parts: \[String: Set<Calendar\.Component>\] = \[([\s\S]*?)\n    \]/)![1]
    expect(firsts(device, /"(\w+)": \[/g).sort()).toEqual([...page].sort())
    expect(page).toHaveLength(4)
  })

  // Matched by name on the page: one renamed turns a cancelled purchase into an error message, and a time that has passed into "Couldn't set the reminder."
  it.each([
    ['NibRemindersPlugin.swift', 'src/lib/reminders.ts'],
    ['NibStorePlugin.swift', 'src/lib/usePurchase.ts'],
    ['NibSavePlugin.swift', 'src/lib/download.ts'],
  ])('rejects from %s with the codes %s tells apart', (swift, file) => {
    // Each code once: a plugin can refuse two of its methods' calls for the same reason (NibReminders' `denied`).
    const codes = (found: string[]) => [...new Set(found)].sort()
    expect(codes(firsts(app(swift), /call\.reject\("[^"]*", "(\w+)"/g))).toEqual(codes(firsts(read(file), /\bcode === '(\w+)'/g)))
  })

  // A fresh install is told from an update by the library's mirror being there.
  it('looks for the mirror by the names it is written under', () => {
    const keychain = app('NibKeychainPlugin.swift')
    for (const file of [MIRROR_FILE, MIRROR_TEMP, MIRROR_DIR]) expect(keychain).toContain(`documents.appendingPathComponent("${file}")`)
  })

  // The audit of 2026-11-29: Capacitor handed the system any address the page went to or opened a window on: a
  // `shortcuts://`, another app's own, or on a Mac a `file:` that opens an app.
  it('hands the system only addresses of the web, mail, phone and messages, and the Mac App Store’s, and every one the page opens is among them', () => {
    const windowPlugin = app('NibWindowPlugin.swift')
    const schemes = firsts(windowPlugin, /static let outward: Set<String> = \[([^\]]+)\]/g)[0].split(', ').map((scheme) => scheme.replace(/"/g, ''))
    expect([...schemes].sort()).toEqual(['http', 'https', 'macappstore', 'mailto', 'sms', 'tel'])
    // Rate Nib, on a Mac and elsewhere; the Terms, privacy and help links; a report from a writing group; and a note's
    // links, of each kind the exports send out (lib/markdown `outward`).
    const opened = [writeReviewLink(true), writeReviewLink(false), TERMS_URL, PRIVACY_URL, INBOX_HELP_URL, report({ what: 'piece', name: 'Ann', group: 'g', member: 'm' }).href]
    const linked = ['http://example.com', 'https://example.com', 'mailto:ann@example.com', 'tel:+441234567890']
    for (const link of linked) expect(outward(link), link).toBe(true)
    for (const url of [...opened, ...linked]) expect(schemes, url).toContain(new URL(url).protocol.slice(0, -1))
    // Any other is stopped, gone to or opened in a window, which comes to the app by a way of its own.
    expect(windowPlugin).toContain('guard url.scheme == page.scheme else { return Self.goesOut(url) ? nil : true }')
    expect(found(main, /createWebViewWith configuration[^{]*\{([\s\S]*?)\n {4}\}/g)[0][1]).toContain('NibWindowPlugin.goesOut(url)')
  })

  // The audit of 2026-11-29 (M5): Capacitor gave the page the camera and the microphone whenever it asked. Nib's page
  // never asks: Attach a file's camera is the system's own picker, and a voice note is the app's own recorder.
  it('refuses the page the camera and the microphone, and hands all else the web view asks to Capacitor', () => {
    expect(page).not.toMatch(/getUserMedia|getDisplayMedia/)
    const asks = found(main, /final class PageAsks: NSObject, WKUIDelegate \{([\s\S]*?)\n\}\n/g)[0][1]
    expect(asks).toMatch(/requestMediaCapturePermissionFor[^{]*\{\s*decisionHandler\(\.deny\)\s*\}/)
    expect(asks).toContain('super.responds(to: aSelector) || capacitor?.responds(to: aSelector) == true')
    expect(asks).toContain('override func forwardingTarget(for aSelector: Selector!) -> Any? {')
    expect(main).toMatch(/pageAsks = PageAsks\(capacitor\.webViewDelegationHandler\)\n\s+webView\?\.uiDelegate = pageAsks/)
  })

  // The audit of 2026-11-29: the backup folder may be one the writer keeps their own files in, and the plugin wrote
  // over or removed any file in it the page named.
  it('writes and removes in the backup folder only files of the names Nib gives its own there', () => {
    const folder = app('NibFolderPlugin.swift')
    const rule = found(folder, /private static func nibs\(_ parts: \[String\]\) -> Bool \{([\s\S]*?)\n {4}\}/g)[0][1]
    expect(rule).toContain(`name == "${LIST}"`)
    const backup = new RegExp(firsts(rule, /range\(of: #"([^"]+)"#/g)[0])
    for (const name of [BACKUP, 'Nib backup 2.json']) expect(name).toMatch(backup)
    const [tops, endings] = firsts(rule, /\[("[^\]]+")\]\.contains/g).map((list) => list.replace(/"/g, '').split(', '))
    const doc = { type: 'doc', content: [{ type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Ideas' }] }] }
    const items = [{ kind: 'note' }, { kind: 'page', folder: 'The Lighthouse/Part One' }, { kind: 'page', screenplay: true }].map((fields) => ({ id: 'a', body: doc, ...fields }) as unknown as Item)
    for (const path of items.map(pathOf)) {
      expect(tops, path).toContain(path.split('/')[0])
      expect(endings, path).toContain(path.slice(path.lastIndexOf('.') + 1))
    }
    // Every file written, fresh or not, and every one removed.
    expect(found(folder, /Self\.nibs\(parts\)/g)).toHaveLength(2)
  })

  // The audit of 2026-11-29: only the page stood between the microphone and Nib away, or behind Lock Nib.
  it('starts a voice note only with Nib in front, its cover down', () => {
    const start = found(app('NibRecorderPlugin.swift'), /@objc func start\(_ call: CAPPluginCall\) \{([\s\S]*?)\n {4}\}\n/g)[0][1]
    const guard = found(start, /guard ([^\n]+\n?[^\n]*) else \{ return call\.reject\("[^"]+", "away"\) \}/g)[0][1]
    for (const holds of ['activationState == .foregroundActive', '!NibLock.shared.locked', '!NibLock.shared.covering']) expect(guard).toContain(holds)
    expect(start.indexOf('"away"')).toBeLessThan(start.indexOf('requestRecordPermission'))
  })

  // The audit of 2026-11-29: a recording is the writer's own voice, and its text, till its note is made, and one put
  // off stays; and one that can't be made into text can be deleted (lib/useVoiceNote).
  it('keeps recordings out of the device’s backups', () => {
    const recorder = app('NibRecorderPlugin.swift')
    const folder = found(recorder, /private static let recordings: URL\? = \{([\s\S]*?)\n {4}\}\(\)/g)[0][1]
    expect(folder).toContain('appendingPathComponent("Recordings", isDirectory: true)')
    expect(folder).toMatch(/isExcludedFromBackup = true[\s\S]*setResourceValues/)
  })

  // The audit of 2026-11-29: the widgets went on showing notes and books by their titles till Nib next left the front.
  it('takes the notes and books from the widgets as Lock Nib is turned on', () => {
    expect(lockPlugin).toMatch(/if turningOn, let shown = NibSnapshot\.read\(\) \{\n\s+NibSnapshot\.write\(shown\.withheld\)\n\s+WidgetCenter\.shared\.reloadAllTimelines\(\)/)
  })

  // The audit of 2026-11-29: on a Mac Nib stays the app in use while the screen is locked or asleep, so neither was away.
  it('counts the Mac’s screen locked or asleep, and the Mac asleep, as away, and their end as coming back, on the Mac only', () => {
    const [, names] = found(lockPlugin, /#if targetEnvironment\(macCatalyst\)\n((?:(?!#endif)[\s\S])*?private static let leaving[\s\S]*?)\n\s+#endif/g)[0]
    expect(firsts(names, /static let leaving = \[([^\]]+)\]/g)[0]).toBe('"com.apple.screenIsLocked", "NSWorkspaceScreensDidSleepNotification", "NSWorkspaceWillSleepNotification"')
    expect(firsts(names, /static let returning = \[([^\]]+)\]/g)[0]).toBe('"com.apple.screenIsUnlocked", "NSWorkspaceScreensDidWakeNotification", "NSWorkspaceDidWakeNotification"')
    // The system's own to everyone, as they come even with Nib not in front; the workspace's, AppKit's own.
    expect(names).toContain('suspensionBehavior: .deliverImmediately')
    expect(names).toContain('NSClassFromString("NSWorkspace")')
    // Away, as another app in front is, unless it is already; back only once the screen is unlocked too.
    const changed = found(names, /private func screenChanged\(_ name: String\) \{([\s\S]*?)\n {4}\}/g)[0][1]
    expect(changed).toMatch(/guard scene\?\.activationState == \.foregroundActive else \{ return \}\n\s+if Self\.leaving\.contains\(name\) \{ if awayAt == nil \{ sceneWillResignActive\(\) \} \}\n\s+else if !screenLocked \{ sceneDidBecomeActive\(\) \}/)
    expect(found(lockPlugin, /func sceneDidConnect\([^)]*\) \{([\s\S]*?)\n {4}\}/g)[0][1]).toMatch(/#if targetEnvironment\(macCatalyst\)\n\s+watchScreen\(\)\n\s+#endif/)
  })

  // The picks of 30 November, after the audit of 2026-11-29: what the page could still ask of the app with Nib away or
  // behind Lock Nib, or ask for at all.
  it('opens a window on an address only with Nib in front, its cover down, and Nib’s own open only on a tap', () => {
    const open = found(main, /createWebViewWith configuration[^{]*\{([\s\S]*?)\n {4}\}/g)[0][1]
    const guard = found(open, /guard ([\s\S]+?) else \{ return nil \}/g)[0][1]
    for (const holds of ['NibWindowPlugin.goesOut(url)', 'webView.window?.windowScene?.activationState == .foregroundActive', '!NibLock.shared.locked', '!NibLock.shared.covering']) expect(guard).toContain(holds)
    // Rate Nib (a row in Help & about and in Commands) and a blog post's Open it (its notice's button): each a tap.
    // The Terms and privacy are links, gone to, which Capacitor hands out only with Nib in front.
    expect(firsts(page, /window\.open\(([^,]+),/g).sort()).toEqual(['where.edit', 'writeReviewLink()'])
    expect(page).toContain("action: { label: 'Open it', run: () => void window.open(where.edit, '_blank') }")
    expect(firsts(page, /(\S+) rateNib\b/g).sort()).toEqual(['?', 'function', 'run:', '{'])
  })

  it('refuses the page the device’s motion and which way up it’s held, which it never asks for', () => {
    for (const text of [page, html]) expect(text).not.toMatch(/DeviceMotion|DeviceOrientation|devicemotion|deviceorientation/)
    const asks = found(main, /final class PageAsks: NSObject, WKUIDelegate \{([\s\S]*?)\n\}\n/g)[0][1]
    // WebKit's own words for it, or Swift takes it for another method and Capacitor's grant goes on answering.
    expect(asks).toMatch(/func webView\(_ webView: WKWebView, requestDeviceOrientationAndMotionPermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo, decisionHandler: @escaping \(WKPermissionDecision\) -> Void\) \{\s*decisionHandler\(\.deny\)\s*\}/)
  })

  it('reads in the backup folder only Nib’s list of its own files there', () => {
    const read_ = found(app('NibFolderPlugin.swift'), /@objc func read\(_ call: CAPPluginCall\) \{([\s\S]*?)\n {4}\}\n/g)[0][1]
    expect(read_).toMatch(/^\s+guard let path = call\.getString\("path"\), path == "([^"]+)",[^\n]* else \{ return call\.reject\(/)
    expect(firsts(read_, /path == "([^"]+)"/g)).toEqual([LIST])
    // The one file the page reads there.
    // Read twice: for the day's backup, and to take a note just locked out of the folder (lib/backupFolder `lockedOut`).
    expect([...new Set(firsts(page, /folderPlugin\.read\(\{ path: (\w+) \}\)/g))]).toEqual(['LIST'])
  })

  it('goes on with a paused voice note when asked only with Nib in front, its cover down; after a call, by itself', () => {
    const recorder = app('NibRecorderPlugin.swift')
    const resume = found(recorder, /@objc func resume\(_ call: CAPPluginCall\) \{([\s\S]*?)\n {4}\}\n/g)[0][1]
    const guard = found(resume, /guard ([^\n]+\n?[^\n]*) else \{ return call\.reject\("[^"]+", "away"\) \}/g)[0][1]
    for (const holds of ['activationState == .foregroundActive', '!NibLock.shared.locked', '!NibLock.shared.covering']) expect(guard).toContain(holds)
    expect(resume.indexOf('"away"')).toBeLessThan(resume.indexOf('goOn('))
    // A call's end, where iOS says the recording may go on, isn't the page asking: the writer's recording goes on,
    // in front or not, the screen locked or not, as it went on before the call.
    const ended = found(recorder, /case \.ended:([\s\S]*?)@unknown default:/g)[0][1]
    expect(ended).toMatch(/guard options\.contains\(\.shouldResume\), recording\.interrupted else \{ return \}\n\s+try\? self\.goOn\(recording\)/)
  })
})

describe('the Mac menu', () => {
  const ids = firsts(menu, /\b(?:item|key)\("[^"]+", "([a-z-]+)"/g)

  // Each sends the id of a palette command or a format, or one App's `menu` handles itself; one that resolves to nothing does nothing, without a word.
  it('names only commands the page has', () => {
    const app_ = read('src/App.tsx')
    const own = app_.slice(app_.indexOf('menu.current = (id) =>'), app_.indexOf('const command = buildCommands()'))
    // The palette's rows: App's, and those each feature adds to them.
    const rows = ['src/App.tsx', 'src/components/useBack.tsx', 'src/lib/useVoiceNote.ts', 'src/components/useDocumentReminder.tsx', 'src/components/useRewardSheets.tsx', 'src/components/useTabs.tsx', 'src/lib/useTheme.ts', 'src/share/useSharing.tsx'].map(read).join('\n')
    const known = new Set([
      ...firsts(rows, /\bid: '([a-z-]+)'/g),
      ...firsts(own, /\bid === '([a-z-]+)'/g),
      ...RICH_FORMATS.map((format) => `export-${format}`),
      ...NAMED.map((one) => `theme-${one.id}`),
      ...FORMATS.map((format) => format.id),
    ])
    expect(ids.filter((id) => !known.has(id))).toEqual([])
    expect(app_).toContain('id: `export-${format}`')
    expect(rows).toContain('id: `theme-${one.id}`')
  })

  // ⌘T is the system's Show Fonts until the Format menu's own items are replaced. A group holding a shortcut that's taken
  // isn't put in at all: in a Mac build, New Tab beside New Note took New Note and New Page out of the File menu with it.
  it('puts New Tab in only after the Format menu is replaced', () => {
    const replaced = menu.indexOf('builder.replaceChildren(ofMenu: .format)')
    expect(replaced).toBeGreaterThan(-1)
    expect(menu.indexOf('"tab-new"')).toBeGreaterThan(replaced)
    expect(menu.indexOf('"new-note"')).toBeLessThan(replaced)
  })

  // Winter is earned on Christmas Day (lib/rewards), and has never been in the menu.
  it('lists every named theme but Winter, by the name the page gives it', () => {
    const listed = found(menu, /item\("([^"]+)", "theme-([a-z-]+)"\)/g)
      .map((match) => [match[1], match[2]])
      .filter(([, id]) => !['light', 'dark', 'system'].includes(id))
    expect(listed).toEqual(NAMED.filter((one) => one.id !== WINTER).map((one) => [one.label, one.id]))
  })
})

describe('the themes before the first paint', () => {
  const pattern = (name: string) => found(html, new RegExp(`var ${name} = /\\^\\(([^)]+)\\)\\$/`, 'g'))[0][1].split('|').sort()

  it('knows every named theme, and which are dark', () => {
    expect(pattern('named')).toEqual(NAMED.map((one) => one.id).sort())
    expect(pattern('darkNamed')).toEqual(NAMED.filter((one) => one.dark).map((one) => one.id).sort())
  })
})

describe('the launch frame', () => {
  const css = read('src/index.css')
  const inside = (block: string, name: string) => found(css, new RegExp(`${block} \\{[^}]*--color-${name}: (#[0-9a-f]{6})`, 'g'))[0][1]
  const light = { shell: inside('@theme', 'shell'), ink: inside('@theme', 'ink') }
  const dark = { shell: inside('\\.dark', 'shell'), ink: inside('\\.dark', 'ink') }

  it('has the shell lib/theme has', () => {
    expect(light.shell).toBe(SHELL.light)
    expect(dark.shell).toBe(SHELL.dark)
  })

  it('has the same colours over the web view, as fractions of 255', () => {
    const colors = found(main, /UIColor\(red: (\d+) \/ 255, green: (\d+) \/ 255, blue: (\d+) \/ 255, alpha: 1\)/g).map((match) => `#${match.slice(1, 4).map((part) => Number(part).toString(16).padStart(2, '0')).join('')}`)
    expect(colors).toEqual([dark.shell, light.shell])
  })

  it('has the same colours on the lock cover', () => {
    const pairs = found(lockPlugin, /userInterfaceStyle == \.dark \? Self\.color\("(#\w+)"\)! : Self\.color\("(#\w+)"\)!/g).map((match) => [match[1], match[2]])
    expect(pairs).toEqual([
      [dark.shell, light.shell],
      [dark.ink, light.ink],
    ])
  })

  it('has the same colours on the loading screen and in the manifest', () => {
    for (const said of [`content="${light.shell}"`, `themeColor.content = '${dark.shell}'`, `background: ${light.shell};`, `fill: ${light.ink};`, `background: ${dark.shell};`, `fill: ${dark.ink};`, `var(--color-shell, ${light.shell})`, `var(--color-ink, ${light.ink})`]) {
      expect(html).toContain(said)
    }
    const vite = read('vite.config.ts')
    expect(vite).toContain(`background_color: '${light.shell}'`)
    expect(vite).toContain(`theme_color: '${light.shell}'`)
  })

  // The system's launch screen can't know of Lock Nib, Inkwell or Plus: its white nib went to a blue Inkwell on a locked
  // launch, between a blue app icon and the cover (the owner's recording, 13 December 2026). Only paper now, and what
  // comes next comes in: the loading screen's nib, or the cover's.
  it('has no nib on the launch screen nor on the frame laid over the web view, and what follows them comes in', () => {
    expect(read('ios/App/App/Base.lproj/LaunchScreen.storyboard')).not.toContain('LaunchMark')
    expect(main).not.toContain('LaunchMark')
    expect(html).toMatch(/#nib-opening:not\(\.locked\) \.nib-mark \{\s*animation: nib-in /)
    expect(lockPlugin).toMatch(/if arriving, m > 0 \{\s*nib\.alpha = 0/)
  })

  it('has the nib the same size on the lock cover as on the loading screen', () => {
    const [, width, height] = found(lockPlugin, /nib\.widthAnchor\.constraint\(equalToConstant: (\d+)\),\s*nib\.heightAnchor\.constraint\(equalToConstant: (\d+)\)/g)[0]
    expect(html).toMatch(new RegExp(`\\.nib-mark \\{\\s*width: ${width}px;\\s*height: ${height}px;`))
  })
})

// Seen on iOS 27 in the simulator and on a bare page in Safari, 2026-11-22: a word whose case changes in place while its
// line is shown in capitals (text-transform) goes on being drawn in its old case once the line isn't. A change of display
// with the change of element makes WebKit draw the text afresh.
describe('a screenplay’s lines in capitals', () => {
  it('are flow-root, so a line that leaves capitals is drawn as its text is', () => {
    const css = read('src/index.css')
    expect(css).toMatch(/\.nib-screenplay :is\(\.nib-sp-scene, \.nib-sp-character, \.nib-sp-transition\) \{\s*display: flow-root;/)
    for (const element of ['scene', 'character', 'transition']) expect(css).toMatch(new RegExp(`\\.nib-sp-${element} \\{[^}]*text-transform: uppercase`))
  })
})
