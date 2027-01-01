// SPDX-License-Identifier: AGPL-3.0-only
// The plugin's words: plugins/mesh-tools/locales, one folder per language, added
// beside the app's (src/i18n). msg() makes a message of one of the plugin's
// keys or the app's, anywhere — core, the worker, a store; a component takes
// t from useT (./useT), which is kept apart so that the worker does not
// carry React. Every key here starts with `mesh.`.

import { pluginWords } from '../../src/i18n'
import en from './locales/en'

export const msg = pluginWords(en, import.meta.glob(['./locales/*/index.ts', '!./locales/en/index.ts']))
