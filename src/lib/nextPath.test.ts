import { describe, expect, it } from 'vitest';
import { safeNextPath } from './nextPath';

describe('safeNextPath', () => {
  it('keeps in-app destinations, including query strings', () => {
    expect(safeNextPath('/deals/new')).toBe('/deals/new');
    expect(safeNextPath('/deals/ABC123?tab=vault')).toBe('/deals/ABC123?tab=vault');
  });

  it('falls back for missing, protocol-relative, or absolute URLs', () => {
    expect(safeNextPath(null)).toBe('/dashboard');
    expect(safeNextPath('')).toBe('/dashboard');
    expect(safeNextPath('//evil.example')).toBe('/dashboard');
    expect(safeNextPath('https://evil.example')).toBe('/dashboard');
  });
});
