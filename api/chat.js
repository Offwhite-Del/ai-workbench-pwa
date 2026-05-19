// Vercel Serverless Function — DeepSeek API 代理
// API Key 存储在服务端环境变量，用户无需配置

export default async function handler(req, res) {
  // CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const { systemPrompt, userMessage } = req.body;
    if (!userMessage) return res.status(400).json({ error: '请输入内容' });

    const apiKey = process.env.DEEPSEEK_API_KEY;
    const endpoint = process.env.API_ENDPOINT || 'https://api.deepseek.com/v1/chat/completions';
    const model = process.env.MODEL_NAME || 'deepseek-chat';

    // 简单速率限制（内存级，Vercel 冷启动会重置）
    const ip = req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || 'unknown';
    const now = Date.now();
    if (!global.rateLimit) global.rateLimit = {};
    if (!global.rateLimit[ip]) global.rateLimit[ip] = { count: 0, reset: now + 60000 };
    if (now > global.rateLimit[ip].reset) global.rateLimit[ip] = { count: 0, reset: now + 60000 };
    global.rateLimit[ip].count++;
    if (global.rateLimit[ip].count > 10) {
      return res.status(429).json({ error: '请求过于频繁，请1分钟后再试' });
    }

    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: systemPrompt || '你是一个专业的文案写作助手。' },
          { role: 'user', content: userMessage },
        ],
        temperature: 0.8,
        max_tokens: 1024,
      }),
    });

    if (!resp.ok) {
      const err = await resp.text();
      return res.status(resp.status).json({ error: 'AI 服务繁忙，请稍后重试' });
    }

    const data = await resp.json();
    const content = data.choices?.[0]?.message?.content || '';
    return res.status(200).json({ content });
  } catch (e) {
    return res.status(500).json({ error: '服务器错误，请稍后重试' });
  }
}
