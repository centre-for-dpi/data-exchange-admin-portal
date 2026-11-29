import { describe, expect, it, vi } from 'vitest';
import { leafOf, runXroadCertCli, type XroadCertCliDeps } from './xroad-cert-cli.js';

const CERT = (n: string) => `-----BEGIN CERTIFICATE-----\n${n}\n-----END CERTIFICATE-----\n`;
const chain = `${CERT('LEAF')}${CERT('INTERMEDIATE')}`;

function deps(overrides: Partial<XroadCertCliDeps> = {}) {
  const out: string[] = [];
  const err: string[] = [];
  const d: XroadCertCliDeps = {
    configured: true,
    commonName: 'den-gateway.xroad',
    certificate: vi.fn(() =>
      Promise.resolve({
        certificatePem: chain,
        fingerprint: 'ab:cd',
        notBefore: new Date('2026-11-22T00:00:00Z'),
        notAfter: new Date('2027-02-20T00:00:00Z'),
      }),
    ),
    now: () => new Date('2026-12-01T00:00:00Z'),
    print: (l) => out.push(l),
    printError: (l) => err.push(l),
    ...overrides,
  };
  return { d, out, err };
}

describe('xroad-cert command line', () => {
  it('prints the certificate alone, and its details apart', async () => {
    const { d, out, err } = deps();
    expect(await runXroadCertCli([], d)).toBe(0);
    expect(out.join('\n')).toBe(CERT('LEAF').trimEnd());
    expect(out.join('\n')).not.toContain('INTERMEDIATE');
    expect(err.join('\n')).toContain('CN=den-gateway.xroad');
    expect(err.join('\n')).toContain('ab:cd');
    expect(err.join('\n')).toContain('2027-02-20');
    // Details never go to the standard output, which is redirected into a file.
    expect(out.join('\n')).not.toContain('sha256');
  });

  it('--chain adds the issuing certificates', async () => {
    const { d, out } = deps();
    expect(await runXroadCertCli(['--chain'], d)).toBe(0);
    expect(out.join('\n')).toContain('INTERMEDIATE');
  });

  it('refuses, without issuing anything, when X-Road is not configured', async () => {
    const { d, out, err } = deps({ configured: false });
    expect(await runXroadCertCli([], d)).toBe(1);
    expect(d.certificate).not.toHaveBeenCalled();
    expect(out).toEqual([]);
    expect(err.join('\n')).toContain('install.sh xroad');
  });

  it('answers a bad option with the usage', async () => {
    const { d, err } = deps();
    expect(await runXroadCertCli(['--nope'], d)).toBe(2);
    expect(err.join('\n')).toContain('usage: xroad-cert');
    expect(d.certificate).not.toHaveBeenCalled();
  });

  it('never prints a private key', async () => {
    const { d, out, err } = deps({
      certificate: vi.fn(() =>
        Promise.resolve({
          certificatePem: `${chain}-----BEGIN PRIVATE KEY-----\nSECRET\n-----END PRIVATE KEY-----\n`,
          fingerprint: 'ab:cd',
          notBefore: new Date('2026-11-22T00:00:00Z'),
          notAfter: new Date('2027-02-20T00:00:00Z'),
        }),
      ),
    });
    await runXroadCertCli(['--chain'], d);
    expect([...out, ...err].join('\n')).not.toContain('SECRET');
  });

  it('says when the renewal starts, and warns when it already has', async () => {
    const early = deps();
    await runXroadCertCli([], early.d);
    // 90 days from 2026-11-22: the last third starts on 2027-01-21.
    const earlyText = early.err.join(' ');
    expect(earlyText).toContain('renews it from 2027-01-21');
    expect(earlyText).not.toContain('WARNING');
    const late = deps({ now: () => new Date('2027-02-01T00:00:00Z') });
    await runXroadCertCli([], late.d);
    expect(late.err.join(' ')).toContain('WARNING: it is already in its renewal window');
  });

  it('leafOf is empty-safe', () => {
    expect(leafOf('')).toBe('\n');
  });
});
