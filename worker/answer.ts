/** What a Durable Object answers a request with, for the route that asked to pass on or look at. */
export type Call = { status: number; body: unknown }

export const ok = (body: unknown): Call => ({ status: 200, body })

/** A request refused, and the status it's refused with; and why, in a word the app can go by, where it needs one. */
export class Refused extends Error {
  readonly status: number
  readonly code?: string

  constructor(status: number, message: string, code?: string) {
    super(message)
    this.status = status
    if (code !== undefined) this.code = code
  }
}

/** What `act` answers, or what it was refused with. */
export async function answered(act: () => Call | Promise<Call>): Promise<Call> {
  try {
    return await act()
  } catch (error) {
    if (error instanceof Refused) return { status: error.status, body: { error: error.message, ...(error.code === undefined ? {} : { code: error.code }) } }
    throw error
  }
}
