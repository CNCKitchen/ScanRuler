// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Stefan Hermann (CNC Kitchen) <stefan@cnckitchen.com>

// Imprint (Impressum) + privacy policy — German legal requirement
// (§ 5 DDG / Art. 13 DSGVO). Opened from the status strip.

import { Fragment, type ReactNode } from 'react'
import { plugins } from '../plugins/registry'
import { useStore } from '../state/store'
import { APP_VERSION } from '../version'
import { useModal } from './modalFocus'
import { useT } from '../i18n/react'
import { focus, keepsOnDevice } from '../app/focus'

/** Who answers for the site, as the law wants it written: the same in every language. */
const ADDRESS = ['CNC Kitchen', 'Stefan Hermann', 'Bahnhofstr. 2', '88145 Hergatz'] // i18n-ok: a name and an address
const MAIL = 'contact@cnckitchen.com'
const ODR = 'ec.europa.eu/consumers/odr'

export function ImprintModal() {
  const open = useStore((s) => s.imprintOpen)
  const close = useStore((s) => s.openImprint)
  const t = useT()

  // Escape closes it; the focus is in it while it is open (modalFocus).
  const dialog = useModal(open, () => close(false))

  if (!open) return null
  // The plugins' notices on the third-party software they ship.
  const notices = plugins().flatMap((p) => (p.notices ? [{ id: p.id, Notices: p.notices }] : []))
  // Part of a site with an imprint and a privacy policy of its own
  // (app/focus.ts): what this window owes is the version and the notices on
  // the software it ships; for the rest it points at the site's pages.
  const legal = focus()?.legal
  if (legal) {
    const page = (href: string) => (c: ReactNode) => (
      <a href={href} target="_blank" rel="noopener">
        {c}
      </a>
    )
    return (
      <div className="modalback" onClick={() => close(false)}>
        <div
          ref={dialog}
          className="modal imprint"
          data-test="imprint-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="imprint-title"
          tabIndex={-1}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="modalhead">
            <h2 id="imprint-title">{t('imprint.title')}</h2>
            <button className="x" onClick={() => close(false)} aria-label={t('common.close')}>
              ×
            </button>
          </div>
          <p className="dim" data-test="imprint-version">
            {t('imprint.version.tool', { name: focus()!.brand.name, version: APP_VERSION })}
          </p>
          <p data-test="imprint-site">
            {t.rich('imprint.site', { site: legal.site }, { imprint: page(legal.imprint), privacy: page(legal.privacy) })}
          </p>
          <p>{t(keepsOnDevice() ? 'imprint.site.local' : 'imprint.site.local.nothingKept')}</p>
          {notices.length > 0 && (
            <>
              <h3>{t('imprint.thirdParty')}</h3>
              {notices.map(({ id, Notices }) => (
                <Notices key={id} />
              ))}
            </>
          )}
        </div>
      </div>
    )
  }
  return (
    <div className="modalback" onClick={() => close(false)}>
      <div
        ref={dialog}
        className="modal imprint"
        data-test="imprint-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="imprint-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modalhead">
          <h2 id="imprint-title">{t('imprint.title')}</h2>
          <button className="x" onClick={() => close(false)} aria-label={t('common.close')}>
            ×
          </button>
        </div>
        <p className="dim" data-test="imprint-version">
          {t('imprint.version', { version: APP_VERSION })}
        </p>

        <h3>{t('imprint.imprint')}</h3>
        <p>
          {ADDRESS.map((line) => (
            <Fragment key={line}>
              {line}
              <br />
            </Fragment>
          ))}
          {t('imprint.country')}
        </p>
        <p>
          {t.rich('imprint.email', undefined, { mail: <a href="mailto:contact@cnckitchen.com">{MAIL}</a> })}
          <br />
          {t.rich('imprint.phone', undefined, { phone: <a href="tel:+491752011824">+49 175 2011824</a> })}
          <br />
          <span className="dim">{t('imprint.phone.note')}</span>
        </p>
        <p>
          {t.rich('imprint.odr', undefined, {
            odr: (
              <a href="https://ec.europa.eu/consumers/odr" target="_blank" rel="noopener noreferrer">
                {ODR}
              </a>
            ),
          })}
        </p>

        {notices.length > 0 && (
          <>
            <h3>{t('imprint.thirdParty')}</h3>
            {notices.map(({ id, Notices }) => (
              <Notices key={id} />
            ))}
          </>
        )}

        <h3>{t('imprint.privacy')}</h3>
        <p>{t('imprint.responsible')}</p>
        <ul>
          <li>
            {t.rich('imprint.hosting', undefined, {
              policy: (c) => (
                <a href="https://www.cloudflare.com/privacypolicy/" target="_blank" rel="noopener noreferrer">
                  {c}
                </a>
              ),
            })}
          </li>
          <li>{t('imprint.local')}</li>
          <li>{t('imprint.storage')}</li>
          <li>{t.rich('imprint.links')}</li>
          <li>{t('imprint.noTracking')}</li>
          <li>{t('imprint.external')}</li>
          <li>{t('imprint.rights')}</li>
        </ul>
      </div>
    </div>
  )
}
