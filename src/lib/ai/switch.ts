// The one switch for paid AI. Off unless AI_CALLS is exactly "on".
//
// A key being present is not consent to spend on it: a revoked or forgotten key
// can sit in an environment for months. With the switch off, anthropicClient()
// refuses to make a client, so no code path can reach a paid model by accident.

export function aiEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.AI_CALLS === 'on'
}

export class AiSwitchedOffError extends Error {
  constructor() {
    super('AI is switched off (AI_CALLS is not "on").')
    this.name = 'AiSwitchedOffError'
  }
}
