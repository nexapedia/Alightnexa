import { getBanned } from './_store.js';
import crypto from 'crypto';

export function getClientIp(req) {
  const cf = req.headers['cf-connecting-ip'];
  if (cf) return cf.trim();
  const xff = req.headers['x-forwarded-for'];
  if (xff) return xff.split(',')[0].trim();
  return req.socket?.remoteAddress || 'unknown';
}

export async function banCheck(req) {
  const ip = getClientIp(req);
  try {
    const bannedList = await getBanned();
    if (bannedList[ip]) {
      const data = JSON.parse(bannedList[ip]);
      return { banned: true, ip, reason: data.reason };
    }
  } catch (e) {}
  return null;
}

export function requireAdmin(req) {
  const tok = req.headers['x-admin-token'];
  const secret = process.env.ADMIN_TOKEN_SECRET || 'NexaPediaSync';
  const expected = crypto.createHmac('sha256', secret).update((process.env.ADMIN_PASSWORD || 'NexaPediaSync') + '|NexaPedia').digest('hex');
  if (tok !== expected) throw new Error('Tidak terautentikasi');
}