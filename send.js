import AmPremScraper from './_scraper.js';
import { banCheck } from './_middleware.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (await banCheck(req)) return res.status(403).json({ banned: true });

  const { gmail } = req.body || {};
  if (!gmail || !gmail.includes('@')) return res.json({ success: false, error: 'Email tidak valid' });

  try {
    const scraper = new AmPremScraper(gmail);
    await scraper.sendMagicLink();
    res.json({ success: true, message: 'Magic link terkirim ke ' + gmail });
  } catch (e) {
    res.json({ success: false, error: e.message });
  }
}