import { Redis } from '@upstash/redis';

const redis = new Redis({
  url: 'https://usable-eft-203009.upstash.io',
  token: 'gQAAAAAAAxkBAAIgcDI0ZDM5ODEzMTQ5MjU0NTFmODQ4ZWUwMTA3MDA2MTM3OA',
});

// Tanggal hari ini dalam zona WIB (UTC+7), format YYYY-MM-DD
function todayKeyWIB() {
  return new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export async function getStats() {
  const total = await redis.get('NexaPedia:stats:total') || 0;
  const today = await redis.get('NexaPedia:stats:day:' + todayKeyWIB()) || 0;
  return { total: Number(total), today: Number(today) };
}

export async function incrementStats(count = 1) {
  const n = Math.max(1, Number(count) || 1);
  const dayKey = 'NexaPedia:stats:day:' + todayKeyWIB();
  await redis.incrby('NexaPedia:stats:total', n);
  await redis.incrby(dayKey, n);
  await redis.expire(dayKey, 60 * 60 * 24 * 3);
}

export async function getBanned() {
  return await redis.hgetall('NexaPedia:banned') || {};
}

export async function banIp(ip, reason) {
  await redis.hset('NexaPedia:banned', { [ip]: JSON.stringify({ reason, bannedAt: new Date().toISOString() }) });
}

export async function unbanIp(ip) {
  await redis.hdel('NexaPedia:banned', ip);
}

export async function getNotices() {
  const notices = await redis.get('NexaPedia:notices');
  return notices || {
    announcement: { active: false, message: '', updatedAt: null },
    maintenance: { active: false, message: '', updatedAt: null }
  };
}

export async function saveNotices(notices) {
  await redis.set('NexaPedia:notices', notices);
}