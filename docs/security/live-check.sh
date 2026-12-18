#!/usr/bin/env bash
# Read-only check of the live site: TLS, headers, cookies, exposed files, error pages, DNS and
# email records. Run it after every deploy:
#
#   bash docs/security/live-check.sh            # prints a pass/fail table
#   bash docs/security/live-check.sh --save     # also keeps the raw output in docs/security/private/
#
# Safety: GET and HEAD only, one request a second, well under 100 requests in total. It never
# signs in, posts a form or calls an endpoint that changes anything. Run it only against domains
# you own. Needs curl and openssl; uses dig when installed, otherwise DNS over HTTPS (curl).

set -u

DOMAIN="comeby.org"
WWW="www.comeby.org"
# Subdomains the repository mentions, checked for dangling records.
SUBDOMAINS=("cdn.comeby.org")
# DKIM selectors worth trying (Resend uses "resend").
DKIM_SELECTORS=("resend" "default" "google" "selector1" "selector2" "k1")

UA="security-audit (owner-authorized)"
SAVE=0
[ "${1:-}" = "--save" ] && SAVE=1

PASS=0
FAIL=0
WARN=0
ROWS=()
RAW=""

row() { # status, check, detail
  ROWS+=("$(printf '%-5s | %-44s | %s' "$1" "$2" "$3")")
  case "$1" in PASS) PASS=$((PASS + 1)) ;; FAIL) FAIL=$((FAIL + 1)) ;; *) WARN=$((WARN + 1)) ;; esac
}
log() { RAW+="$1"$'\n'; }

# One request a second at most.
fetch() { # args passed to curl; prints headers and body
  sleep 1
  curl --silent --show-error --max-time 20 --user-agent "$UA" "$@"
}
head_of() { fetch --head --location --max-redirs 0 "$1" 2>/dev/null | tr -d '\r'; }
header() { # headers, name -> value (first match, case-insensitive)
  printf '%s\n' "$1" | grep -i "^$2:" | head -1 | cut -d: -f2- | sed 's/^ *//'
}

dns() { # name, type -> answers, one per line
  if command -v dig >/dev/null 2>&1; then
    dig +short "$1" "$2"
  else
    sleep 1
    curl --silent --max-time 10 -H "accept: application/dns-json" \
      "https://cloudflare-dns.com/dns-query?name=$1&type=$2" |
      grep -o '"data":"[^"]*\(\\"[^"]*\)*"' | sed 's/^"data":"//; s/"$//; s/\\"/"/g'
  fi
}

echo "Live check of https://$DOMAIN ($(date -u +%Y-%m-%dT%H:%MZ)). Read-only."

# 1. TLS ------------------------------------------------------------------------------------
cert=$(openssl s_client -connect "$DOMAIN:443" -servername "$DOMAIN" </dev/null 2>/dev/null)
log "== TLS ==" && log "$(printf '%s\n' "$cert" | grep -E 'Verify return code|Protocol|subject=|issuer=')"
end=$(printf '%s\n' "$cert" | openssl x509 -noout -enddate 2>/dev/null | cut -d= -f2)
if [ -n "$end" ]; then
  days=$(( ($(date -d "$end" +%s) - $(date +%s)) / 86400 ))
  if [ "$days" -ge 30 ]; then row PASS "Certificate valid for 30+ days" "$days days left"; else row FAIL "Certificate valid for 30+ days" "$days days left"; fi
else
  row FAIL "Certificate readable" "no certificate returned"
fi
if printf '%s\n' "$cert" | grep -q "Verify return code: 0"; then row PASS "Certificate chain verifies" "ok"; else row FAIL "Certificate chain verifies" "$(printf '%s\n' "$cert" | grep 'Verify return code' | head -1)"; fi

tls_ok() { # flag -> 0 if the handshake succeeds
  sleep 1
  openssl s_client -connect "$DOMAIN:443" -servername "$DOMAIN" "$1" -cipher 'DEFAULT@SECLEVEL=0' </dev/null 2>/dev/null | grep -q "Cipher is [A-Z0-9]"
}
for v in tls1 tls1_1; do
  if tls_ok "-$v"; then row FAIL "Old protocol refused ($v)" "accepted"; else row PASS "Old protocol refused ($v)" "refused"; fi
done
for v in tls1_2 tls1_3; do
  if tls_ok "-$v"; then row PASS "Modern protocol accepted ($v)" "accepted"; else row FAIL "Modern protocol accepted ($v)" "refused"; fi
done

h=$(head_of "http://$DOMAIN/")
log "== http:// ==" && log "$h"
loc=$(header "$h" location)
if printf '%s\n' "$h" | head -1 | grep -qE " 30[1278]" && [[ "$loc" == https://* ]]; then row PASS "HTTP redirects to HTTPS" "$loc"; else row FAIL "HTTP redirects to HTTPS" "$(printf '%s\n' "$h" | head -1) $loc"; fi

h=$(head_of "https://$WWW/")
log "== www ==" && log "$h"
loc=$(header "$h" location)
if printf '%s\n' "$h" | head -1 | grep -qE " 30[18]" && [[ "$loc" == "https://$DOMAIN"* ]]; then row PASS "www redirects permanently to $DOMAIN" "$loc"; else row FAIL "www redirects permanently to $DOMAIN" "$(printf '%s\n' "$h" | head -1) $loc"; fi

home=$(fetch --dump-header - "https://$DOMAIN/" | tr -d '\r')
home_headers=$(printf '%s\n' "$home" | sed '/^$/q')
log "== home headers ==" && log "$home_headers"
hsts=$(header "$home_headers" strict-transport-security)
age=$(printf '%s' "$hsts" | grep -o 'max-age=[0-9]*' | cut -d= -f2)
if [ -n "$age" ] && [ "$age" -ge 31536000 ] && printf '%s' "$hsts" | grep -qi includesubdomains; then row PASS "HSTS one year + includeSubDomains" "$hsts"; else row FAIL "HSTS one year + includeSubDomains" "${hsts:-missing}"; fi

# 2. Headers ------------------------------------------------------------------------------
asset=$(printf '%s\n' "$home" | grep -o '/_next/static/[^"]*\.js' | head -1)
check_headers() { # label, headers
  local label="$1" hs="$2" csp
  csp=$(header "$hs" content-security-policy)
  [ -n "$csp" ] && row PASS "$label: Content-Security-Policy" "present" || row FAIL "$label: Content-Security-Policy" "missing"
  [ "$(header "$hs" x-content-type-options)" = "nosniff" ] && row PASS "$label: X-Content-Type-Options" "nosniff" || row FAIL "$label: X-Content-Type-Options" "missing"
  if printf '%s' "$csp" | grep -q "frame-ancestors" || [ -n "$(header "$hs" x-frame-options)" ]; then row PASS "$label: framing blocked" "ok"; else row FAIL "$label: framing blocked" "no frame-ancestors or X-Frame-Options"; fi
  [ -n "$(header "$hs" referrer-policy)" ] && row PASS "$label: Referrer-Policy" "$(header "$hs" referrer-policy)" || row FAIL "$label: Referrer-Policy" "missing"
  [ -n "$(header "$hs" permissions-policy)" ] && row PASS "$label: Permissions-Policy" "present" || row FAIL "$label: Permissions-Policy" "missing"
  [ -n "$(header "$hs" cross-origin-opener-policy)" ] && row PASS "$label: Cross-Origin-Opener-Policy" "$(header "$hs" cross-origin-opener-policy)" || row FAIL "$label: Cross-Origin-Opener-Policy" "missing"
  [ -z "$(header "$hs" x-powered-by)" ] && row PASS "$label: no X-Powered-By" "ok" || row FAIL "$label: no X-Powered-By" "$(header "$hs" x-powered-by)"
  local server; server=$(header "$hs" server)
  if printf '%s' "$server" | grep -qE '[0-9]+\.[0-9]+'; then row FAIL "$label: no server version banner" "$server"; else row PASS "$label: no server version banner" "${server:-none}"; fi
}
check_headers "home" "$home_headers"
nf=$(fetch --dump-header - --output /dev/null "https://$DOMAIN/this-page-does-not-exist-$RANDOM" | tr -d '\r')
log "== 404 headers ==" && log "$nf"
check_headers "404 page" "$nf"
if [ -n "$asset" ]; then
  st=$(fetch --head "https://$DOMAIN$asset" | tr -d '\r')
  log "== asset headers ==" && log "$st"
  [ "$(header "$st" x-content-type-options)" = "nosniff" ] && row PASS "static asset: X-Content-Type-Options" "nosniff" || row FAIL "static asset: X-Content-Type-Options" "missing"
  [ -z "$(header "$st" x-powered-by)" ] && row PASS "static asset: no X-Powered-By" "ok" || row FAIL "static asset: no X-Powered-By" "present"
fi

cors=$(fetch --dump-header - --output /dev/null -H "Origin: https://evil.example" "https://$DOMAIN/api/health" | tr -d '\r')
acao=$(header "$cors" access-control-allow-origin)
if [ "$acao" = "https://evil.example" ] || { [ "$acao" = "*" ] && [ -n "$(header "$cors" access-control-allow-credentials)" ]; }; then row FAIL "CORS does not trust any origin" "$acao"; else row PASS "CORS does not trust any origin" "${acao:-no CORS header}"; fi

# Pages stream, so a signed-out visitor can get 200 with the redirect (or the not-found page)
# inside the body: look for either.
for path in /dashboard /admin; do
  g=$(fetch --dump-header - "https://$DOMAIN$path" | tr -d '\r')
  code=$(printf '%s\n' "$g" | head -1 | awk '{print $2}')
  loc=$(header "$g" location)
  if [[ "$code" =~ ^30[1278]$ && "$loc" == *login* ]] || [[ "$code" =~ ^40[134]$ ]]; then
    row PASS "$path needs sign-in" "$code ${loc}"
  elif printf '%s' "$g" | grep -qE 'NEXT_REDIRECT;[a-z]+;/login|NEXT_HTTP_ERROR_FALLBACK;404'; then
    row PASS "$path needs sign-in" "$code, streamed redirect or not-found"
  else
    row FAIL "$path needs sign-in" "$code ${loc}"
  fi
done

# 3. Cookies --------------------------------------------------------------------------------
cookies=$(printf '%s\n' "$home_headers" "$nf" | grep -i '^set-cookie:' || true)
if [ -z "$cookies" ]; then
  row PASS "Cookies on public pages" "none set"
else
  bad=$(printf '%s\n' "$cookies" | grep -viE 'secure' || true)
  [ -z "$bad" ] && row PASS "Cookies are Secure" "ok" || row FAIL "Cookies are Secure" "$(printf '%s' "$bad" | cut -c1-60)"
fi

# 4. Exposed files (judged by content: unknown paths get the invite 404 page) ---------------
probe() { # path, pattern that would mean the file is really there
  local body code
  body=$(fetch --write-out '\n%{http_code}' "https://$DOMAIN$1")
  code=$(printf '%s' "$body" | tail -1)
  if [ "$code" = "200" ] && printf '%s' "$body" | grep -qE "$2"; then row FAIL "Not exposed: $1" "content found"; else row PASS "Not exposed: $1" "HTTP $code"; fi
}
probe "/.env" '^[A-Z_]+='
probe "/.git/HEAD" '^ref: '
probe "/.git/config" '\[core\]'
probe "/.DS_Store" 'Bud1'
probe "/package.json" '"dependencies"'
probe "/.next/BUILD_ID" '^[A-Za-z0-9_-]{8,}$'
probe "/server-status" 'Apache Server Status'
probe "/swagger" 'swagger-ui'
probe "/api-docs" '"openapi"|"swagger"'
probe "/graphql" '"data"|GraphiQL'
if [ -n "$asset" ]; then probe "$asset.map" '"sources"'; fi
robots=$(fetch "https://$DOMAIN/robots.txt")
log "== robots.txt ==" && log "$robots"
if printf '%s' "$robots" | grep -qiE 'admin|secret|internal|staging'; then row WARN "robots.txt names no private paths" "check the raw output"; else row PASS "robots.txt names no private paths" "ok"; fi
sec=$(fetch --write-out '\n%{http_code}' "https://$DOMAIN/.well-known/security.txt")
if printf '%s' "$sec" | grep -q '^Contact:'; then row PASS "security.txt published" "ok"; else row FAIL "security.txt published" "HTTP $(printf '%s' "$sec" | tail -1)"; fi

# 5. Error pages ------------------------------------------------------------------------------
for path in "/this-page-does-not-exist-$RANDOM" "/%"; do
  body=$(fetch --write-out '\n%{http_code}' "https://$DOMAIN$path")
  if printf '%s' "$body" | grep -qE 'node_modules|    at [A-Za-z]|ECONNREFUSED|postgres(ql)?://|Traceback'; then row FAIL "No stack trace on $path" "found"; else row PASS "No stack trace on $path" "HTTP $(printf '%s' "$body" | tail -1)"; fi
done

# 8. DNS and email -----------------------------------------------------------------------------
log "== DNS =="
for t in A AAAA MX TXT CAA; do log "$t: $(dns "$DOMAIN" "$t" | tr '\n' ' ')"; done
spf=$(dns "$DOMAIN" TXT | grep -i 'v=spf1' || true)
[ -n "$spf" ] && row PASS "SPF record" "$(printf '%s' "$spf" | head -1 | cut -c1-70)" || row FAIL "SPF record" "missing"
dmarc=$(dns "_dmarc.$DOMAIN" TXT | grep -i 'v=DMARC1' || true)
log "DMARC: $dmarc"
if [ -z "$dmarc" ]; then row FAIL "DMARC record" "missing"
elif printf '%s' "$dmarc" | grep -qiE 'p=(quarantine|reject)'; then row PASS "DMARC policy enforces" "$(printf '%s' "$dmarc" | grep -oiE 'p=[a-z]+')"
else row WARN "DMARC policy enforces" "p=none: reports only"; fi
found=""
for s in "${DKIM_SELECTORS[@]}"; do
  rec=$(dns "$s._domainkey.$DOMAIN" TXT | grep -i 'p=' || true)
  [ -n "$rec" ] && found="$found $s"
done
[ -n "$found" ] && row PASS "DKIM key published" "selector(s):$found" || row WARN "DKIM key published" "none of the common selectors"
caa=$(dns "$DOMAIN" CAA)
[ -n "$caa" ] && row PASS "CAA record" "present" || row WARN "CAA record" "none: any CA may issue"
for sub in "${SUBDOMAINS[@]}"; do
  cname=$(dns "$sub" CNAME)
  a=$(dns "$sub" A)
  log "$sub: CNAME=$cname A=$a"
  if [ -n "$cname" ] && [ -z "$a" ]; then row FAIL "No dangling record: $sub" "CNAME $cname resolves to nothing"
  elif [ -z "$cname" ] && [ -z "$a" ]; then row PASS "No dangling record: $sub" "not in DNS"
  else row PASS "No dangling record: $sub" "resolves"; fi
done

# Report --------------------------------------------------------------------------------------
echo
printf '%-5s | %-44s | %s\n' "RESULT" "CHECK" "DETAIL"
printf '%s\n' "${ROWS[@]}"
echo
echo "Passed $PASS, failed $FAIL, to look at $WARN."

if [ "$SAVE" = "1" ]; then
  dir="$(dirname "$0")/private"
  mkdir -p "$dir"
  out="$dir/live-check-$(date +%Y-%m-%d).txt"
  { printf '%s\n' "${ROWS[@]}"; echo; printf '%s\n' "$RAW"; } > "$out"
  echo "Saved to $out"
fi
