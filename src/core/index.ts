export const CORE_VERSION = '0.1.0';

export function greet(): string {
  return 'MeetingLedger core';
}

export * from './model/index.js';
export * from './parser/index.js';
export * from './extract/index.js';
export * from './storage/index.js';
export * from './export/index.js';
