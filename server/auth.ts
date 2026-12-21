import crypto from 'node:crypto';

const IS_PRODUCTION = process.env.NODE_ENV === 'production';

function resolveTokenSecret(): string {
  const fromEnv = process.env.DEALER_TOKEN_SECRET?.trim();
  if (fromEnv && fromEnv.length >= 24) {
    return fromEnv;
  }
  if (IS_PRODUCTION) {
    throw new Error(
      'DEALER_TOKEN_SECRET environment variable (min 24 chars) is required in production.',
    );
  }
  // Ephemeral random secret in non-production when unset (never a hardcoded secret literal).
  console.warn(
    '[SECURITY] DEALER_TOKEN_SECRET is not set; using an ephemeral random secret for this dev session.',
  );
  return crypto.randomBytes(32).toString('hex');
}

const TOKEN_SECRET = resolveTokenSecret();
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
const SCRYPT_KEYLEN = 64;

export interface DealerTokenPayload {
  dealerId: string;
  code: string;
  jti: string;
  exp: number;
}

export function isDevelopmentMode(): boolean {
  return process.env.NODE_ENV === 'development';
}

export function hashSecret(value: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(value, salt, SCRYPT_KEYLEN).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function hashLegacySha256(value: string): string {
  return crypto.createHash('sha256').update(`azar:${value}`).digest('hex');
}

export function verifySecret(
  value: string,
  storedHash: string,
): { valid: boolean; needsUpgrade: boolean } {
  if (storedHash.startsWith('scrypt$')) {
    const parts = storedHash.split('$');
    if (parts.length !== 3) return { valid: false, needsUpgrade: false };
    const [, salt, expectedHex] = parts;
    if (!salt || !expectedHex) return { valid: false, needsUpgrade: false };
    try {
      const derived = crypto.scryptSync(value, salt, SCRYPT_KEYLEN);
      const expected = Buffer.from(expectedHex, 'hex');
      if (derived.length !== expected.length) return { valid: false, needsUpgrade: false };
      return {
        valid: crypto.timingSafeEqual(derived, expected),
        needsUpgrade: false,
      };
    } catch {
      return { valid: false, needsUpgrade: false };
    }
  }

  // Backward compatibility for legacy SHA-256 hashes (auto-upgraded to scrypt on login)
  const candidate = Buffer.from(hashLegacySha256(value), 'utf8');
  const expected = Buffer.from(storedHash, 'utf8');
  if (candidate.length !== expected.length) return { valid: false, needsUpgrade: false };
  const valid = crypto.timingSafeEqual(candidate, expected);
  return { valid, needsUpgrade: valid };
}

export function createDealerToken(dealerId: string, code: string): string {
  const payload: DealerTokenPayload = {
    dealerId,
    code,
    jti: crypto.randomBytes(16).toString('hex'),
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', TOKEN_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyDealerToken(
  authHeader: string | undefined,
  isRevoked?: (jti: string) => boolean,
): DealerTokenPayload | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const raw = authHeader.slice(7).trim();
  const dotIdx = raw.indexOf('.');
  if (dotIdx <= 0) return null;

  const encoded = raw.slice(0, dotIdx);
  const providedSig = raw.slice(dotIdx + 1);
  const expectedSig = crypto
    .createHmac('sha256', TOKEN_SECRET)
    .update(encoded)
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8'),
    ) as DealerTokenPayload;
    if (
      typeof parsed.dealerId !== 'string' ||
      typeof parsed.code !== 'string' ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    if (Date.now() > parsed.exp) return null;
    if (parsed.jti && isRevoked?.(parsed.jti)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function generateOtpCode(): string {
  return String(crypto.randomInt(1000, 10000));
}
