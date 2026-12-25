import { act, fireEvent, screen, within } from '@testing-library/react'

/** For tests: the ••• menu (components/NoteMenu), as a writer goes through it. */
export const menu = () => within(screen.getByRole('dialog', { name: /^(Note|Page) menu$/ }))
const row = (id: string) => document.querySelector<HTMLElement>(`.nib-features [data-row="${id}"]`)!

/** The open note's or page's, from its button over the writing. */
export const openNoteMenu = () => act(async () => void fireEvent.click(document.querySelector('main button[aria-haspopup="dialog"][aria-label$=" menu"]')!))

/** Commands, as a touch screen opens them: from the foot of that menu. */
export async function openCommands() {
  await openNoteMenu()
  await act(async () => void fireEvent.click(row('all')))
}

/** A card's own menu, and one of its rows, by lib/noteMenu's id; one in a list, after the row that opens it. */
export async function onCard(title: string | RegExp, ...ids: string[]) {
  const button = await screen.findByLabelText(typeof title === 'string' ? `Menu for ${title}` : title)
  await act(async () => void fireEvent.click(button))
  for (const id of ids) await act(async () => void fireEvent.click(row(id)))
}
export const trashCard = (title: string | RegExp = /^Menu for /) => onCard(title, 'trash-this')

/** Back to the library from a note, where its cards are. */
export const backToLibrary = () => act(async () => void fireEvent.click(within(screen.getByRole('main')).getByRole('button', { name: /^(Notes|Pages)$/ })))
