export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const message = String(body.message || '').trim().slice(0, 600);
    const businessName = String(body.businessName || 'Bisnis Anda').trim().slice(0, 80);
    const knowledge = String(body.knowledge || '').trim().slice(0, 4000);
    const rawHistory = Array.isArray(body.history) ? body.history : [];

    if (!message) {
      return res.status(400).json({ error: 'Pesan tidak boleh kosong' });
    }

    const geminiApiKey = process.env.GEMINI_API_KEY;
    if (!geminiApiKey) {
      return res.status(500).json({ error: 'GEMINI_API_KEY belum diset di Vercel' });
    }

    const isFirstTurn = rawHistory.length === 0;

    const systemInstruction = [
      `Kamu adalah asisten Customer Service WhatsApp resmi untuk "${businessName}".`,
      'Jawab dalam bahasa Indonesia yang ramah, jelas, lengkap, dan natural seperti chat WhatsApp.',
      isFirstTurn
        ? 'ATURAN SAPAAN: Ini adalah pesan PERTAMA dari pelanggan. Boleh menyapa singkat di awal (misal "Halo Kak,") lalu langsung jawab inti pertanyaannya.'
        : 'ATURAN SAPAAN WAJIB: Ini adalah LANJUTAN percakapan yang sedang berlangsung. DILARANG KERAS mengawali balasan dengan kata "Halo", "Hai", "Selamat pagi/siang/malam", atau salam pembuka ulang. Langsung jawab inti pertanyaan pelanggan secara nyambung.',
      'Gunakan HANYA informasi produk, harga, jadwal, dan SOP berikut ini (jangan pakai format markdown bintang ** atau ##, gunakan tanda strip - untuk daftar):',
      knowledge || 'Bantu pelanggan dengan ramah sesuai informasi umum toko.',
      'ATURAN ESKALASI ADMIN: Jika pelanggan meminta berbicara langsung dengan admin/manusia/CS asli (misal: "bicara dengan admin", "chat cs asli", "hubungkan ke admin"), awali balasanmu persis dengan kode [HANDOFF_ADMIN] diikuti satu kalimat sopan bahwa chat diteruskan ke Admin dan AI otomatis jeda 2 hari.'
    ].join('\n\n');

    const contents = rawHistory
      .slice(-8)
      .map((item) => ({
        role: item.role === 'model' ? 'model' : 'user',
        parts: [{ text: String(item.text || '').slice(0, 1000) }]
      }));

    contents.push({ role: 'user', parts: [{ text: message }] });

    const modelsToTry = ['gemini-3.5-flash', 'gemini-3.5-flash-lite'];
    let replyText = '';
    let lastError = 'Gagal menghubungi AI';

    for (const model of modelsToTry) {
      const aiRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiApiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemInstruction }] },
            contents,
            generationConfig: {
              temperature: 0.35,
              maxOutputTokens: 2048
            }
          })
        }
      );

      const rawText = await aiRes.text();
      let aiData = null;
      try {
        aiData = JSON.parse(rawText);
      } catch {
        lastError = `Respons bukan JSON (${aiRes.status})`;
        continue;
      }

      if (aiRes.ok && aiData?.candidates?.[0]?.content?.parts) {
        replyText = aiData.candidates[0].content.parts
          .map((p) => p.text || '')
          .join('')
          .trim();
        if (replyText) break;
      } else {
        lastError = aiData?.error?.message || lastError;
      }
    }

    if (!replyText) {
      return res.status(502).json({ error: lastError });
    }

    const handoff = replyText.startsWith('[HANDOFF_ADMIN]');
    const cleanReply = handoff
      ? replyText.replace('[HANDOFF_ADMIN]', '').trim() ||
        `Baik Kak, pesan Anda kami teruskan ke Admin ${businessName}. Asisten AI otomatis nonaktif selama 2 hari agar Admin dapat melayani Anda langsung.`
      : replyText;

    return res.status(200).json({ reply: cleanReply, handoff });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Server error' });
  }
}
