import type { Feature, Features } from './features'

/**
 * Whose each of Commands' rows is, by its id, for those that are a feature's
 * way in (lib/features): with the feature off the row goes, and with it its
 * shortcut and its place in the Mac's menus, which both run a row by its id
 * (App `buildCommands`). A row that ends or undoes what's already going
 * stays: there has to be a way to stop a reading or a sprint begun before the
 * switch was turned off. So does one that is the way to what's already
 * there, which says so itself (`kept`): a reminder set is still changed and
 * taken off, a draft shared still stopped, a group joined still left.
 */
const WHOSE: Record<string, Feature> = {
  'new-screenplay': 'screenplays',
  'voice-note': 'voiceNotes',
  'from-template': 'templates',
  'save-template': 'templates',
  remind: 'reminders',
  expiry: 'reminders',
  'tab-new': 'tabs',
  'tab-open': 'tabs',
  beside: 'tabs',
  'read-aloud': 'readAloud',
  'style-check': 'styleCheck',
  'note-to-self': 'notesToSelf',
  'notes-to-self': 'notesToSelf',
  'focus-sounds': 'focusSounds',
  goal: 'sprints',
  sprint: 'sprints',
  'share-draft': 'shareDraft',
  'reader-notes': 'shareDraft',
  groups: 'groups',
  'share-group': 'groups',
  submissions: 'submissions',
  'submissions-here': 'submissions',
  'send-to-blog': 'blog',
  stampbook: 'stamps',
  christmas: 'stamps',
}

/** The feature a row is the way into, if it's one's: a sprint of any length is sprints'. */
export function featureOfCommand(id: string): Feature | undefined {
  return WHOSE[id] ?? (/^sprint-\d+$/.test(id) ? 'sprints' : undefined)
}

/** The rows left with these features on. */
export function withFeatures<Row extends { id: string; kept?: boolean }>(rows: Row[], features: Features): Row[] {
  return rows.filter((row) => {
    const feature = featureOfCommand(row.id)
    return feature === undefined || features[feature] || row.kept === true
  })
}
