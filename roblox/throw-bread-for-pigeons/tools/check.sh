#!/bin/bash
# Runs every automatic check and builds the place file.
#   tools/check.sh            (from the game folder)
# Needs: luau + luau-analyze (github.com/luau-lang/luau), rojo (cargo install rojo), optional luau-lsp.
set -u
cd "$(dirname "$0")/.."
TOOLS="${LUAU_TOOLS:-}"
LUAU="${TOOLS:+$TOOLS/}luau"
ANALYZE="${TOOLS:+$TOOLS/}luau-analyze"
LSP="${LUAU_LSP:-luau-lsp}"
status=0
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

echo "== unit tests"
for t in tests/test_*.luau; do
  "$LUAU" "$t" || status=1
done

echo "== syntax + lint (luau-analyze, all files)"
# --annotate=none keeps output short; strict files are checked strictly, others non-strictly.
find src -name '*.luau' | sort > "$TMP/files.txt"
"$ANALYZE" --formatter=plain $(cat "$TMP/files.txt") > "$TMP/analyze.txt" 2>&1
# Roblox globals (game, workspace, Instance, ...) are unknown to plain luau-analyze; only report real syntax errors here.
grep -E "SyntaxError" "$TMP/analyze.txt" && status=1 || echo "no syntax errors"

# Roblox API types for luau-lsp (big file, so it is downloaded instead of kept in git)
if command -v "$LSP" >/dev/null 2>&1 && [ ! -f tools/globalTypes.d.luau ]; then
  curl -fsSL -o tools/globalTypes.d.luau     https://raw.githubusercontent.com/JohnnyMorganz/luau-lsp/main/scripts/globalTypes.d.luau || rm -f tools/globalTypes.d.luau
fi
if command -v "$LSP" >/dev/null 2>&1 && [ -f tools/globalTypes.d.luau ]; then
  echo "== Roblox type check (luau-lsp)"
  rojo sourcemap default.project.json --output sourcemap.json >/dev/null
  "$LSP" analyze --definitions=tools/globalTypes.d.luau --sourcemap=sourcemap.json --base-luaurc=.luaurc src > "$TMP/lsp.txt" 2>&1
  lsp_status=$?
  grep -v "^$" "$TMP/lsp.txt" | head -80
  [ $lsp_status -ne 0 ] && status=1
fi

echo "== build place file"
rojo build default.project.json --output "${PLACE_OUT:-Game.rbxlx}" || status=1

[ $status -eq 0 ] && echo "ALL CHECKS PASSED" || echo "SOME CHECKS FAILED"
exit $status
