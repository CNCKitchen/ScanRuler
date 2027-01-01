// SPDX-License-Identifier: AGPL-3.0-only
// What the imprint owes the libraries this workspace ships.

import { useT } from '../useT'

export function MeshNotices() {
  const t = useT()
  return (
    <p>
      {t.rich('mesh.notices.libraries', undefined, {
        meshoptimizer: (name) => (
          <a href="https://github.com/zeux/meshoptimizer" target="_blank" rel="noopener noreferrer">
            {name}
          </a>
        ),
        manifold: (name) => (
          <a href="https://github.com/elalish/manifold" target="_blank" rel="noopener noreferrer">
            {name}
          </a>
        ),
      })}
    </p>
  )
}
