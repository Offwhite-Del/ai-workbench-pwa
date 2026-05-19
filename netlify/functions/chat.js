// Netlify Serverless Function — DeepSeek API 代理
// API Key 存储在服务端环境变量，用户无需配置

exports.handler = async function (event) {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Content-Type': 'application/json',
  };

  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers, body: '' };
  if (event.httpMethod !== 'POST') return { statusCode: 405, headers, body: JSON.stringify({ error: 'Method not allowed' }) };

  try {
    const { systemPrompt, userMessage } = JSON.parse(event.body);
    if (!userMessage) return { statusCode: 400, headers, body: JSON.stringify({ error: '请输入内容' }) };

    const apiKey = process.env.DEEPSEEK_API_KEY;
    const endpoint = process.env.API_ENDPOINT || 'https://api.deepseek.com/v1/chat/completions';
    const model = process.env.MODEL_NAME || 'deepseek-chat';

    // 简单速率限制
    const ip = event.headers['x-forwarded-for'] || event.headers['client-ip'] || 'unknown';
    const now = Date.now();
    if (!global.rateLimit) global.rateLimit = {};
    if (!global.rateLimit[ip]) global.rateLimit[ip] = { count: 0, reset: now + 60000 };
    if (now > global.rateLimit[ip].reset) global.rateLimit[ip] = { count: 0, reset: now + 60000 };
    global.rateLimit[ip].count++;
    if (global.rateLimit[ip].count > 10) {
      return { statusCode: 429, headers, body: JSON.stringify({ error: '请求过于频繁，请1分钟后再试' }) };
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
      return { statusCode: resp.status, headers, body: JSON.stringify({ error: 'AI 服务繁忙，请稍后重试' }) };
    }

    const data = await resp.json();
    const content = data.choices?.[0]?.message?.content || '';
    return { statusCode: 200, headers, body: JSON.stringify({ content }) };
  } catch (e) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: '服务器错误，请稍后重试' }) };
  }
};
