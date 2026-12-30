import { requireAdmin } from './_middleware.js';
import { getBanned, banIp, unbanIp, getNotices, saveNotices } from './_store.js';
import crypto from 'crypto';

export default async function handler(req, res) {
  const { action } = req.query;

  if (action === 'login' && req.method === 'POST') {
    if (req.body.password !== (process.env.ADMIN_PASSWORD || 'NexaPediaSync')) {
      return res.json({ success: false, error: 'Password salah' });
    }
    const secret = process.env.ADMIN_TOKEN_SECRET || 'NexaPediaSync';
    const token = crypto.createHmac('sha256', secret).update((process.env.ADMIN_PASSWORD || 'NexaPediaSync') + '|NexaPedia').digest('hex');
    return res.json({ success: true, token });
  }

  try {
    requireAdmin(req);
    
    if (action === 'banned') {
      const banned = await getBanned();
      return res.json({ success: true, banned: Object.entries(banned).map(([ip, v]) => ({ ip, ...JSON.parse(v) })) });
    }
    
    if (action === 'ban' && req.method === 'POST') { 
      await banIp(req.body.ip, req.body.reason);
      return res.json({ success: true, message: 'IP Diblokir' }); 
    }
    
    if (action === 'ban' && req.method === 'DELETE') { 
      await unbanIp(req.query.ip);
      return res.json({ success: true, message: 'Unban berhasil' }); 
    }
    
    if (action === 'notice' && req.method === 'POST') { 
      const notices = await getNotices();
      notices[req.body.type] = { active: req.body.active, message: req.body.message, updatedAt: new Date().toISOString() };
      await saveNotices(notices);
      return res.json({ success: true, message: 'Notice disimpan' }); 
    }
    
    if (action === 'notice' && req.method === 'GET') {
      const notices = await getNotices();
      return res.json({ success: true, notices });
    }
    
    if (action === 'notice' && req.method === 'DELETE') { 
      const notices = await getNotices();
      notices[req.query.type] = { active: false, message: '', updatedAt: null };
      await saveNotices(notices);
      return res.json({ success: true, message: 'Notice dihapus' }); 
    }
    
    res.json({ success: false, error: 'Action tidak dikenal' });
  } catch (e) {
    res.status(401).json({ success: false, error: e.message });
  }
}