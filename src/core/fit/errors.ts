// SPDX-License-Identifier: AGPL-3.0-only
import { MessageError, msg, type Message } from '../../i18n'

/** A fit that could not be pinned down from where the user clicked. Its words
 *  are shown to the user, in the language on screen, so they say what to try
 *  instead. Text given as it is — a reason written in an agent's terms, a
 *  plugin's own — is said as written. */
export class FitError extends MessageError {
  constructor(words: Message | string) {
    super(typeof words === 'string' ? msg('fit.verbatim', { text: words }) : words)
  }
}
