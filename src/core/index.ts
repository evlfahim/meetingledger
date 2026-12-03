export const CORE_VERSION = '0.1.0';

export function greet(): string {
  return 'MeetingLedger core';
}

export * from './model';
export * from './parser';
export * from './extract';
export * from './storage';
export * from './export';
