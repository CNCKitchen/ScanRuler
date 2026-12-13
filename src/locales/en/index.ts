// SPDX-License-Identifier: AGPL-3.0-only
// English: the words the app is written in, and what every other language is
// a translation of. One file per part of the app, one entry per sentence —
// see src/i18n/index.ts for what an entry may be, and docs/translating.md.

import align from './align'
import common from './common'
import construct from './construct'
import deviation from './deviation'
import dimension from './dimension'
import draft from './draft'
import files from './files'
import flat from './flat'
import history from './history'
import panel from './panel'
import section from './section'
import settings from './settings'
import shell from './shell'
import stage from './stage'
import thickness from './thickness'

export default {
  ...common,
  ...panel,
  ...construct,
  ...draft,
  ...dimension,
  ...align,
  ...section,
  ...stage,
  ...history,
  ...shell,
  ...settings,
  ...files,
  ...flat,
  ...deviation,
  ...thickness,
} as const
