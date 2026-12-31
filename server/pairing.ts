import { randomInt } from "node:crypto";
import type { PairingCode } from "../schemas/device.ts";
import type { SecretFile } from "../storage/secret-file.ts";

// No characters that are easy to mix up when read from one screen and typed on another.
const ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz";
const CODE_LENGTH = 12;
const CODE_MINUTES = 10;
const MAX_FAILURES = 10;
const FAILURE_WINDOW_MS = 15 * 60_000;

export function generateCode(): string {
  return Array.from({ length: CODE_LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
}

/**
 * One-time codes that let a new device in. A paired device can create short-lived ones.
 * The setup code lives in a file instead: it lets in the first device, and is also the way
 * back in after losing every device.
 */
export class Pairing {
  private readonly setupCode: SecretFile;
  private readonly codes = new Map<string, number>();
  private failures: number[] = [];

  constructor(setupCode: SecretFile) {
    this.setupCode = setupCode;
  }

  issue(now = Date.now()): PairingCode {
    const code = generateCode();
    const expires = now + CODE_MINUTES * 60_000;
    this.codes.set(code, expires);
    return { code, expiresAt: new Date(expires).toISOString() };
  }

  /** Each code works once. Too many wrong guesses pause pairing for everyone. */
  redeem(code: string, now = Date.now()): "ok" | "wrong" | "paused" {
    this.failures = this.failures.filter((at) => now - at < FAILURE_WINDOW_MS);
    if (this.failures.length >= MAX_FAILURES) return "paused";

    const expires = this.codes.get(code);
    this.codes.delete(code);
    if (expires !== undefined && expires > now) return "ok";
    if (code !== "" && code === this.setupCode.read()) {
      this.setupCode.remove();
      return "ok";
    }
    this.failures.push(now);
    return "wrong";
  }
}
