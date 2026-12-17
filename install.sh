#!/usr/bin/env bash
set -Eeuo pipefail
export PATH=/usr/sbin:/usr/bin:/sbin:/bin LC_ALL=C
umask 022
usage() {
  cat <<'HELP'
Install on Debian 12/13 or Ubuntu 24.04 with systemd:
  sudo bash install.sh --domain sub.example.com --email admin@example.com --agree-tos
  sudo bash install.sh --domain sub.example.com --cert /path/fullchain.pem --key /path/privkey.pem
Upgrade an existing installation, keeping its domain, certificate settings and data:
  sudo bash install.sh --upgrade

--agree-tos accepts the Let's Encrypt subscriber agreement: https://letsencrypt.org/repository/
HELP
}
die() { printf 'Subdeck: %s\n' "$*" >&2; exit 1; }
domain= email= cert= key= agree=no upgrade=no
while (($#)); do
  case $1 in
    --domain|--email|--cert|--key)
      (($# >= 2)) || die "Missing value for $1"
      printf -v "${1#--}" '%s' "$2"; shift 2 ;;
    --agree-tos) agree=yes; shift ;;
    --upgrade) upgrade=yes; shift ;;
    -h|--help) usage; exit 0 ;;
    *) usage; die "Unknown argument: $1" ;;
  esac
done
root=/opt/subdeck
state=/var/lib/subdeck
cfg=/etc/subdeck
site=/etc/nginx/conf.d/subdeck.conf
unit=/etc/systemd/system/subdeck.service
hook=/etc/letsencrypt/renewal-hooks/deploy/subdeck-nginx
app=$root/app
if [[ $upgrade == yes ]]; then
  [[ -z $domain$email$cert$key && $agree == no ]] || die 'Use --upgrade alone.'
  [[ -f $cfg/origin && -s $state/auth.json && -s $site && -s $unit && -s $app/server.cjs ]] ||
    die 'No complete installation found. Check the installation and restore missing files first.'
  domain=$(sed -n 's|^SUBDECK_ORIGIN=https://||p' "$cfg/origin")
elif [[ -n $cert$key ]]; then
  [[ -s $cert && -s $key && -z $email && $agree == no ]] || die 'Provide both --cert and --key without ACME options.'
  cert=$(realpath "$cert"); key=$(realpath "$key")
else
  [[ $agree == yes && $email =~ ^[^@[:space:]-][^@[:space:]]*@[^@[:space:]]+\.[^@[:space:]]+$ ]] ||
    { usage; die 'Automatic HTTPS requires --email and explicit --agree-tos.'; }
fi
domain=${domain,,}
[[ ${#domain} -le 253 && $domain =~ ^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$ ]] ||
  die 'Expected a DNS name without scheme, port or path.'
[[ $EUID == 0 ]] || die 'Run with sudo.'
. /etc/os-release
case "$ID:$VERSION_ID" in debian:12|debian:13|ubuntu:24.04) ;; *) die 'Supported systems: Debian 12/13, Ubuntu 24.04.' ;; esac
[[ -d /run/systemd/system ]] || die 'A running systemd is required.'
exec 9>/run/lock/subdeck-install.lock
flock -n 9 || die 'Another installer is running.'
cd "$(dirname "$(realpath "$0")")"
if [[ $upgrade == no ]]; then
  for path in "$root" "$state" "$cfg" "$site" "$unit" "$hook" /var/lib/subdeck-acme; do
    [[ ! -e $path && ! -L $path ]] || die "$path already exists. For an existing Subdeck installation use --upgrade."
  done
  if getent passwd subdeck >/dev/null || getent group subdeck >/dev/null; then die 'User or group subdeck already exists.'; fi
  if [[ -e /etc/letsencrypt/live/$domain && -z $cert ]]; then die 'An existing certificate was found. Use --cert and --key.'; fi
fi

export DEBIAN_FRONTEND=noninteractive
packages=(ca-certificates curl iproute2 openssl nodejs passwd)
[[ -e dist/server.cjs && -e dist/index.html ]] || packages+=(npm)
if [[ $upgrade == no && -z $cert ]]; then packages+=(certbot); fi
apt-get update
apt-get install -y --no-install-recommends "${packages[@]}"
if [[ $upgrade == no ]]; then
  listeners=$(ss -H -ltnp '( sport = :80 or sport = :443 )')
  if [[ -n $listeners ]]; then
    systemctl is-active --quiet nginx && ! grep -vF '"nginx"' <<<"$listeners" >/dev/null ||
      die 'Port 80 or 443 is used by another service. No web server has been replaced.'
  fi
  if ! command -v nginx >/dev/null; then apt-get install -y --no-install-recommends nginx; fi
  if ! grep -Eq '^[[:space:]]*include[[:space:]]+/etc/nginx/conf\.d/\*\.conf;' /etc/nginx/nginx.conf; then
    die 'Nginx must include /etc/nginx/conf.d/*.conf inside http {}.'
  fi
fi
nginx -t
[[ -d /etc/nginx/conf.d ]] || die 'Standard Nginx configuration required.'
if [[ $upgrade == no ]]; then
  nginx -T 2>/dev/null | awk -v name="$domain" '
    $1=="server_name" {for(i=2;i<=NF;i++){sub(/;$/,"",$i);if(tolower($i)==name) found=1}}
    END{exit found?1:0}' || die 'This domain is already configured in Nginx.'
fi

tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
if [[ -s dist/server.cjs && -s dist/index.html ]]; then
  bundle=dist
else
  echo 'Building from the locked npm dependencies ...'
  chmod 711 "$tmp"
  install -d "$tmp/build/deploy"
  cp package.json package-lock.json *.js build.mjs style.css favicon.svg "$tmp/build/"
  cp deploy/{server.mjs,client.js} "$tmp/build/deploy/"
  chown -R nobody:nogroup "$tmp/build"
  (cd "$tmp/build"; runuser -u nobody -- env HOME="$PWD" npm ci --ignore-scripts --no-audit --no-fund
   runuser -u nobody -- env HOME="$PWD" node build.mjs --server)
  bundle=$tmp/build/.local/server
  chmod 700 "$tmp"
fi
node --check "$bundle/server.cjs"
if [[ $upgrade == no ]]; then
  sed "s/@DOMAIN@/$domain/g" deploy/http.conf > "$tmp/http"
  if [[ ! -d /proc/sys/net/ipv6 ]]; then sed -i '/listen \[::\]/d' "$tmp/http"; fi
  if [[ -z $cert ]]; then
    challenge=/var/lib/subdeck-acme/.well-known/acme-challenge
    install -d -m 755 "$challenge"
    install -m 644 "$tmp/http" "$site"
    check_challenge() {
      local i
      echo subdeck-acme > "$challenge/subdeck-check"
      for i in {1..8}; do
        if curl -fsS --noproxy '*' --max-time 2 --resolve "$domain:80:127.0.0.1" \
            "http://$domain/.well-known/acme-challenge/subdeck-check" 2>/dev/null | grep -Fxq subdeck-acme; then
          unlink "$challenge/subdeck-check"
          return 0
        fi
        sleep 1
      done
      unlink "$challenge/subdeck-check"
      return 1
    }
    remove_challenge() {
      unlink "$site"
      nginx -t && systemctl reload nginx
      rmdir /var/lib/subdeck-acme/.well-known/acme-challenge /var/lib/subdeck-acme/.well-known /var/lib/subdeck-acme 2>/dev/null || true
    }
    if ! (nginx -t && systemctl enable --now nginx && systemctl reload nginx && check_challenge &&
          certbot certonly --webroot -w /var/lib/subdeck-acme --cert-name "$domain" -d "$domain" \
            --non-interactive --agree-tos --email "$email"); then
      remove_challenge
      die 'Certificate request failed. Check DNS, TCP 80 and ACME logs, then retry.'
    fi
    cert=/etc/letsencrypt/live/$domain/fullchain.pem
    key=/etc/letsencrypt/live/$domain/privkey.pem
    install -D -m 755 deploy/renew-nginx "$hook"
    systemctl enable --now certbot.timer
  else
    openssl x509 -in "$cert" -noout -checkend 0
    openssl x509 -in "$cert" -noout -checkhost "$domain" | grep -Fq 'does match' || die 'Certificate hostname mismatch.'
    openssl x509 -in "$cert" -pubkey -noout > "$tmp/pub"
    openssl pkey -in "$key" -passin pass: -pubout | cmp -s "$tmp/pub" - || die 'Certificate/key mismatch.'
    install -d -m 700 "$cfg"
    install -m 644 "$cert" "$cfg/fullchain.pem"
    install -m 600 "$key" "$cfg/privkey.pem"
    cert=$cfg/fullchain.pem
    key=$cfg/privkey.pem
  fi
  cat "$tmp/http" > "$tmp/site"
  sed -e "s/@DOMAIN@/$domain/g;s|@CERT@|$cert|g;s|@KEY@|$key|g" \
    -e '/# SUBDECK_LOCATIONS/r deploy/nginx.locations' -e '/# SUBDECK_LOCATIONS/d' deploy/https.conf >> "$tmp/site"
  if [[ ! -s /proc/net/if_inet6 && ! -d /proc/sys/net/ipv6 ]]; then sed -i '/listen \[::\]/d' "$tmp/site"; fi
  install -d -m 700 "$cfg"
  printf 'SUBDECK_ORIGIN=https://%s\n' "$domain" > "$cfg/origin"
  useradd --system --user-group --home-dir "$state" --no-create-home --shell /usr/sbin/nologin subdeck
  install -d -o subdeck -g subdeck -m 700 "$state" "$state/subscriptions"
  install -d -m 755 "$root" "$app"
fi
health() {
  local i
  local tls=()
  if [[ -s $cfg/fullchain.pem ]]; then tls=(--cacert "$cfg/fullchain.pem"); fi
  for i in {1..15}; do
    if curl --noproxy '*' "${tls[@]}" -fsSL --proto '=https' --max-time 4 --max-redirs 2 --resolve "$domain:443:127.0.0.1" \
        "https://$domain/subdeck" -o "$tmp/page" 2>/dev/null && cmp -s "$app/index.html" "$tmp/page"; then
      return 0
    fi
    sleep 1
  done
  return 1
}
if [[ $upgrade == yes ]]; then
  backup=$(mktemp -d "$root/backup.XXXXXXXX")
  cp -a "$app" "$unit" "$backup/"
  echo "Previous application and unit saved to $backup"
  rollback() {
    trap - ERR
    echo 'Upgrade failed. Restoring previous application.' >&2
    install -m 644 "$backup"/app/{index.html,server.cjs} "$app/"
    install -m 644 "$backup/subdeck.service" "$unit"
    systemctl daemon-reload
    systemctl restart subdeck
    exit 1
  }
  trap rollback ERR
fi
install -m 644 "$bundle"/{index.html,server.cjs} "$app/"
install -m 644 deploy/subdeck.service "$unit"
if [[ $upgrade == no ]]; then
  (umask 077; runuser -u subdeck -- env SUBDECK_ROOT="$state" node "$app/server.cjs" --init > "$cfg/initial-password")
fi
systemctl daemon-reload
systemctl enable subdeck
systemctl restart subdeck
if [[ $upgrade == no ]]; then
  install -m 644 "$tmp/site" "$site"
  if ! nginx -t; then
    unlink "$site"
    die 'Rejected Nginx configuration removed. Check nginx -t diagnostics.'
  fi
  systemctl enable --now nginx
  systemctl reload nginx
fi
health || { echo 'Local HTTPS check failed. Check journalctl -u subdeck and Nginx.' >&2; false; }
trap - ERR
printf '\nSubdeck ready: https://%s/subdeck/\nAccount: admin\n' "$domain"
if [[ $upgrade == no ]]; then
  echo 'Read the initial password with: sudo cat /etc/subdeck/initial-password'
  echo 'After changing it in the UI, delete that file.'
fi
