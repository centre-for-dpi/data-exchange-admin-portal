// install.sh mail-test: the command exists, is dispatched and documented, and never prints the
// SMTP password (it reports only host and port).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const installer = readFileSync(join(root, 'install.sh'), 'utf8');
const body = installer.match(/^cmd_mail_test\(\) \{[\s\S]*?^\}/m)?.[0] ?? '';

describe('install.sh: mail-test', () => {
  it('is a valid script, dispatched, and listed in the help', () => {
    execFileSync('bash', ['-n', join(root, 'install.sh')]);
    expect(installer).toMatch(/^ {2}mail-test\) shift; cmd_mail_test "\$@" ;;$/m);
    expect(installer).toMatch(/^# {3}sudo \.\/install\.sh mail-test <address>/m);
  });

  it('prints the server and the user flag, not the URL or the password', () => {
    expect(body).toContain('u.host');
    expect(body).not.toMatch(/console\.log\([^)]*(DEN_SMTP_URL|password)/i);
    expect(body).not.toContain('--password "$KC_BOOTSTRAP_ADMIN_PASSWORD" 2>&1');
  });

  it('is documented in both languages', () => {
    for (const file of [
      'docs/OPERATIONS.md',
      'docs/es/OPERATIONS.md',
      'docs/INSTALL.md',
      'docs/es/INSTALL.md',
    ]) {
      expect(readFileSync(join(root, file), 'utf8'), file).toContain('mail-test');
    }
  });
});
