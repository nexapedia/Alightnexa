import { banCheck } from './_middleware.js';

export default async function handler(req, res) {
  const b = await banCheck(req);
  if (b) return res.json(b);
  res.json({ banned: false });
}