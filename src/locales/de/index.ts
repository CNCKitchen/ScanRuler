// SPDX-License-Identifier: AGPL-3.0-only
// Deutsch. Dieselben Schlüssel wie src/locales/en, Datei für Datei.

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
}
