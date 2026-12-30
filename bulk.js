import AmPremScraper from './_scraper.js';
import { banCheck } from './_middleware.js';
import { incrementStats } from './_store.js';

async function fetchLink(email) {
  try {
    const listRes = await fetch(`https://akunlama.com/api/list?recipient=${encodeURIComponent(email)}`);
    const list = await listRes.json();
    if (!Array.isArray(list)) return null;
    for (const item of list) {
      if (item.message?.headers?.from?.includes('alight-creative')) {
        const html = await (await fetch(`https://akunlama.com/api/getHtml?region=${item.storage?.region}&key=${item.storage?.key}`)).text();
        const match = html.match(/https:\/\/alight-creative\.firebaseapp\.com[^\s"'<>\\]+/i);
        if (match) return match[0].replace(/\\/g, '').replace(/&amp;/g, '&');
      }
    }
    return null;
  } catch { return null; }
}

async function processOne() {
  const rand = Math.random().toString(36).slice(2, 10);
  const email = `user${rand}@akunlama.com`;
  const scraper = new AmPremScraper(email);
  await scraper.sendMagicLink();

  let link = '';
  for (let i = 0; i < 8; i++) {
    await new Promise(r => setTimeout(r, 1000));
    link = await fetchLink(email);
    if (link) break;
  }
  if (!link) throw new Error('Timeout email');
  
  const v = await scraper.verifyMagicLink(link);
  const exp = v.data?.premium?.data?.result?.expiryTimeMillis;
  return { email, expiry: exp ? new Date(Number(exp)).toLocaleDateString('id-ID') : '1 Tahun', inbox: `https://akunlama.com/${email}`, premium: true };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (await banCheck(req)) return res.status(403).json({ banned: true });

  const total = parseInt(req.body?.total, 10);
  if (!total || total < 1 || total > 5) return res.json({ success: false, error: '1-5' });

  try {
    const results = await Promise.allSettled(Array.from({ length: total }).map(processOne));
    const accounts = results.filter(r => r.status === 'fulfilled').map(r => r.value);
    
    if (accounts.length > 0) await incrementStats(accounts.length);

    res.json({ success: true, total, accounts });
  } catch (e) {
    res.json({ success: false, error: e.message });
  }
}