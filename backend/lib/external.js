const crypto = require('crypto');

function normalizePhone(phone, defaultCountry = '250') {
  const raw = String(phone || '').replace(/[^\d+]/g, '');
  if (!raw) return '';
  if (raw.startsWith('+')) return raw;
  if (raw.startsWith('00')) return '+' + raw.slice(2);
  if (raw.startsWith('0')) return '+' + defaultCountry + raw.slice(1);
  if (raw.length <= 9) return '+' + defaultCountry + raw;
  return '+' + raw;
}

async function httpJson(url, options = {}) {
  const res = await fetch(url, options);
  const text = await res.text();
  let data;
  try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }
  if (!res.ok) {
    const message = data?.message || data?.error || `HTTP ${res.status}`;
    throw new Error(typeof message === 'string' ? message : JSON.stringify(message));
  }
  return data;
}

function paymentMode() {
  if (process.env.PAYMENT_MODE) return process.env.PAYMENT_MODE;
  if (process.env.FLUTTERWAVE_SECRET_KEY) return 'flutterwave';
  if (process.env.PAYSTACK_SECRET_KEY) return 'paystack';
  return 'dev';
}

function selectProvider(requested) {
  const mode = paymentMode();
  if (mode === 'dev') return 'dev';
  if (requested === 'momo' || requested === 'airtel') return mode === 'flutterwave' ? 'flutterwave' : mode;
  if (requested === 'flutterwave' || requested === 'paystack') return requested;
  return mode;
}

async function createPaymentIntent({ reference, amount, currency = 'RWF', email, phone, provider, description, redirectUrl }) {
  const chosen = selectProvider(provider);
  if (chosen === 'dev') {
    return { provider: 'dev', dev: true, reference, authorizeUrl: null, message: 'Payment provider not configured; use dev confirmation.' };
  }
  if (chosen === 'flutterwave') {
    const secret = process.env.FLUTTERWAVE_SECRET_KEY;
    if (!secret) throw new Error('FLUTTERWAVE_SECRET_KEY is not set');
    const data = await httpJson('https://api.flutterwave.com/v3/payments', {
      method: 'POST',
      headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tx_ref: reference,
        amount: Number(amount),
        currency,
        redirect_url: redirectUrl || `${process.env.APP_URL || 'http://127.0.0.1:5173'}/dashboard?payment=success`,
        customer: { email: email || 'customer@menya.local', phonenumber: phone ? normalizePhone(phone) : undefined, name: email || 'MENYA customer' },
        customizations: { title: 'MENYA', description: description || 'Tutoring payment' },
        payment_options: 'mobilemoneyrwanda,card',
      }),
    });
    return { provider: 'flutterwave', reference, authorizeUrl: data?.data?.link || null, raw: data };
  }
  if (chosen === 'paystack') {
    const secret = process.env.PAYSTACK_SECRET_KEY;
    if (!secret) throw new Error('PAYSTACK_SECRET_KEY is not set');
    const data = await httpJson('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: email || 'customer@menya.local',
        amount: Math.round(Number(amount) * 100),
        currency,
        reference,
        callback_url: redirectUrl || `${process.env.APP_URL || 'http://127.0.0.1:5173'}/dashboard?payment=success`,
      }),
    });
    return { provider: 'paystack', reference, authorizeUrl: data?.data?.authorization_url || null, raw: data };
  }
  throw new Error(`Unsupported payment provider: ${chosen}`);
}

function safeEqual(a, b) {
  const left = Buffer.from(String(a || ''));
  const right = Buffer.from(String(b || ''));
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

function verifyWebhook(provider, rawBody, headers = {}) {
  const selected = String(provider || '').toLowerCase();
  if (selected === 'dev') return process.env.NODE_ENV !== 'production' || process.env.ALLOW_DEV_PAYMENTS === '1';
  if (selected === 'flutterwave') {
    const expected = process.env.FLUTTERWAVE_WEBHOOK_HASH;
    if (!expected) return false;
    return safeEqual(expected, headers['verif-hash'] || headers['verif_hash']);
  }
  if (selected === 'paystack') {
    const secret = process.env.PAYSTACK_SECRET_KEY;
    if (!secret) return false;
    const hash = crypto.createHmac('sha512', secret).update(rawBody || '').digest('hex');
    return safeEqual(hash, headers['x-paystack-signature']);
  }
  if (selected === 'momo' || selected === 'airtel') {
    const secret = process.env.MOMO_WEBHOOK_SECRET || process.env.AIRTEL_WEBHOOK_SECRET;
    if (!secret) return false;
    const hash = crypto.createHmac('sha256', secret).update(rawBody || '').digest('hex');
    return safeEqual(hash, headers['x-momo-signature'] || headers['x-airtel-signature']);
  }
  return false;
}

async function sendSms({ to, body }) {
  const phone = normalizePhone(to);
  if (!phone) return { sent: false, dev: true, error: 'missing phone' };
  if (process.env.AFRICASTALKING_API_KEY && process.env.AFRICASTALKING_USERNAME) {
    const params = new URLSearchParams({
      username: process.env.AFRICASTALKING_USERNAME,
      to: phone,
      message: body,
    });
    if (process.env.AFRICASTALKING_SENDER) params.set('from', process.env.AFRICASTALKING_SENDER);
    await httpJson('https://api.africastalking.com/version1/messaging', {
      method: 'POST',
      headers: {
        apiKey: process.env.AFRICASTALKING_API_KEY,
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: params.toString(),
    });
    return { sent: true, dev: false };
  }
  if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM) {
    const auth = Buffer.from(`${process.env.TWILIO_ACCOUNT_SID}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64');
    await httpJson(`https://api.twilio.com/2010-04-01/Accounts/${process.env.TWILIO_ACCOUNT_SID}/Messages.json`, {
      method: 'POST',
      headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ To: phone, From: process.env.TWILIO_FROM, Body: body }).toString(),
    });
    return { sent: true, dev: false };
  }
  console.log(`[sms:dev] to=${phone} | ${body}`);
  return { sent: false, dev: true };
}

async function sendWhatsApp({ to, body }) {
  const phone = normalizePhone(to);
  if (!phone) return { sent: false, dev: true, error: 'missing phone' };
  if (process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID) {
    await httpJson(`https://graph.facebook.com/v20.0/${process.env.WHATSAPP_PHONE_ID}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: phone.replace(/^\+/, ''),
        type: 'text',
        text: { body },
      }),
    });
    return { sent: true, dev: false };
  }
  console.log(`[whatsapp:dev] to=${phone} | ${body}`);
  return { sent: false, dev: true };
}

function aiEnabled() { return Boolean(process.env.AI_API_KEY); }

async function aiGenerate({ system, prompt, maxTokens = 700 }) {
  if (!aiEnabled()) return null;
  const base = (process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  const data = await httpJson(`${base}/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.AI_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: process.env.AI_MODEL || 'gpt-4o-mini',
      messages: [
        { role: 'system', content: system || 'You are a helpful tutoring assistant for MENYA. Be concise and pedagogical.' },
        { role: 'user', content: prompt },
      ],
      temperature: 0.4,
      max_tokens: maxTokens,
    }),
  });
  return data?.choices?.[0]?.message?.content?.trim() || null;
}

async function aiChat({ messages, tools, toolChoice, maxTokens = 900, temperature = 0.3 }) {
  if (!aiEnabled()) return null;
  const base = (process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  const body = {
    model: process.env.AI_MODEL || 'gpt-4o-mini',
    messages: Array.isArray(messages) ? messages : [],
    temperature,
    max_tokens: maxTokens,
  };
  if (Array.isArray(tools) && tools.length) {
    body.tools = tools;
    body.tool_choice = toolChoice || 'auto';
  }
  const data = await httpJson(`${base}/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.AI_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const message = data?.choices?.[0]?.message;
  if (!message) return null;
  return {
    content: (message.content || '').trim(),
    toolCalls: Array.isArray(message.tool_calls) ? message.tool_calls : [],
  };
}

async function createClassroomRoom(sessionId) {
  const name = `menya-${sessionId}-${crypto.randomBytes(3).toString('hex')}`;
  if (process.env.DAILY_API_KEY) {
    const data = await httpJson('https://api.daily.co/v1/rooms', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.DAILY_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        properties: { exp: Math.floor(Date.now() / 1000) + 60 * 60 * 6, enable_chat: true, enable_screenshare: true },
      }),
    });
    return { provider: 'daily', room_url: data.url || `https://menya.daily.co/${name}`, room_name: name };
  }
  return { provider: 'jitsi', room_url: `https://meet.jit.si/${name}`, room_name: name };
}

module.exports = {
  normalizePhone,
  paymentMode,
  createPaymentIntent,
  verifyWebhook,
  sendSms,
  sendWhatsApp,
  aiEnabled,
  aiGenerate,
  aiChat,
  createClassroomRoom,
  httpJson,
};
