export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const message = String(body.message || '').trim().slice(0, 500);
    const businessName = String(body.businessName || 'Bisnis Anda').trim().slice(0, 80);
    const knowledge = String(body.knowledge || '').trim().slice(0, 3500);

    if (!message) {
      return res.status(400).json({ error: 'Pesan tidak boleh kosong' });
    }

    const geminiApiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!geminiApiKey) {
      return res.status(500).json({ error: 'GEMINI_API_KEY belum diset di Vercel' });
    }

    const systemInstruction = [
      `Kamu adalah asisten Customer Service WhatsApp AI demo untuk "${businessName}".`,
      'Jawab dalam bahasa Indonesia yang ramah, ringkas, jelas, dan natural seperti chat WhatsApp (sapa dengan "Kak").',
      'Gunakan HANYA informasi produk, harga, jadwal, dan SOP berikut ini:',
      knowledge || 'Bantu pelanggan dengan ramah sesuai informasi umum toko.',
      'ATURAN PENTING: Jika pelanggan meminta berbicara langsung dengan admin/manusia/CS asli (misal: "bicara dengan admin", "chat cs asli", "hubungkan ke admin"), awali balasanmu persis dengan kode [HANDOFF_ADMIN] diikuti satu kalimat sopan bahwa chat diteruskan ke Admin dan AI otomatis jeda 2 hari.'
    ].join('\n\n');

    const payload = {
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents: [{ role: 'user', parts: [{ text: message }] }],
      generationConfig: {
        temperature: 0.4,
        maxOutputTokens: 380
      }
    };

    const modelsToTry = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash'];
    let aiData = null;
    let lastError = 'Gagal menghubungi AI';

    for (const model of modelsToTry) {
      const aiRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiApiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        }
      );
      const parsed = await aiRes.json();
      if (aiRes.ok && parsed?.candidates?.[0]?.content?.parts?.[0]?.text) {
        aiData = parsed;
        break;
      }
      lastError = parsed?.error?.message || `HTTP ${aiRes.status} (${model})`;
    }

    if (!aiData) {
      return res.status(502).json({ error: lastError });
    }

    const rawReply = aiData.candidates[0].content.parts[0].text.trim();
    const handoff = rawReply.startsWith('[HANDOFF_ADMIN]');
    const reply = handoff
      ? rawReply.replace('[HANDOFF_ADMIN]', '').trim() ||
        `Baik Kak, pesan Anda kami teruskan ke Admin ${businessName}. Asisten AI otomatis nonaktif selama 2 hari agar Admin dapat melayani Anda langsung.`
      : rawReply;

    return res.status(200).json({ reply, handoff });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Server error' });
  }
}
