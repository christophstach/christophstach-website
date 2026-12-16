#!/usr/bin/env bash
set -euo pipefail

origin=https://staging.christophstach.dev
if [[ "$STAGE" == production ]]; then origin=https://christophstach.dev; fi
paths=(/ /curriculum /sitemap.xml /api/cv-home /api/cv-website /christoph-stach-cv.pdf)
files=$(printf '%s\n' "${paths[@]}" | jq -Rn --arg origin "$origin" '{files: [inputs | $origin + .]}')
curl -fsS --max-time 30 -H "Authorization: Bearer $CACHE_PURGE_TOKEN" \
  -H 'Content-Type: application/json' --data "$files" \
  "https://api.cloudflare.com/client/v4/zones/$CLOUDFLARE_ZONE_ID/purge_cache" |
  jq -e '.success == true' >/dev/null

for path in / /curriculum /sitemap.xml /api/cv-home /api/cv-website; do
  [[ $(curl -sS --retry 8 --retry-delay 3 --retry-all-errors --max-time 30 -o /dev/null -w '%{http_code}' "$origin$path") == 200 ]]
done
if [[ "$STAGE" == production ]]; then
  hosts=(www.christophstach.dev)
  if [[ "$ENABLE_LEGACY_REDIRECTS" == true ]]; then hosts+=(christophstach.de www.christophstach.de); fi
  for host in "${hosts[@]}"; do
    [[ $(curl -sS --max-time 30 -o /dev/null -w '%{http_code} %{redirect_url}' "https://$host/curriculum?lang=en") == "301 $origin/curriculum?lang=en" ]]
  done
else
  curl -fsS --max-time 30 -D - -o /dev/null "$origin/" | grep -i 'x-robots-tag:.*noindex'
  curl -fsS --max-time 30 "$origin/robots.txt" | grep -q '^Disallow: /$'
fi
curl -fsS --max-time 90 -H "Authorization: Bearer $CRON_SECRET" \
  "$origin/api/admin/page-checks" | jq -e 'type == "object"' >/dev/null
