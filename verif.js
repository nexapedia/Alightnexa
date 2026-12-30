import AmPremScraper from './_scraper.js';
import { banCheck } from './_middleware.js';
import { incrementStats } from './_store.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (await banCheck(req)) return res.status(403).json({ banned: true });

  const { gmail, link } = req.body || {};
  if (!gmail || !link) return res.json({ success: false, error: 'gmail & link wajib' });

  try {
    const scraper = new AmPremScraper(gmail);
    const r = await scraper.verifyMagicLink(link);
    if (!r.success) throw new Error(r.message);

    await incrementStats();

    const expiryMs = r.data?.premium?.data?.result?.expiryTimeMillis;
    const expiryDate = expiryMs ? new Date(Number(expiryMs)).toLocaleDateString('id-ID') : '1 Tahun';

    res.json({ success: true, message: 'Premium aktif', email: gmail, expiry: expiryDate, orderId: r.orderId || '-' });
  } catch (e) {
    res.json({ success: false, error: e.message });
  }
}