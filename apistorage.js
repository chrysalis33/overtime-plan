// Upstash Redis REST API 封装
// 需要在 Vercel 环境变量中配置：
//   UPSTASH_REDIS_URL  (如: https://xxx-xxx.upstash.io)
//   UPSTASH_REDIS_TOKEN

const UPSTASH_URL = process.env.UPSTASH_REDIS_URL;
const UPSTASH_TOKEN = process.env.UPSTASH_REDIS_TOKEN;
const TTL_SECONDS = 60 * 60 * 24 * 60; // 60天过期

async function redisCmd(...args) {
  const res = await fetch(`${UPSTASH_URL}`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${UPSTASH_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  return data.result;
}

function getKey(room, month) {
  return `overtime:room:${room}:month:${month}`;
}

export default async function handler(req, res) {
  // CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const { room, month } = req.query;
  if (!room || !month) {
    return res.status(400).json({ error: 'room and month required' });
  }

  // 简单校验
  if (!/^[A-Za-z0-9]{3,16}$/.test(room)) {
    return res.status(400).json({ error: 'invalid room id' });
  }
  if (!/^\d{4}-\d{2}$/.test(month)) {
    return res.status(400).json({ error: 'invalid month format' });
  }

  const key = getKey(room, month);

  try {
    if (req.method === 'GET') {
      const raw = await redisCmd('GET', key);
      if (!raw) {
        return res.json({ actual: {}, plan: {} });
      }
      const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
      return res.json(data);
    }

    if (req.method === 'POST') {
      const body = req.body;
      const payload = {
        actual: body.actual || {},
        plan: body.plan || {},
      };
      await redisCmd('SETEX', key, TTL_SECONDS, JSON.stringify(payload));
      return res.json({ ok: true });
    }

    return res.status(405).json({ error: 'method not allowed' });
  } catch (err) {
    console.error('Redis error:', err);
    return res.status(500).json({ error: 'internal error' });
  }
}
