import { getStats, getNotices } from './_store.js';

export default async function handler(req, res) {
  try {
    const stats = await getStats();
    const notices = await getNotices();
    res.json({ total: stats.total, today: stats.today, notices: notices });
  } catch (e) {
    res.json({ total: 0, today: 0, notices: {} });
  }
}