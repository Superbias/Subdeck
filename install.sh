#!/usr/bin/env bash
set -Eeuo pipefail
export PATH=/usr/sbin:/usr/bin:/sbin:/bin LC_ALL=C
umask 022
usage() {
  cat <<'HELP'
Install on Debian 12/13 or Ubuntu 24.04 with systemd:
  sudo bash install.sh                         # interactive installation
  sudo bash install.sh --ip 192.168.1.10 --port 8080 --allow-http
  sudo bash install.sh --domain sub.example.com --email admin@example.com --agree-tos
  sudo bash install.sh --domain sub.example.com --cert /path/fullchain.pem --key /path/privkey.pem
Upgrade an existing installation, keeping its domain, certificate settings and data:
  sudo bash install.sh --upgrade

--allow-http permits unencrypted login and subscriptions. Use only on trusted networks.
--agree-tos accepts the Let's Encrypt subscriber agreement: https://letsencrypt.org/repository/
HELP
}
die() { printf 'Subdeck: %s\n' "$*" >&2; exit 1; }
domain= email= cert= key= agree=no upgrade=no ip= port= http=no
ask() { read -r -p "$2" "$1" || die '输入已中断，取消安装。'; }
if (($# == 0)); then
  [[ -t 0 ]] || { usage; die 'Use command-line options for non-interactive installs.'; }
  echo 'Subdeck · 安装向导'
  ask domain '请输入域名（留空使用 IPv4 + HTTP）: '
  if [[ -z $domain ]]; then
    detected=$(ip -4 route get 1.1.1.1 2>/dev/null | awk '{for(i=1;i<NF;i++) if($i=="src") print $(i+1)}' | head -n 1) || detected=
    echo '请填写浏览器访问时使用的 IPv4。若服务器经过 NAT，请核对地址和端口映射。'
    ask ip "服务器 IPv4${detected:+ [$detected]}: "
    ip=${ip:-$detected}
    ask port '访问端口 [8080]: '
    port=${port:-8080}
    echo "管理入口 http://$ip:$port/subdeck/"
    echo '警告：HTTP 会明文传输密码、会话和订阅内容。仅建议在可信内网或 VPN 下使用。'
    ask answer '确认使用明文 HTTP？输入 HTTP 继续，其他输入取消: '
    [[ $answer == HTTP ]] || die '已取消。'
    http=yes
  else
    ask mode 'HTTPS 证书方式 [1] 自动申请并续期  [2] 使用已有证书，默认 1: '
    case ${mode:-1} in
      1)
        ask email '证书通知邮箱: '
        echo '请阅读 Let’s Encrypt 订户协议 https://letsencrypt.org/repository/'
        ask answer '同意协议并申请证书？[y/N] '
        [[ $answer == [yY] ]] || die '已取消。'
        agree=yes ;;
      2)
        ask cert '完整证书链 PEM 文件路径: '
        ask key '无口令私钥 PEM 文件路径: ' ;;
      *) die '请输入 1 或 2。' ;;
    esac
  fi
fi
while (($#)); do
  case $1 in
    --domain|--email|--cert|--key|--ip|--port)
      (($# >= 2)) || die "Missing value for $1"
      printf -v "${1#--}" '%s' "$2"; shift 2 ;;
    --allow-http) http=yes; shift ;;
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
  [[ -z $domain$email$cert$key$ip$port && $agree == no && $http == no ]] || die 'Use --upgrade alone.'
  [[ -f $cfg/origin && -s $state/auth.json && -s $site && -s $unit && -s $app/server.cjs ]] ||
    die 'No complete installation found. Check the installation and restore missing files first.'
  saved=$(sed -n 's/^SUBDECK_ORIGIN=//p' "$cfg/origin")
  if [[ $saved == http://* ]] && grep -qx 'SUBDECK_ALLOW_HTTP=1' "$cfg/origin"; then
    http=yes
    addr=${saved#http://}
    ip=${addr%:*}
    port=80
    if [[ $addr == *:* ]]; then port=${addr##*:}; fi
  else
    domain=${saved#https://}
  fi
elif [[ -n $ip$port || $http == yes ]]; then
  [[ -n $ip && $http == yes && -z $domain$email$cert$key && $agree == no ]] ||
    die 'Use --ip ADDRESS [--port PORT] --allow-http without HTTPS options.'
elif [[ -n $cert$key ]]; then
  [[ -s $cert && -s $key && -z $email && $agree == no ]] || die 'Provide both --cert and --key without ACME options.'
  cert=$(realpath "$cert"); key=$(realpath "$key")
else
  [[ $agree == yes && $email =~ ^[^@[:space:]-][^@[:space:]]*@[^@[:space:]]+\.[^@[:space:]]+$ ]] ||
    { usage; die 'Automatic HTTPS requires --email and explicit --agree-tos.'; }
fi
if [[ $http == yes ]]; then
  [[ $ip =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]] || die 'Expected an IPv4 address.'
  for octet in ${ip//./ }; do
    [[ $octet == 0 || $octet != 0* ]] && ((octet <= 255)) || die 'Invalid IPv4 address.'
  done
  (( ${ip%%.*} > 0 && ${ip%%.*} < 224 )) || die 'Expected a unicast IPv4 address.'
  port=${port:-8080}
  [[ $port =~ ^[1-9][0-9]{0,4}$ ]] && ((port == 80 || (port >= 1024 && port <= 65535))) ||
    die 'Use port 80 or a port between 1024 and 65535.'
  origin=http://$ip
  if [[ $port != 80 ]]; then origin=$origin:$port; fi
  echo "WARNING: $origin uses plain HTTP. Restrict access to a trusted network."
else
  domain=${domain,,}
  [[ ${#domain} -le 253 && $domain =~ ^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$ ]] ||
    die 'Expected a DNS name without scheme, port or path.'
  origin=https://$domain
fi
if [[ $upgrade == yes && $origin != "$saved" ]]; then die 'Invalid saved origin.'; fi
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
  if [[ $http == no && -e /etc/letsencrypt/live/$domain && -z $cert ]]; then die 'An existing certificate was found. Use --cert and --key.'; fi
fi

export DEBIAN_FRONTEND=noninteractive
packages=(ca-certificates curl iproute2 openssl nodejs passwd)
[[ -e dist/server.cjs && -e dist/index.html ]] || packages+=(npm)
if [[ $upgrade == no && $http == no && -z $cert ]]; then packages+=(certbot); fi
apt-get update
apt-get install -y --no-install-recommends "${packages[@]}"
if [[ $upgrade == no ]]; then
  ports='( sport = :80 or sport = :443 )'
  if [[ $http == yes ]]; then
    ports="sport = :$port"
    # A fresh distro Nginx package starts its default site on port 80.
    if ! command -v nginx >/dev/null; then ports="( sport = :80 or sport = :$port )"; fi
  fi
  listeners=$(ss -H -ltnp "$ports")
  if [[ -n $listeners ]]; then
    systemctl is-active --quiet nginx && ! grep -vF '"nginx"' <<<"$listeners" >/dev/null ||
      die "A required port is in use ($ports). No web server has been replaced."
  fi
  if ! command -v nginx >/dev/null; then
    fresh=no
    if [[ ! -d /etc/nginx ]]; then fresh=yes; fi
    apt-get install -y --no-install-recommends nginx
    if [[ $fresh == yes && $http == yes && -L /etc/nginx/sites-enabled/default ]]; then
      unlink /etc/nginx/sites-enabled/default
      nginx -t && systemctl reload nginx
    fi
  fi
  if ! grep -Eq '^[[:space:]]*include[[:space:]]+/etc/nginx/conf\.d/\*\.conf;' /etc/nginx/nginx.conf; then
    die 'Nginx must include /etc/nginx/conf.d/*.conf inside http {}.'
  fi
fi
nginx -t
[[ -d /etc/nginx/conf.d ]] || die 'Standard Nginx configuration required.'
if [[ $upgrade == no ]]; then
  nginx -T 2>/dev/null | awk -v name="${domain:-$ip}" '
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
  cp deploy/{server.mjs,client.js,access.mjs,security-ui.js} "$tmp/build/deploy/"
  chown -R nobody:nogroup "$tmp/build"
  (cd "$tmp/build"; runuser -u nobody -- env HOME="$PWD" npm ci --ignore-scripts --no-audit --no-fund
   runuser -u nobody -- env HOME="$PWD" node build.mjs --server)
  bundle=$tmp/build/.local/server
  chmod 700 "$tmp"
fi
node --check "$bundle/server.cjs"
if [[ $upgrade == no && $http == no ]]; then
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
elif [[ $upgrade == no ]]; then
  listen="$port"
  if [[ $ip == 127.* ]] || ip -o -4 addr show | awk -v ip="$ip" '{split($4,a,"/"); if(a[1]==ip) found=1} END{exit !found}'; then
    listen="$ip:$port"
  else
    echo "Address not on a local interface. Listening on all IPv4 interfaces for NAT forwarding to port $port."
  fi
  sed -e "s/@IP@/$ip/g;s/@LISTEN@/$listen/g" \
    -e '/# SUBDECK_LOCATIONS/r deploy/nginx.locations' -e '/# SUBDECK_LOCATIONS/d' deploy/ip.conf > "$tmp/site"
fi
if [[ $upgrade == no ]]; then
  install -d -m 700 "$cfg"
  printf 'SUBDECK_ORIGIN=%s\n' "$origin" > "$cfg/origin"
  if [[ $http == yes ]]; then echo 'SUBDECK_ALLOW_HTTP=1' >> "$cfg/origin"; fi
  useradd --system --user-group --home-dir "$state" --no-create-home --shell /usr/sbin/nologin subdeck
  install -d -o subdeck -g subdeck -m 700 "$state" "$state/subscriptions"
  install -d -m 755 "$root" "$app"
fi
health() {
  local i
  local options=()
  if [[ $http == yes ]]; then
    local target=127.0.0.1
    if grep -Fq "listen $ip:$port;" "$site"; then target=$ip; fi
    options=(--proto '=http' --connect-to "$ip:$port:$target:$port")
  else
    options=(--proto '=https' --resolve "$domain:443:127.0.0.1")
    if [[ -s $cfg/fullchain.pem ]]; then options+=(--cacert "$cfg/fullchain.pem"); fi
  fi
  for i in {1..15}; do
    if curl --noproxy '*' "${options[@]}" -fsSL --max-time 4 --max-redirs 2 \
        "$origin/subdeck" -o "$tmp/page" 2>/dev/null && cmp -s "$app/index.html" "$tmp/page"; then
      return 0
    fi
    sleep 1
  done
  return 1
}
if [[ $upgrade == yes ]]; then
  backup=$(mktemp -d "$root/backup.XXXXXXXX")
  cp -a "$app" "$unit" "$site" "$backup/"
  echo "Previous application and unit saved to $backup"
  rollback() {
    trap - ERR
    echo 'Upgrade failed. Restoring previous application.' >&2
    install -m 644 "$backup"/app/{index.html,server.cjs} "$app/"
    install -m 644 "$backup/subdeck.service" "$unit"
    install -m 644 "$backup/subdeck.conf" "$site"
    nginx -t && systemctl reload nginx
    systemctl daemon-reload
    systemctl restart subdeck
    exit 1
  }
  trap rollback ERR
  if ! grep -Fq 'proxy_set_header X-Subdeck-IP $remote_addr;' "$site"; then
    sed '/location \^~ \/s\//,/^    }/ { /proxy_set_header Cookie "";/a\        proxy_set_header X-Subdeck-IP $remote_addr;
    }' "$site" > "$tmp/updated-site"
    grep -Fq 'proxy_set_header X-Subdeck-IP $remote_addr;' "$tmp/updated-site"
    install -m 644 "$tmp/updated-site" "$site"
    nginx -t
    systemctl reload nginx
  fi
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
health || { echo 'Local management page check failed. Check journalctl -u subdeck and Nginx.' >&2; false; }
trap - ERR
printf '\nSubdeck ready: %s/subdeck/\nAccount: admin\n' "$origin"
if [[ $upgrade == no ]]; then
  echo 'Read the initial password with: sudo cat /etc/subdeck/initial-password'
  echo 'After changing it in the UI, delete that file.'
fi
