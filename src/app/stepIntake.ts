// SPDX-License-Identifier: AGPL-3.0-only
// Workspaces that take a STEP file in as bodies of their own. A workspace
// that models bodies registers here, from its plugin's install(); one that
// makes a STEP file hands it over to one of them and opens that workspace,
// without either knowing the other. The app itself takes none.

import type { Words } from '../i18n'

export interface StepIntake {
  /** The workspace the file is brought into, by its id. */
  workspace: string
  /** Take the file in, as the workspace's own import of a file chosen
   *  would: null when it did, or why it cannot now. Opening the workspace
   *  is the caller's to do. */
  take(name: string, text: string): Words | null
}

const intakes = new Map<string, StepIntake>()

/** Add a workspace's intake; one per workspace. The returned function takes
 *  it out again. */
export function registerStepIntake(intake: StepIntake): () => void {
  if (intakes.has(intake.workspace)) throw new Error(`The workspace "${intake.workspace}" already takes STEP files in.`)
  intakes.set(intake.workspace, intake)
  return () => {
    if (intakes.get(intake.workspace) === intake) intakes.delete(intake.workspace)
  }
}

/** Every workspace that takes STEP files in. */
export function stepIntakes(): StepIntake[] {
  return [...intakes.values()]
}
