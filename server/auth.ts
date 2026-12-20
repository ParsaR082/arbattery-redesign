import crypto from 'node:crypto';

const TOKEN_SECRET =
  process.env.DEALER_TOKEN_SECRET || 'azar-battery-local-dev-secret-change-in-prod-v1';
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;

export interface DealerTokenPayload {
  dealerId: string;
  code: string;
  exp: number;
}

export function hashSecret(value: string): string {
  return crypto.createHash('sha256').update(`azar:${value}`).digest('hex');
}

export function createDealerToken(dealerId: string, code: string): string {
  const payload: DealerTokenPayload = {
    dealerId,
    code,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', TOKEN_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyDealerToken(authHeader: string | undefined): DealerTokenPayload | null {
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
    return parsed;
  } catch {
    return null;
  }
}

export function generateOtpCode(): string {
  return String(crypto.randomInt(1000, 10000));
}
