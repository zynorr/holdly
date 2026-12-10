import { describe, expect, it } from 'vitest';
import { resolveAppUrl } from './constants';

describe('resolveAppUrl', () => {
  it('falls back to the current deployment origin, not a placeholder domain', () => {
    expect(resolveAppUrl(undefined, 'https://holdly.pages.dev')).toBe('https://holdly.pages.dev');
  });

  it('prefers an explicit env URL and strips trailing slashes', () => {
    expect(resolveAppUrl('https://app.example.test/', 'http://localhost:3003')).toBe(
      'https://app.example.test',
    );
  });

  it('strips a trailing slash from the browser origin', () => {
    expect(resolveAppUrl('', 'https://holdly.pages.dev/')).toBe('https://holdly.pages.dev');
  });

  it('has a local fallback when neither value exists', () => {
    expect(resolveAppUrl(undefined, undefined)).toBe('http://localhost:3000');
  });
});
