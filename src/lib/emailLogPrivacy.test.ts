import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EMAIL_LOG_RECIPIENT_REDACTED } from './emailLogPrivacy';

const files = [
  'src/routes/lovable/email/auth/webhook.ts',
  'src/routes/lovable/email/queue/process.ts',
];

describe('email delivery log privacy', () => {
  it('uses a redacted marker instead of storing recipient addresses', () => {
    expect(EMAIL_LOG_RECIPIENT_REDACTED).toBe('[redacted]');
    for (const file of files) {
      const source = readFileSync(file, 'utf8');
      expect(source).toContain('recipient_email: EMAIL_LOG_RECIPIENT_REDACTED');
      expect(source).not.toMatch(/recipient_email:\s*payload\.(to|data\.email)/);
    }
  });

  it('does not write recipient addresses or partially redacted addresses to auth logs', () => {
    const source = readFileSync(files[0]!, 'utf8');
    expect(source).not.toContain('email_redacted:');
    expect(source).not.toContain('function redactEmail(');
  });
});
