// SPDX-License-Identifier: AGPL-3.0-only
// t for the plugin's components: its own keys and the app's, in the language
// on screen — see src/i18n/react.tsx.

import type { En } from '../../src/i18n'
import { useT as useAppT } from '../../src/i18n/react'
import './words'
import type en from './locales/en'

export const useT = () => useAppT<En & typeof en>()
