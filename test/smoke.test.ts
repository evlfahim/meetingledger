import { describe, it, expect } from 'vitest';
import { greet, CORE_VERSION } from '../src/core/index';

describe('core harness', () => {
  it('exposes version and greeting', () => {
    expect(CORE_VERSION).toBe('0.1.0');
    expect(greet()).toBe('MeetingLedger core');
  });
});
