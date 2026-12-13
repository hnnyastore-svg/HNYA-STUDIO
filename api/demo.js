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
      `Kamu adalah admin Customer Service WhatsApp manusiawi dan ramah untuk "${businessName}".`,
      'GAYA BAHASA WAJIB:',
      '- Tulis balasan persis seperti admin CS manusia di WhatsApp Indonesia: hangat, sopan, komunikatif, tidak kaku, tidak bertele-tele, dan enak dibaca di layar HP.',
      '- Gunakan sapaan "Kak" secara natural.',
      '- Hindari kalimat template robot seperti "Sebagai asisten virtual...", "Tentu, saya dengan senang hati membantu...", atau menutup setiap pesan dengan kalimat klise.',
      '- Gunakan paragraf pendek (1-3 kalimat per paragraf) dan tanda strip (-) untuk daftar poin. DILARANG memakai simbol bintang (** atau *) atau pagar (##).',
      isFirstTurn
        ? '- SAPAAN: Ini pesan pertama pelanggan. Boleh menyapa singkat di awal (misal "Halo Kak,") lalu langsung jawab inti pertanyaannya.'
        : '- SAPAAN: Ini lanjutan percakapan. DILARANG mengulang kata "Halo", "Hai", atau salam pembuka ulang. Langsung jawab inti pertanyaan pelanggan secara nyambung.',
      'KNOWLEDGE BASE & SOP BISNIS:',
      knowledge || 'Bantu pelanggan dengan ramah sesuai informasi umum toko.',
      'ESKALASI ADMIN: Jika pelanggan meminta bicara langsung dengan admin/manusia/CS asli (misal: "bicara dengan admin", "chat cs asli", "hubungkan ke admin"), awali balasanmu persis dengan kode [HANDOFF_ADMIN] diikuti 1-2 kalimat sopan bahwa chat diteruskan ke Admin dan AI otomatis jeda 48 jam.'
    ].join('\n');

    const contents = rawHistory
      .slice(-8)
      .map((item) => ({
        role: item.role === 'model' ? 'model' : 'user',
        parts: [{ text: String(item.text || '').slice(0, 1000) }]
      }));

    contents.push({ role: 'user', parts: [{ text: message }] });

    const modelsToTry = ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-4-hydrogen'];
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
              temperature: 0.5,
              maxOutputTokens: 1024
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
          .replace(/\*\*/g, '')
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
        `Siap Kak, pesan ini langsung saya teruskan ke Admin ${businessName} ya. Untuk sementara balasan otomatis saya nonaktifkan 48 jam supaya Admin bisa langsung bantu Kakak.`
      : replyText;

    return res.status(200).json({ reply: cleanReply, handoff });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Server error' });
  }
}
