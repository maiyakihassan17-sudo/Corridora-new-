import crypto from 'node:crypto';

export const PIN_LENGTH = 4;
export const PIN_MAX_ATTEMPTS = 5;
export const PIN_REISSUE_COOLDOWN_MS = 60_000;

let fallbackSecret: string | null = null;

function getPinSecret(): string {
  const configured = process.env['PIN_HMAC_SECRET'];
  if (configured && configured.length >= 16) {
    return configured;
  }
  if (!fallbackSecret) {
    fallbackSecret = crypto.randomBytes(32).toString('hex');
    console.warn(
      'PIN_HMAC_SECRET is unset or shorter than 16 chars; using an ephemeral process secret. Set PIN_HMAC_SECRET in production.'
    );
  }
  return fallbackSecret;
}

export function generateBoardingPin(): string {
  return crypto.randomInt(0, 10_000).toString().padStart(PIN_LENGTH, '0');
}

export function isValidPinFormat(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}

export function computePinDigest(
  bookingId: string,
  pin: string,
  secret: string = getPinSecret()
): string {
  return crypto
    .createHmac('sha256', secret)
    .update(`${bookingId}:${pin}`)
    .digest('hex');
}

export function verifyPinDigest(
  bookingId: string,
  candidatePin: string,
  expectedDigest: string,
  secret: string = getPinSecret()
): boolean {
  if (!isValidPinFormat(candidatePin)) {
    return false;
  }
  const actualHex = computePinDigest(bookingId, candidatePin, secret);
  if (actualHex.length !== expectedDigest.length) {
    return false;
  }
  const actualBuf = Buffer.from(actualHex, 'hex');
  const expectedBuf = Buffer.from(expectedDigest, 'hex');
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}
