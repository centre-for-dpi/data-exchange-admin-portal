// `install.sh xroad` (M4-05): the function runs as written in install.sh, on a temporary .env and
// folder, with Compose stubbed out.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '..');
const installer = readFileSync(join(root, 'install.sh'), 'utf8');
const fn = (name) => {
  const match = new RegExp(`^${name}\\(\\) \\{\\n[\\s\\S]*?\\n\\}$`, 'm').exec(installer);
  if (!match) throw new Error(`${name} not found in install.sh`);
  return match[0];
};

const slash = (p) => p.replaceAll('\\', '/');
const dirs = [];
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

/** A self-signed certificate, as a Security Server's internal TLS certificate usually is. */
function certificate(dir) {
  const file = join(dir, 'ss.pem');
  const r = spawnSync(
    'openssl',
    ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', join(dir, 'ss.key')]
      .concat(['-out', file, '-days', '30', '-subj', '/CN=ss.test'])
      .concat(['-addext', 'basicConstraints=critical,CA:TRUE']),
    { encoding: 'utf8' },
  );
  if (r.status !== 0) throw new Error(`openssl: ${r.stderr}`);
  return slash(file);
}

/** Runs `./install.sh xroad <args>` with .env holding these lines. */
function run(args, lines = ['DEN_GATEWAY_CLIENT_NAME=den-gateway']) {
  const dir = mkdtempSync(join(tmpdir(), 'den-xroad-'));
  dirs.push(dir);
  const work = slash(dir);
  const envFile = join(dir, '.env');
  writeFileSync(envFile, `${lines.join('\n')}\n`);
  const script = [
    'set -euo pipefail',
    `ROOT=${JSON.stringify(work)}`,
    `ENV_FILE=${JSON.stringify(slash(envFile))}`,
    'info() { printf "info: %s\\n" "$*"; }',
    'warn() { printf "warn: %s\\n" "$*"; }',
    'ok() { printf "ok: %s\\n" "$*"; }',
    'step() { :; }',
    'fail() { printf "%s\\n" "$*" >&2; exit 1; }',
    'require_install() { :; }',
    'yes_no() { return 0; }',
    'dc() { printf "dc %s\\n" "$*"; }',
    fn('env_get'),
    fn('env_set'),
    fn('env_quote'),
    fn('cmd_xroad'),
    `cmd_xroad ${args(work)}`,
  ].join('\n');
  const r = spawnSync('bash', ['-c', script], { encoding: 'utf8' });
  return { ...r, dir: work, env: readFileSync(envFile, 'utf8') };
}
const valueIn = (env, name) =>
  (env.match(new RegExp(`^${name}=(.*)$`, 'm'))?.[1] ?? '').replace(/^'(.*)'$/, '$1');

describe('install.sh xroad', { timeout: 30_000 }, () => {
  it('writes the settings, keeps the CA where the API mounts it, and recreates the API', () => {
    const source = certificate(mkdtempSync(join(tmpdir(), 'den-xroad-ca-')));
    dirs.push(resolve(source, '..'));
    const r = run(
      () =>
        `set --url https://ss.example:8443/ --client CO/GOV/9000000001/DEN-GATEWAY --ca ${source}`,
    );
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(valueIn(r.env, 'DEN_XROAD_SECURITY_SERVER_URL')).toBe('https://ss.example:8443');
    expect(valueIn(r.env, 'DEN_XROAD_CLIENT')).toBe('CO/GOV/9000000001/DEN-GATEWAY');
    expect(valueIn(r.env, 'DEN_XROAD_SECURITY_SERVER_CA')).toBe('/etc/den/xroad-ss-ca.pem');
    expect(valueIn(r.env, 'DEN_XROAD_CA_FILE')).toBe(`${r.dir}/xroad/ss-ca.pem`);
    expect(existsSync(join(r.dir, 'xroad', 'ss-ca.pem'))).toBe(true);
    expect(r.stdout).toContain('dc up -d --wait --wait-timeout 300 api');
    expect(r.stdout).toContain('xroad cert --out');
  });

  it('refuses a URL that is not https, a client without four parts, and a file that is no certificate', () => {
    const source = certificate(mkdtempSync(join(tmpdir(), 'den-xroad-ca-')));
    dirs.push(resolve(source, '..'));
    const client = 'CO/GOV/9000000001/DEN-GATEWAY';
    const http = run(() => `set --url http://ss.example --client ${client} --ca ${source}`);
    expect(http.status).toBe(1);
    expect(http.stderr).toContain('https');
    const three = run(
      () => `set --url https://ss.example --client CO/GOV/9000000001 --ca ${source}`,
    );
    expect(three.status).toBe(1);
    expect(three.stderr).toContain('cuatro partes');
    const slashy = run(
      () => `set --url https://ss.example --client CO/GOV/90/DEN%2FGATEWAY --ca ${source}`,
    );
    expect(slashy.status).toBe(1);
    const notPem = run(
      (dir) => `set --url https://ss.example --client ${client} --ca ${writeNotPem(dir)}`,
    );
    expect(notPem.status).toBe(1);
    expect(notPem.env).not.toContain('DEN_XROAD_SECURITY_SERVER_URL=');
  });

  it('prints the gateway certificate through the API container, into a file on request', () => {
    const r = run((dir) => `cert --out ${dir}/gateway.pem --chain`);
    expect(r.status).toBe(0);
    const saved = readFileSync(join(r.dir, 'gateway.pem'), 'utf8');
    expect(saved).toContain(
      'dc exec -T api node --enable-source-maps dist/admin/xroad-cert-cli.js --chain',
    );
    expect(r.stdout).toContain('gateway.pem');
    expect(run(() => 'cert --out').status).toBe(1);
  });

  it('shows what is set, and `off` clears it', () => {
    const set = [
      'DEN_GATEWAY_CLIENT_NAME=den-gateway',
      "DEN_XROAD_SECURITY_SERVER_URL='https://ss.example:8443'",
      "DEN_XROAD_CLIENT='CO/GOV/9000000001/DEN-GATEWAY'",
    ];
    const show = run(() => 'show', set);
    expect(show.stdout).toContain('https://ss.example:8443');
    expect(show.stdout).toContain('CO/GOV/9000000001/DEN-GATEWAY');
    const off = run(() => 'off', set);
    expect(off.status).toBe(0);
    expect(valueIn(off.env, 'DEN_XROAD_SECURITY_SERVER_URL')).toBe('');
    expect(valueIn(off.env, 'DEN_XROAD_CLIENT')).toBe('');
    expect(run(() => 'show').stdout).toContain('no está configurado');
  });
});

function writeNotPem(dir) {
  const file = join(dir, 'not-a-certificate.txt');
  writeFileSync(file, 'hello\n');
  return file;
}
