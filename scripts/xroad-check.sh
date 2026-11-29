#!/usr/bin/env bash
# Checks, from the gateway's host, what the DEN side needs from the operator's X-Road Security
# Server (docs/XROAD-ENVIRONMENT.md). Only needs bash, curl and openssl. It prints metadata, never
# the body of a response.
#
#   ./scripts/xroad-check.sh check [--url URL] [--ca FILE] [--client C]
#       The Security Server answers, and its TLS certificate verifies against the operator's CA.
#       Takes what it is not given from .env (DEN_XROAD_*).
#   ./scripts/xroad-check.sh call <serviceId/path> [--url URL] [--ca FILE] [--client C] [--cert FILE --key FILE]
#       One GET to /r1/<serviceId/path> as the gateway does it (X-Road-Client), and an explanation
#       of the answer. With --cert and --key it presents that client certificate (the operator's own
#       test certificate); the gateway's is checked by publishing an API on X-Road in the portal.
#       serviceId/path: <instance>/<class>/<member>[/<subsystem>]/<service>[/<path>]
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${ENV_FILE:-$ROOT/.env}"
if [[ -t 1 ]]; then G=$'\e[32m'; Y=$'\e[33m'; R=$'\e[31m'; N=$'\e[0m'; else G=''; Y=''; R=''; N=''; fi
ok() { printf '%s\n' "${G}✔${N} $*"; }
warn() { printf '%s\n' "${Y}⚠${N} $*"; }
bad() { printf '%s\n' "${R}✘${N} $*"; FAILED=1; }
die() { printf '%s\n' "${R}✘ $*${N}" >&2; exit 2; }
FAILED=0

env_get() {
  [[ -f $ENV_FILE ]] || return 0
  local line
  line=$(grep -E "^$1=" "$ENV_FILE" | tail -n 1 || true)
  line=${line#*=}; line=${line#\'}; line=${line%\'}; line=${line#\"}; line=${line%\"}
  printf '%s' "$line"
}

command -v curl >/dev/null || die "Falta curl."
command -v openssl >/dev/null || die "Falta openssl."

cmd=${1:-}
[[ $cmd == check || $cmd == call ]] || die "Uso: $0 check|call ... (ver el encabezado del script)"
shift
service=''
if [[ $cmd == call ]]; then
  service=${1:-}; [[ -n $service && $service != --* ]] || die "Uso: $0 call <instancia/clase/miembro[/subsistema]/servicio[/ruta]> [opciones]"
  shift
fi

url=$(env_get DEN_XROAD_SECURITY_SERVER_URL); client=$(env_get DEN_XROAD_CLIENT)
ca=$(env_get DEN_XROAD_CA_FILE); [[ -n $ca ]] || ca=$(env_get DEN_XROAD_SECURITY_SERVER_CA)
cert=''; key=''
while (($#)); do
  case $1 in
    --url) url=${2:-}; shift 2 ;;
    --ca) ca=${2:-}; shift 2 ;;
    --client) client=${2:-}; shift 2 ;;
    --cert) cert=${2:-}; shift 2 ;;
    --key) key=${2:-}; shift 2 ;;
    *) die "Opción desconocida: $1" ;;
  esac
done
url=${url%/}
hostport=${url#https://}; host=${hostport%%:*}

# 1. What is configured ------------------------------------------------------------------------
[[ -n $url ]] || die "Falta la URL del Security Server (DEN_XROAD_SECURITY_SERVER_URL o --url)."
[[ $url =~ ^https://[^/[:space:]]+$ ]] || die "La URL debe ser https://servidor[:puerto], sin ruta: $url"
[[ $client =~ ^[^/]+/[^/]+/[^/]+/[^/]+$ ]] || die "El cliente X-Road debe ser instancia/clase/código/subsistema (DEN_XROAD_CLIENT o --client): '$client'"
ok "Configuración: $url, cliente $client"
if [[ -z $ca ]]; then
  warn "No hay CA del Security Server: se verificará contra las CA del sistema, y un certificado autofirmado fallará."
elif [[ ! -f $ca ]]; then
  die "No encuentro el archivo de la CA: $ca"
elif ! openssl x509 -in "$ca" -noout 2>/dev/null; then
  die "$ca no es un certificado PEM."
else
  if openssl x509 -in "$ca" -noout -checkend 0 >/dev/null; then
    ok "CA del Security Server: $(openssl x509 -in "$ca" -noout -subject | sed 's/^subject= *//'), vence $(openssl x509 -in "$ca" -noout -enddate | cut -d= -f2)"
  else
    bad "La CA del Security Server ya venció: pídele al operador la vigente."
  fi
fi

curl_args=(-sS --connect-timeout 8 --max-time 30)
[[ -z $ca ]] || curl_args+=(--cacert "$ca")

# 2. The Security Server answers -----------------------------------------------------------------
code=$(curl -sk --connect-timeout 8 --max-time 30 -o /dev/null -w '%{http_code}' "$url/" 2>/dev/null || true)
if [[ -z $code || $code == 000 ]]; then
  bad "El Security Server no responde en $url. Revisa el nombre ($host), la ruta de red y el cortafuegos: el operador debe permitir la salida del gateway."
  exit 1
fi
ok "El Security Server responde en $url (HTTP $code sin autenticar)"

# 3. Its certificate verifies against the operator's CA ------------------------------------------
# curl's messages differ by TLS library (OpenSSL, Schannel): decide by its exit code (60: the peer's
# certificate cannot be authenticated), and tell the CA from the name by asking the certificate.
rc=0; err=$(curl "${curl_args[@]}" -o /dev/null "$url/" 2>&1) || rc=$?
if ((rc == 0)); then
  ok "Su certificado TLS verifica contra la CA y coincide con el nombre del servidor"
else
  leaf=$(openssl s_client -connect "$hostport" -servername "$host" </dev/null 2>/dev/null | openssl x509 2>/dev/null || true)
  if [[ $host =~ ^[0-9.]+$ || $host == *:* ]]; then flag=-checkip; else flag=-checkhost; fi
  if ((rc == 60)) && [[ -n $leaf ]] && grep -q 'does NOT match' <<<"$(openssl x509 -noout "$flag" "$host" <<<"$leaf" 2>&1)"; then
    bad "El certificado del Security Server no incluye el nombre $host. El gateway también verifica el nombre: usa en DEN_XROAD_SECURITY_SERVER_URL el nombre que está en el certificado."
  elif ((rc == 60)); then
    bad "El certificado TLS del Security Server no verifica contra la CA entregada. Pídele al operador la CA que firma el certificado TLS interno del Security Server (o el propio certificado, si es autofirmado)."
  else
    bad "Falló la conexión TLS (curl $rc): ${err:0:200}"
  fi
  [[ -z $leaf ]] || openssl x509 -noout -subject -issuer -ext subjectAltName <<<"$leaf" 2>/dev/null | sed 's/^/    /' || true
fi

# 4. One call as the gateway does it -------------------------------------------------------------
if [[ $cmd == call ]]; then
  [[ $service =~ ^[^/%?#\$[:cntrl:]]+(/[^/%?#\$[:cntrl:]]+){3,}$ ]] ||
    die "serviceId/ruta no válido: partes separadas por /, sin % ? # \$ (instancia/clase/miembro[/subsistema]/servicio[/ruta])."
  [[ $service != *"/../"* && $service != */.. && $service != *"/./"* ]] || die "La ruta no puede llevar . ni .."
  extra=()
  if [[ -n $cert || -n $key ]]; then
    [[ -f $cert && -f $key ]] || die "--cert y --key deben ser archivos."
    extra=(--cert "$cert" --key "$key")
  else
    warn "Sin --cert/--key: el Security Server verá una conexión sin certificado de cliente."
  fi
  hdr=$(mktemp); body=$(mktemp); trap 'rm -f "$hdr" "$body"' EXIT
  status=$(curl "${curl_args[@]}" "${extra[@]}" -H "X-Road-Client: $client" -D "$hdr" -o "$body" -w '%{http_code}' "$url/r1/$service" 2>&1) || true
  printf '  GET /r1/%s → HTTP %s\n' "$service" "$status"
  xerr=$(grep -i '^x-road-error:' "$hdr" | tr -d '\r' | cut -d: -f2- | xargs || true)
  # The body is never printed or kept: only the error's own type and message, which carry no data.
  etype=$(grep -o '"type" *: *"[^"]*"' "$body" | head -1 | sed 's/.*: *"//; s/"$//' || true)
  emsg=$(grep -o '"message" *: *"[^"]*"' "$body" | head -1 | sed 's/.*: *"//; s/"$//' || true)
  [[ -z $xerr && -z $etype ]] || printf '  error X-Road: %s %s\n' "${xerr:-$etype}" "${emsg:+— $emsg}"
  case $status in
    2??) ok "El servicio respondió a través del Security Server ($(wc -c <"$body" | xargs) bytes; el contenido no se muestra)" ;;
    400) bad "El Security Server rechazó la petición: revisa el identificador $service (instancia, clase, miembro, subsistema, servicio) y la cabecera X-Road-Client." ;;
    401 | 403) bad "Acceso negado. Revisa con el operador: 1) el subsistema $client está registrado y aprobado como cliente, 2) su certificado TLS interno es el certificado que presenta esta conexión, 3) el servicio da acceso a ese subsistema." ;;
    404) bad "El Security Server no conoce ese servicio o esa ruta: revisa el identificador y que el servicio esté publicado y habilitado." ;;
    5??) bad "Error del lado del operador o del proveedor ($status). Si el error X-Road habla del proveedor, el servicio de la entidad no responde; si habla del Security Server, es suyo." ;;
    *) bad "Respuesta inesperada ($status)." ;;
  esac
fi

((FAILED == 0)) || exit 1
ok "Todo en orden de este lado."
