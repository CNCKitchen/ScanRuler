// SPDX-License-Identifier: AGPL-3.0-only
// Mesh Tools: the words in English, what every other language is a translation of — see docs/translating.md.

import panel from './panel'
import bores from './bores'
import toolsA from './toolsA'
import toolsB from './toolsB'

export default {
  ...panel,
  ...toolsA,
  ...toolsB,
  ...bores,
} as const
