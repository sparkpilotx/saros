#!/usr/bin/env bash
set -euo pipefail

readonly CI_MISE_VERSION="2026.12.14"

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
min_mise_version="$(
  sed -n 's/^[[:space:]]*min_version[[:space:]]*=[[:space:]]*"\([^"]*\)".*/\1/p' "${repo_root}/mise.toml" | head -n 1
)"
if [[ -z "${min_mise_version}" ]]; then
  printf 'Failed to read min_version from %s/mise.toml\n' "${repo_root}" >&2
  exit 1
fi

version_ge() {
  awk -v actual="$1" -v minimum="$2" '
    BEGIN {
      sub(/^v/, "", actual)
      sub(/^v/, "", minimum)
      actual_pre = (actual ~ /-/)
      minimum_pre = (minimum ~ /-/)
      sub(/-.*$/, "", actual)
      sub(/-.*$/, "", minimum)
      if (actual !~ /^[0-9]+(\.[0-9]+)*$/ || minimum !~ /^[0-9]+(\.[0-9]+)*$/) {
        exit 1
      }
      na = split(actual, a, ".")
      nb = split(minimum, b, ".")
      n = (na > nb) ? na : nb
      for (i = 1; i <= n; i++) {
        va = (i <= na) ? a[i] + 0 : 0
        vb = (i <= nb) ? b[i] + 0 : 0
        if (va > vb) exit 0
        if (va < vb) exit 1
      }
      if (actual_pre && !minimum_pre) exit 1
      exit 0
    }
  '
}

installed_mise_version() {
  local output
  output="$("$1" --version 2>/dev/null || true)"
  awk 'NR == 1 { print $1 }' <<<"${output}"
}

# Scope PATH to this bootstrap process so ~/.bashrc stays untouched.
export PATH="${HOME}/.local/bin:${PATH}"

mise_bin="$(command -v mise || true)"
mise_version=""
if [[ -n "${mise_bin}" ]]; then
  mise_version="$(installed_mise_version "${mise_bin}")"
fi

if [[ -z "${mise_bin}" ]] || ! version_ge "${mise_version}" "${min_mise_version}"; then
  curl -fsSL https://mise.run | MISE_VERSION="${CI_MISE_VERSION}" MISE_INSTALL_PATH="${HOME}/.local/bin/mise" sh
  hash -r
  mise_bin="$(command -v mise || true)"
  if [[ -n "${mise_bin}" ]]; then
    mise_version="$(installed_mise_version "${mise_bin}")"
  fi
fi

if [[ -z "${mise_bin}" ]] || ! version_ge "${mise_version}" "${min_mise_version}"; then
  printf 'Expected Mise >= %s, found %s (%s)\n' "${min_mise_version}" "${mise_version:-none}" "${mise_bin:-not found}" >&2
  exit 1
fi

cd "${repo_root}"
"${mise_bin}" trust --all
"${mise_bin}" install --locked
"${mise_bin}" exec -- pnpm install --frozen-lockfile

if [[ -z "$(git config --get core.hooksPath || true)" ]]; then
  git config --local core.hooksPath .githooks
fi
