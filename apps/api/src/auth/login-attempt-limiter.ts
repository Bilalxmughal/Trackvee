import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';

type LoginScope = 'account' | 'vehicle';

const WINDOW_MS = 15 * 60_000;
const MAX_FAILURES = 10;
const MAX_TRACKED_IDENTIFIERS = 10_000;

@Injectable()
export class LoginAttemptLimiter {
  private readonly failures = new Map<string, number[]>();
  private operations = 0;

  assertAllowed(scope: LoginScope, identifier: string, now = Date.now()): void {
    const key = this.key(scope, identifier);
    const attempts = this.activeAttempts(key, now);
    if (attempts.length < MAX_FAILURES) return;

    const retryAfterSeconds = Math.max(1, Math.ceil((attempts[0]! + WINDOW_MS - now) / 1000));
    throw new HttpException({
      message: 'Too many failed login attempts. Try again later.',
      retryAfterSeconds,
    }, HttpStatus.TOO_MANY_REQUESTS);
  }

  recordFailure(scope: LoginScope, identifier: string, now = Date.now()): void {
    const key = this.key(scope, identifier);
    const attempts = this.activeAttempts(key, now);
    attempts.push(now);
    this.failures.set(key, attempts);
    if (this.failures.size > MAX_TRACKED_IDENTIFIERS) {
      const oldestKey = this.failures.keys().next().value as string | undefined;
      if (oldestKey) this.failures.delete(oldestKey);
    }
  }

  recordSuccess(scope: LoginScope, identifier: string): void {
    this.failures.delete(this.key(scope, identifier));
  }

  private activeAttempts(key: string, now: number): number[] {
    const attempts = (this.failures.get(key) ?? []).filter(timestamp => now - timestamp < WINDOW_MS);
    if (attempts.length) this.failures.set(key, attempts);
    else this.failures.delete(key);

    this.operations += 1;
    if (this.operations % 256 === 0) {
      for (const [storedKey, timestamps] of this.failures) {
        if (!timestamps.some(timestamp => now - timestamp < WINDOW_MS)) this.failures.delete(storedKey);
      }
    }
    return attempts;
  }

  private key(scope: LoginScope, identifier: string): string {
    const normalized = scope === 'vehicle'
      ? identifier.toUpperCase().replace(/[^A-Z0-9]/g, '')
      : identifier.trim().toLowerCase();
    const digest = createHash('sha256').update(normalized).digest('hex');
    return `${scope}:${digest}`;
  }
}
