// `pnpm xroad-cert`; in a deployment, `./install.sh xroad cert` or
// `node dist/admin/xroad-cert-cli.js` inside the api container. Prints the gateway's X-Road client
// certificate (public part only) so the operator can register it in its Security Server before any
// API is published on X-Road: the reconciler would issue it only with the first one (M4-05).
// It issues the certificate if there is none; the reconciler then presents this same one.
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { AuditService } from '../audit/audit.service.js';
import { StepCaClient } from '../credentials/step-ca.client.js';
import { loadDevEnv } from '../dev-env.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { parseHostNames } from '../reconcilers/apisix/desired-state.js';
import {
  GatewayCertificates,
  type IssuedGatewayCertificate,
} from '../reconcilers/apisix/gateway-certificates.js';

const USAGE = [
  'usage: xroad-cert [--chain]',
  'Prints the certificate in PEM on the standard output, and its details on the error output.',
  '--chain: also the intermediates that issued it (the Security Server needs the certificate only).',
].join('\n');

const PEM_CERT = /-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g;

export interface XroadCertCliDeps {
  /** X-Road is configured in this deployment (DEN_XROAD_SECURITY_SERVER_URL and _CLIENT). */
  configured: boolean;
  /** The CN the gateway presents: <DEN_GATEWAY_CLIENT_NAME>.xroad. */
  commonName: string;
  /** The current certificate, issued if there is none. */
  certificate: () => Promise<
    Pick<IssuedGatewayCertificate, 'certificatePem' | 'fingerprint' | 'notAfter'>
  >;
  print: (line: string) => void;
  printError: (line: string) => void;
}

/** The certificates in a PEM text, and nothing else in it (never a key). */
const certificatesOf = (pem: string): string[] => pem.match(PEM_CERT) ?? [];

/** The certificate itself, without the chain that follows it. */
export const leafOf = (chainPem: string): string => `${certificatesOf(chainPem)[0] ?? ''}\n`;

/** Runs the command; returns the exit code (0 done, 1 refused, 2 bad usage). */
export async function runXroadCertCli(argv: string[], deps: XroadCertCliDeps): Promise<number> {
  let chain: boolean;
  try {
    chain =
      parseArgs({ args: argv, options: { chain: { type: 'boolean' } } }).values.chain ?? false;
  } catch (error) {
    deps.printError(`${(error as Error).message}\n${USAGE}`);
    return 2;
  }
  if (!deps.configured) {
    deps.printError(
      'error: X-Road is not configured here (DEN_XROAD_SECURITY_SERVER_URL and DEN_XROAD_CLIENT). Run ./install.sh xroad first.',
    );
    return 1;
  }
  const issued = await deps.certificate();
  deps.printError(`subject:    CN=${deps.commonName}`);
  deps.printError(`sha256:     ${issued.fingerprint}`);
  deps.printError(`valid until ${issued.notAfter.toISOString()}`);
  deps.printError(
    "Register it in the Security Server as the internal TLS certificate of the gateway's subsystem. The private key never leaves the gateway.",
  );
  const certificates = certificatesOf(issued.certificatePem);
  deps.print((chain ? certificates : certificates.slice(0, 1)).join('\n'));
  return 0;
}

async function main(): Promise<void> {
  loadDevEnv();
  const prisma = new PrismaService();
  try {
    const gateway = new GatewayCertificates(prisma, new AuditService(), new StepCaClient());
    const commonName = `${parseHostNames(process.env.DEN_GATEWAY_CLIENT_NAME ?? 'den-gateway')[0] ?? ''}.xroad`;
    process.exitCode = await runXroadCertCli(process.argv.slice(2), {
      configured: Boolean(
        process.env.DEN_XROAD_SECURITY_SERVER_URL?.trim() && process.env.DEN_XROAD_CLIENT?.trim(),
      ),
      commonName,
      certificate: () => gateway.upstreamClient(commonName),
      print: (line) => process.stdout.write(`${line}\n`),
      printError: (line) => process.stderr.write(`${line}\n`),
    });
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
}
