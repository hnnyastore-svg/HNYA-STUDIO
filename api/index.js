import crypto from 'node:crypto';

const HANDOFF_DURATION_MS = 48 * 60 * 60 * 1000; // 2 hari (48 jam)

function hashSenderPhone(phone) {
  return crypto.createHash('sha256').update(String(phone)).digest('hex').slice(0, 32);
}

function isExplicitAdminRequest(text) {
  const lower = String(text || '').toLowerCase();
  const patterns = [
    /\b(bicara|ngobrol|chat|hubung\w*|sambung\w*|terusk\w*|oper|alihkan)\s+(dengan|sama|ke|dg)\s+(admin|cs|manusia|orang|staff|pemilik|owner)\b/i,
    /\b(minta|mau|ingin|perlu|butuh)\s+(admin|cs asli|manusia|orang asli)\b/i,
    /\b(admin\s+asli|cs\s+asli|human\s+agent|bukan\s+bot)\b/i
  ];
  return patterns.some((re) => re.test(lower));
}

async function sendGatewayMessage(botConfig, targetPhone, text) {
  if (botConfig.provider === 'wablas') {
    const wablasDomain = (process.env.WABLAS_DOMAIN || 'https://smg.wablas.com').replace(/\/$/, '');
    await fetch(`${wablasDomain}/api/send-message`, {
      method: 'POST',
      headers: {
        Authorization: botConfig.token,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        phone: targetPhone,
        message: text
      })
    });
    return;
  }

  await fetch('https://api.fonnte.com/send', {
    method: 'POST',
    headers: {
      Authorization: botConfig.token,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      target: targetPhone,
      message: text
    })
  });
}

export default async function handler(req, res) {
  if (req.method === 'GET') {
    return res.status(200).json({ status: 'Hnyya Studio Privacy-First AI WA Webhook Active' });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});

    const receiverNum = String(body.receiver || body.device || '').replace(/[^0-9]/g, '');
    const deviceCode = String(body.device || body.instance || '').trim();
    const senderRaw = body.sender || body.phone || body.from || '';
    const messageText = (body.message || body.text || '').trim();
    const isFromMe = Boolean(body.fromMe || body.isFromMe);
    const isGroup = Boolean(body.isGroup) || String(senderRaw).endsWith('@g.us');

    const sender = String(senderRaw).replace(/[^0-9]/g, '');

    if (!sender || !messageText || isFromMe || isGroup) {
      return res.status(200).json({ ignored: true });
    }

    const firebaseUrl = (
      process.env.FIREBASE_DB_URL ||
      'https://hnyastudio-default-rtdb.asia-southeast1.firebasedatabase.app'
    ).replace(/\/$/, '');

    // Ambil semua bot terdaftar dan cocokkan berdasarkan No. WA Bot maupun Device ID Wablas
    const allBotsRes = await fetch(`${firebaseUrl}/hnyya_studio/bots.json`);
    const allBots = (await allBotsRes.json()) || {};

    let botConfig = null;
    let botKey = receiverNum;

    if (receiverNum && allBots[receiverNum]) {
      botConfig = allBots[receiverNum];
      botKey = receiverNum;
    } else if (deviceCode && allBots[deviceCode]) {
      botConfig = allBots[deviceCode];
      botKey = deviceCode;
    } else {
      const foundEntry = Object.entries(allBots).find(([key, val]) => {
        if (!val || typeof val !== 'object') return false;
        const cleanSaved = String(val.device || key).replace(/[^0-9]/g, '');
        return (receiverNum && cleanSaved === receiverNum) || (deviceCode && String(val.device) === deviceCode);
      });
      if (foundEntry) {
        botKey = foundEntry[0];
        botConfig = foundEntry[1];
      }
    }

    if (!botConfig || !botConfig.active) {
      return res.status(200).json({ status: 'Bot inactive or not registered', receiverNum, deviceCode });
    }

    // Hash satu arah nomor pelanggan agar nomor asli tidak tersimpan di database
    const senderHash = hashSenderPhone(sender);
    const pauseUrl = `${firebaseUrl}/hnyya_studio/paused/${botKey}/${senderHash}.json`;

    const pauseRes = await fetch(pauseUrl);
    const pauseState = await pauseRes.json();

    if (pauseState && Number(pauseState.pausedUntil) > Date.now()) {
      return res.status(200).json({ status: 'Paused for human admin (48h window)' });
    } else if (pauseState && Number(pauseState.pausedUntil) <= Date.now()) {
      await fetch(pauseUrl, { method: 'DELETE' });
    }

    const geminiApiKey = process.env.GEMINI_API_KEY;
    if (!geminiApiKey) {
      return res.status(500).json({ error: 'GEMINI_API_KEY belum diset di Vercel' });
    }

    let shouldHandoff = isExplicitAdminRequest(messageText);
    let replyText = '';

    if (!shouldHandoff) {
      const systemInstruction = [
        `Anda adalah asisten customer service WhatsApp resmi untuk bisnis "${botConfig.clientName}".`,
        'Jawab dalam bahasa Indonesia yang ramah, ringkas, jelas, dan profesional seperti chat WhatsApp.',
        'Gunakan informasi berikut sebagai acuan produk, harga, jam operasional, dan SOP:',
        botConfig.knowledge || 'Bantu pelanggan dengan ramah.',
        'ATURAN ESKALASI ADMIN: Jika pelanggan meminta berbicara langsung dengan admin/manusia/CS asli, atau menanyakan keluhan mendesak yang wajib ditangani manusia, awali jawaban Anda persis dengan kode [HANDOFF_ADMIN] diikuti satu kalimat sopan bahwa pesan diteruskan ke Admin.'
      ].join('\n\n');

      const aiRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiApiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemInstruction }] },
            contents: [{ role: 'user', parts: [{ text: messageText }] }],
            generationConfig: {
              temperature: 0.35,
              maxOutputTokens: 450
            }
          })
        }
      );

      const aiData = await aiRes.json();
      const rawReply = aiData?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';

      if (rawReply.startsWith('[HANDOFF_ADMIN]')) {
        shouldHandoff = true;
        replyText = rawReply.replace('[HANDOFF_ADMIN]', '').trim();
      } else {
        replyText =
          rawReply ||
          'Mohon maaf, silakan ulangi pertanyaan Anda atau ketik "bicara dengan admin" untuk terhubung langsung dengan tim kami.';
      }
    }

    if (shouldHandoff) {
      const pausedUntil = Date.now() + HANDOFF_DURATION_MS;
      await fetch(pauseUrl, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pausedUntil })
      });

      if (!replyText) {
        replyText = `Baik, pesan Anda kami teruskan ke Admin ${botConfig.clientName}. Asisten otomatis dinonaktifkan sementara selama 2 hari agar Admin dapat melayani Anda secara langsung.`;
      }

      const adminNotify = String(botConfig.adminNotifyNumber || '').replace(/[^0-9]/g, '');
      if (adminNotify && adminNotify !== sender) {
        const alertText = `[Notifikasi ${botConfig.clientName}]\nPelanggan (${sender}) meminta berbicara langsung dengan Admin. AI Bot otomatis dijeda selama 2 hari untuk nomor tersebut.`;
        await sendGatewayMessage(botConfig, adminNotify, alertText);
      }
    }

    await sendGatewayMessage(botConfig, sender, replyText);

    return res.status(200).json({ success: true, handoff: shouldHandoff });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Internal Server Error' });
  }
}
