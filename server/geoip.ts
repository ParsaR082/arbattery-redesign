import type { IncomingMessage } from 'node:http';
import type { DatabaseSync } from 'node:sqlite';

interface IpPrefixMapping {
  prefix: string;
  cityId: number;
  confidence: 'high' | 'medium';
  regionLabel: string;
}

// Simulated Iranian regional ISP prefixes (for local/demo GeoIP before MaxMind GeoLite2 .mmdb integration)
const IRAN_PREFIX_MAP: IpPrefixMapping[] = [
  { prefix: '5.119.', cityId: 41, confidence: 'high', regionLabel: 'ارومیه' },
  { prefix: '5.120.', cityId: 41, confidence: 'high', regionLabel: 'ارومیه' },
  { prefix: '89.165.', cityId: 41, confidence: 'medium', regionLabel: 'آذربایجان غربی' },
  { prefix: '2.176.', cityId: 11, confidence: 'high', regionLabel: 'تهران' },
  { prefix: '5.160.', cityId: 11, confidence: 'high', regionLabel: 'تهران' },
  { prefix: '37.255.', cityId: 11, confidence: 'medium', regionLabel: 'تهران' },
  { prefix: '185.4.', cityId: 31, confidence: 'high', regionLabel: 'تبریز' },
  { prefix: '5.114.', cityId: 31, confidence: 'medium', regionLabel: 'تبریز' },
  { prefix: '5.115.', cityId: 111, confidence: 'high', regionLabel: 'مشهد' },
  { prefix: '91.98.', cityId: 101, confidence: 'high', regionLabel: 'اصفهان' },
  { prefix: '5.117.', cityId: 171, confidence: 'high', regionLabel: 'شیراز' },
  { prefix: '5.116.', cityId: 51, confidence: 'high', regionLabel: 'کرج' },
  { prefix: '5.118.', cityId: 131, confidence: 'high', regionLabel: 'اهواز' },
];

const FOREIGN_VPN_PREFIXES = ['1.1.', '8.8.', '104.', '142.', '172.64.', '185.220.', '198.41.'];

export interface GeoIpResolution {
  ip: string;
  source: 'ip';
  confidence: 'high' | 'medium' | 'low';
  isVpnSuspected: boolean;
  isLocalhost: boolean;
  city: {
    id: number;
    provinceId: number;
    provinceName: string;
    nameFa: string;
    slug: string;
    lat: number;
    lng: number;
  };
}

function isPrivateOrLocalIp(ip: string): boolean {
  return (
    ip === '::1' ||
    ip === '127.0.0.1' ||
    ip === '::ffff:127.0.0.1' ||
    ip.startsWith('10.') ||
    ip.startsWith('192.168.') ||
    ip.startsWith('172.16.') ||
    ip.startsWith('172.17.') ||
    ip.startsWith('172.18.') ||
    ip.startsWith('172.19.') ||
    ip.startsWith('fc') ||
    ip.startsWith('fe80')
  );
}

function extractClientIp(req: IncomingMessage, queryIp?: string | null): string {
  const isDev = process.env.NODE_ENV === 'development';
  const trustProxy = process.env.TRUST_PROXY === 'true';

  if (queryIp && queryIp.trim().length > 0 && isDev) {
    return queryIp.trim();
  }
  const simulated = req.headers['x-simulated-ip'];
  if (typeof simulated === 'string' && simulated.trim() && isDev) {
    return simulated.trim();
  }
  if (trustProxy) {
    const cf = req.headers['cf-connecting-ip'];
    if (typeof cf === 'string' && cf.trim()) return cf.trim();
    const xff = req.headers['x-forwarded-for'];
    if (typeof xff === 'string' && xff.trim()) {
      return xff.split(',')[0].trim();
    }
  }
  const remote = req.socket.remoteAddress ?? '127.0.0.1';
  return remote.startsWith('::ffff:') ? remote.slice(7) : remote;
}

interface CityRow {
  id: number;
  province_id: number;
  province_name: string;
  name_fa: string;
  slug: string;
  lat: number;
  lng: number;
}

export function resolveIpLocation(
  db: DatabaseSync,
  req: IncomingMessage,
  queryIp?: string | null,
): GeoIpResolution {
  const ip = extractClientIp(req, queryIp);
  const local = isPrivateOrLocalIp(ip);

  let cityId = 41; // ارومیه (خاستگاه برند آذر باتری)
  let confidence: 'high' | 'medium' | 'low' = local ? 'medium' : 'low';
  let isVpnSuspected = false;

  if (!local) {
    const matchedIran = IRAN_PREFIX_MAP.find((m) => ip.startsWith(m.prefix));
    if (matchedIran) {
      cityId = matchedIran.cityId;
      confidence = matchedIran.confidence;
    } else if (FOREIGN_VPN_PREFIXES.some((p) => ip.startsWith(p))) {
      isVpnSuspected = true;
      confidence = 'low';
    }
  }

  const row = db
    .prepare(
      `SELECT c.id, c.province_id, p.name_fa AS province_name, c.name_fa, c.slug, c.lat, c.lng
       FROM cities c
       JOIN provinces p ON p.id = c.province_id
       WHERE c.id = ?`,
    )
    .get(cityId) as unknown as CityRow | undefined;

  const fallback =
    row ??
    (db
      .prepare(
        `SELECT c.id, c.province_id, p.name_fa AS province_name, c.name_fa, c.slug, c.lat, c.lng
         FROM cities c
         JOIN provinces p ON p.id = c.province_id
         LIMIT 1`,
      )
      .get() as unknown as CityRow);

  return {
    ip,
    source: 'ip',
    confidence,
    isVpnSuspected,
    isLocalhost: local,
    city: {
      id: fallback.id,
      provinceId: fallback.province_id,
      provinceName: fallback.province_name,
      nameFa: fallback.name_fa,
      slug: fallback.slug,
      lat: fallback.lat,
      lng: fallback.lng,
    },
  };
}
