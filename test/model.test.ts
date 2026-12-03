import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { validateLedger, assertValidLedger, ValidationError } from '../src/core/model/validate';
import type { Ledger } from '../src/core/model/types';

const here = dirname(fileURLToPath(import.meta.url));
const fixture = JSON.parse(readFileSync(join(here, 'fixtures', 'sample-ledger.json'), 'utf8')) as Ledger;

describe('ledger data model', () => {
  it('validates the sample fixture', () => {
    expect(validateLedger(fixture)).toEqual([]);
    expect(() => assertValidLedger(fixture)).not.toThrow();
  });

  it('rejects broken fixture (missing provenance)', () => {
    const broken: Ledger = JSON.parse(JSON.stringify(fixture));
    broken.decisions[0].provenance.quote = '';
    const issues = validateLedger(broken);
    expect(issues.some((i) => i.includes('quote'))).toBe(true);
  });

  it('rejects provenance pointing at unknown utterance', () => {
    const broken: Ledger = JSON.parse(JSON.stringify(fixture));
    broken.decisions[0].provenance.utteranceId = 'u-999';
    expect(validateLedger(broken).some((i) => i.includes('u-999'))).toBe(true);
  });

  it('rejects action linked to unknown task', () => {
    const broken: Ledger = JSON.parse(JSON.stringify(fixture));
    broken.actionItems[0].taskId = 't-999';
    expect(validateLedger(broken).some((i) => i.includes('t-999'))).toBe(true);
  });

  it('throws ValidationError from assertValidLedger', () => {
    const broken: Ledger = JSON.parse(JSON.stringify(fixture));
    broken.meeting.date = 'not-a-date';
    expect(() => assertValidLedger(broken)).toThrow(ValidationError);
  });
});
