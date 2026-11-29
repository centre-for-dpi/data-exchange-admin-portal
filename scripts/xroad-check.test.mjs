// scripts/xroad-check.sh against a stand-in Security Server: an HTTPS server with a certificate of
// its own, answering like PR-REST (docs/spikes/S-5.md). Needs bash, curl and openssl.
import { execFile, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:https';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const run = promisify(execFile);
const script = resolve(import.meta.dirname, 'xroad-check.sh');
const slash = (p) => p.replaceAll('\\', '/');

function certificate(dir, name, san) {
  const key = join(dir, `${name}.key`);
  const crt = join(dir, `${name}.pem`);
  const r = spawnSync(
    'openssl',
    ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', crt].concat([
      '-days',
      '30',
      '-subj',
      `/CN=${name}`,
      '-addext',
      `subjectAltName=${san}`,
    ]),
    { encoding: 'utf8' },
  );
  if (r.status !== 0) throw new Error(`openssl: ${r.stderr}`);
  return { key, crt };
}

let dir;
let server;
let nameServer;
let namePort;
let nameCa;
let port;
let ca;
let otherCa;
const client = 'CO/GOV/9000000001/DEN-GATEWAY';
const seenClients = [];

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'den-xroad-check-'));
  const ss = certificate(dir, 'ss', 'IP:127.0.0.1');
  ca = slash(ss.crt);
  otherCa = slash(certificate(dir, 'other', 'IP:127.0.0.1').crt);
  server = createServer({ key: readFileSync(ss.key), cert: readFileSync(ss.crt) }, (req, res) => {
    seenClients.push(req.headers['x-road-client']);
    if (req.url === '/r1/CO/GOV/8999999999/consulta/ok') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end('{"secret":"personal data that must not be printed"}');
    } else if (req.url === '/r1/CO/GOV/8999999999/consulta/denied') {
      res.writeHead(403, {
        'content-type': 'application/json',
        'x-road-error': 'Server.ServerProxy.AccessDenied',
      });
      res.end('{"type":"Server.ServerProxy.AccessDenied","message":"Request is not allowed"}');
    } else if (req.url === '/') {
      res.writeHead(404).end();
    } else {
      res.writeHead(404, { 'content-type': 'application/json' });
      res.end('{"type":"Client.UnknownService","message":"Unknown service"}');
    }
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  port = server.address().port;
  // A certificate that names another host than the one the gateway is told to use.
  const named = certificate(dir, 'named', 'DNS:ss.elsewhere.example');
  nameCa = slash(named.crt);
  nameServer = createServer(
    { key: readFileSync(named.key), cert: readFileSync(named.crt) },
    (req, res) => res.writeHead(404).end(),
  );
  await new Promise((done) => nameServer.listen(0, '127.0.0.1', done));
  namePort = nameServer.address().port;
});
afterAll(async () => {
  await new Promise((done) => server.close(done));
  await new Promise((done) => nameServer.close(done));
  rmSync(dir, { recursive: true, force: true });
});

/** Runs the script; never rejects: returns the exit code and the output. */
async function check(args) {
  try {
    const r = await run('bash', [script, ...args], {
      env: { ...process.env, ENV_FILE: join(dir, 'no-such.env') },
    });
    return { code: 0, out: r.stdout + r.stderr };
  } catch (e) {
    return { code: e.code, out: `${e.stdout}${e.stderr}` };
  }
}
const base = () => ['--url', `https://127.0.0.1:${port}`, '--client', client, '--ca', ca];

describe('xroad-check.sh', { timeout: 60_000 }, () => {
  it('passes when the Security Server answers and its certificate verifies', async () => {
    const r = await check(['check', ...base()]);
    expect(r.out).toContain('Su certificado TLS verifica');
    expect(r.code).toBe(0);
  });

  it('fails, and says so, with a CA that does not verify the certificate', async () => {
    const r = await check([
      'check',
      '--url',
      `https://127.0.0.1:${port}`,
      '--client',
      client,
      '--ca',
      otherCa,
    ]);
    expect(r.code).toBe(1);
    expect(r.out).toContain('no verifica contra la CA');
  });

  it('tells a wrong name apart from a wrong CA', async () => {
    const r = await check([
      'check',
      '--url',
      `https://127.0.0.1:${namePort}`,
      '--client',
      client,
      '--ca',
      nameCa,
    ]);
    expect(r.code).toBe(1);
    expect(r.out).toContain('no incluye el nombre 127.0.0.1');
  });

  it('fails when nothing answers', async () => {
    const r = await check([
      'check',
      '--url',
      'https://127.0.0.1:1',
      '--client',
      client,
      '--ca',
      ca,
    ]);
    expect(r.code).toBe(1);
    expect(r.out).toContain('no responde');
  });

  it('refuses a configuration that is incomplete or malformed', async () => {
    expect((await check(['check', '--url', 'http://ss.example', '--client', client])).code).toBe(2);
    expect(
      (await check(['check', '--url', `https://127.0.0.1:${port}`, '--client', 'CO/GOV/1'])).code,
    ).toBe(2);
  });

  it('calls a service as the gateway does, without printing its content', async () => {
    const r = await check(['call', 'CO/GOV/8999999999/consulta/ok', ...base()]);
    expect(r.code).toBe(0);
    expect(r.out).toContain('HTTP 200');
    expect(r.out).not.toContain('personal data');
    expect(seenClients).toContain(client);
  });

  it('explains a denied call with the operator-side checks', async () => {
    const r = await check(['call', 'CO/GOV/8999999999/consulta/denied', ...base()]);
    expect(r.code).toBe(1);
    expect(r.out).toContain('Server.ServerProxy.AccessDenied');
    expect(r.out).toContain('Acceso negado');
  });

  it('refuses a service id with characters the gateway refuses', async () => {
    for (const bad of ['CO/GOV/1/svc%2Fx', 'CO/GOV/1/svc?x=1', 'CO/GOV/1/../svc', 'CO/GOV/svc']) {
      const r = await check(['call', bad, ...base()]);
      expect(r.code, bad).toBe(2);
    }
  });
});
