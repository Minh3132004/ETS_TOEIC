import { describe, expect, it } from 'vitest';
import { isJwtExpiringSoon } from './httpClient';

function makeUnsignedJwt(expSeconds: number): string {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = btoa(JSON.stringify({ sub: '1', exp: expSeconds }));
  return `${header}.${payload}.sig`;
}

describe('httpClient JWT expiry helper', () => {
  it('flags expired or near-expiry JWTs for proactive HttpOnly cookie refresh', () => {
    const nowSec = Math.floor(Date.now() / 1000);
    expect(isJwtExpiringSoon(makeUnsignedJwt(nowSec - 10))).toBe(true);
    expect(isJwtExpiringSoon(makeUnsignedJwt(nowSec + 30), 60)).toBe(true);
  });

  it('keeps fresh JWTs valid without triggering unnecessary refresh', () => {
    const nowSec = Math.floor(Date.now() / 1000);
    expect(isJwtExpiringSoon(makeUnsignedJwt(nowSec + 3600), 60)).toBe(false);
    expect(isJwtExpiringSoon('malformed-token')).toBe(false);
  });
});
