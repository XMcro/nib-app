import { describe, expect, it } from 'vitest'
import { featureOfCommand, withFeatures } from './featureCommands'
import { DEFAULT_FEATURES, FEATURES, TYPE_FEATURES, type Features } from './features'

const rows = (...ids: string[]) => ids.map((id) => ({ id }))
const left = (ids: string[], features: Features) => withFeatures(rows(...ids), features).map((row) => row.id)
const none = Object.fromEntries(FEATURES.map((feature) => [feature, false])) as Features

describe('Commands’ rows, with features turned off', () => {
  it('lose each feature’s ways in, and keep everything that is no feature’s', () => {
    const ids = ['new-note', 'new-page', 'voice-note', 'from-template', 'focus', 'remind', 'expiry', 'read-aloud', 'style-check', 'notes-to-self', 'focus-sounds', 'goal', 'sprint', 'sprint-25', 'share-draft', 'groups', 'submissions', 'send-to-blog', 'tab-new', 'beside', 'stampbook', 'export-one', 'trash', 'history']
    expect(left(ids, none)).toEqual(['new-note', 'new-page', 'focus', 'export-one', 'trash', 'history'])
    expect(left(ids, { ...none, sprints: true })).toEqual(['new-note', 'new-page', 'focus', 'goal', 'sprint', 'sprint-25', 'export-one', 'trash', 'history'])
  })

  it('keep the ways to stop what’s already going, and to get about among tabs already open', () => {
    expect(left(['read-stop', 'sprint-end', 'tab-close', 'tab-next', 'tab-previous', 'beside-swap', 'vault-unlock'], none)).toEqual(['read-stop', 'sprint-end', 'tab-close', 'tab-next', 'tab-previous', 'beside-swap', 'vault-unlock'])
  })

  it('are all there for a writer from before the switches, but the Stampbook’s', () => {
    const ids = ['voice-note', 'remind', 'read-aloud', 'groups', 'send-to-blog', 'stampbook', 'christmas']
    expect(left(ids, DEFAULT_FEATURES)).toEqual(['voice-note', 'remind', 'read-aloud', 'groups', 'send-to-blog'])
    expect(left(ids, TYPE_FEATURES.notes)).toEqual(['voice-note', 'remind'])
  })

  it('keep the way to what’s already there, which says so itself', () => {
    const rows = [{ id: 'remind', kept: true }, { id: 'expiry' }, { id: 'share-draft', kept: false }, { id: 'groups', kept: true }, { id: 'new-note' }]
    expect(withFeatures(rows, none).map((row) => row.id)).toEqual(['remind', 'groups', 'new-note'])
  })

  it('names the feature a row is the way into', () => {
    expect(featureOfCommand('sprint-10')).toBe('sprints')
    expect(featureOfCommand('sprint-end')).toBeUndefined()
    expect(featureOfCommand('new-note')).toBeUndefined()
  })
})
