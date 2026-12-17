#!/usr/bin/env bash
# One-time GitHub setup for Madar. Safe to re-run.
#   labels · repo secrets · webhook · branch ruleset on main
# Requires: gh auth login (as a repo admin) and a filled .env
set -euo pipefail
cd "$(dirname "$0")/.."

getenv() { # read KEY from env, then .env, then .env.local
  local v="${!1:-}"
  for f in .env .env.local; do
    if [ -z "$v" ] && [ -f "$f" ]; then v="$(grep -E "^$1=" "$f" | head -1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//')"; fi
  done
  printf '%s' "$v"
}

OWNER="$(getenv GITHUB_OWNER)"; REPO="$(getenv GITHUB_REPO)"
if [ -z "$OWNER" ] || [ -z "$REPO" ]; then
  slug="$(gh repo view --json nameWithOwner -q .nameWithOwner)"; OWNER="${slug%%/*}"; REPO="${slug##*/}"
fi
R="$OWNER/$REPO"
echo "Repository: $R"

echo "→ labels"
gh label create "madar:approved" --repo "$R" --color 0f766e --description "Approved by an admin in Madar; the AI developer implements it" --force
gh label create "risk:small"     --repo "$R" --color 22c55e --description "Small, low-risk change" --force
gh label create "risk:sensitive" --repo "$R" --color f59e0b --description "Sensitive change; needs code-owner review" --force

echo "→ secrets"
ANTHROPIC_API_KEY="$(getenv ANTHROPIC_API_KEY)"; BOT="$(getenv GITHUB_BOT_TOKEN)"
[ -n "$ANTHROPIC_API_KEY" ] && printf '%s' "$ANTHROPIC_API_KEY" | gh secret set ANTHROPIC_API_KEY --repo "$R" || echo "  ! ANTHROPIC_API_KEY missing in .env"
# MADAR_BOT_TOKEN makes the AI developer open PRs as that account. Only use it for a separate bot
# account: if it is the reviewer's own token, the reviewer could never approve those PRs.
# Without it, PRs are opened by the Claude GitHub App (claude[bot]), which also triggers CI.
if [ -n "$BOT" ]; then
  BOT_LOGIN="$(GH_TOKEN="$BOT" gh api user --jq .login 2>/dev/null || true)"
  ME="$(gh api user --jq .login)"
  if [ -n "$BOT_LOGIN" ] && [ "$BOT_LOGIN" != "$ME" ]; then
    printf '%s' "$BOT" | gh secret set MADAR_BOT_TOKEN --repo "$R"
  else
    echo "  · GITHUB_BOT_TOKEN belongs to $ME (the reviewer) — not setting MADAR_BOT_TOKEN; the Claude GitHub App opens PRs"
    gh secret delete MADAR_BOT_TOKEN --repo "$R" >/dev/null 2>&1 || true
  fi
else
  echo "  ! GITHUB_BOT_TOKEN missing in .env"
fi

echo "→ webhook"
APP_URL="$(getenv PRODUCTION_URL)"; [ -z "$APP_URL" ] && APP_URL="$(getenv APP_BASE_URL)"
SECRET="$(getenv GITHUB_WEBHOOK_SECRET)"
if [ -z "$APP_URL" ] || [ -z "$SECRET" ]; then
  echo "  ! PRODUCTION_URL/APP_BASE_URL or GITHUB_WEBHOOK_SECRET missing — skipped"
else
  HOOK_URL="${APP_URL%/}/api/webhooks/github"
  existing="$(gh api "repos/$R/hooks" --jq ".[] | select(.config.url == \"$HOOK_URL\") | .id" | head -1)"
  payload="$(printf '{"name":"web","active":true,"events":["issues","issue_comment","pull_request","pull_request_review","check_suite","workflow_run"],"config":{"url":"%s","content_type":"json","secret":"%s","insecure_ssl":"0"}}' "$HOOK_URL" "$SECRET")"
  if [ -n "$existing" ]; then
    printf '%s' "$payload" | gh api -X PATCH "repos/$R/hooks/$existing" --input - >/dev/null && echo "  updated hook $existing → $HOOK_URL"
  else
    printf '%s' "$payload" | gh api -X POST "repos/$R/hooks" --input - >/dev/null && echo "  created hook → $HOOK_URL"
  fi
fi

echo "→ ruleset on main (PR + CI + code-owner review, 0 approvals, no force push)"
RULESET='{
  "name": "madar-main",
  "target": "branch",
  "enforcement": "active",
  "conditions": { "ref_name": { "include": ["~DEFAULT_BRANCH"], "exclude": [] } },
  "rules": [
    { "type": "deletion" },
    { "type": "non_fast_forward" },
    { "type": "pull_request", "parameters": {
        "required_approving_review_count": 0,
        "require_code_owner_review": true,
        "dismiss_stale_reviews_on_push": true,
        "require_last_push_approval": false,
        "required_review_thread_resolution": false } },
    { "type": "required_status_checks", "parameters": {
        "strict_required_status_checks_policy": false,
        "required_status_checks": [ { "context": "ci" } ] } }
  ]
}'
rid="$(gh api "repos/$R/rulesets" --jq '.[] | select(.name=="madar-main") | .id' 2>/dev/null | head -1 || true)"
if [ -n "$rid" ]; then
  printf '%s' "$RULESET" | gh api -X PUT "repos/$R/rulesets/$rid" --input - >/dev/null && echo "  updated ruleset $rid"
else
  printf '%s' "$RULESET" | gh api -X POST "repos/$R/rulesets" --input - >/dev/null && echo "  created ruleset" \
    || echo "  ! could not create the ruleset (plan/permissions) — see PROGRESS.md → NEEDS FROM HUMAN"
fi
echo "done."
