import express from 'express';

const app = express();
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));

const memoryDb = {
  chats: {}
};

async function fbGet(path) {
  const dbUrl = process.env.FIREBASE_DATABASE_URL;
  if (!dbUrl) {
    const [col, key] = path.split('/');
    if (!key) return memoryDb[col] || null;
    return memoryDb[col]?.[key] || null;
  }
  const clean = dbUrl.replace(/\/$/, '');
  const res = await fetch(`${clean}/hnya_studio/${path}.json`);
  return res.ok ? await res.json() : null;
}

async function fbPatch(path, data) {
  const dbUrl = process.env.FIREBASE_DATABASE_URL;
  if (!dbUrl) {
    const [col, key] = path.split('/');
    if (!key) {
      memoryDb[col] = { ...(memoryDb[col] || {}), ...data };
      return;
    }
    if (!memoryDb[col]) memoryDb[col] = {};
    memoryDb[col][key] = { ...(memoryDb[col][key] || {}), ...data };
    return;
  }
  const clean = dbUrl.replace(/\/$/, '');
  await fetch(`${clean}/hnya_studio/${path}.json`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
}

const PRESET_BUSINESSES = {
  kopi: {
    name: 'Kopi Senja Semarang',
    adminWa: '6285885051906',
    hours: 'Setiap hari pukul 09.00 – 23.00 WIB',
    location: 'Jl. Prof. Dr. Hamka, Ngaliyan, Semarang',
    promoActive: true,
    promoText: 'Beli 2 Es Kopi Susu Senja GRATIS 1 Croffle Original (berlaku pukul 14.00–17.00 WIB).',
    catalog: [
      { item: 'Es Kopi Susu Senja', price: 'Rp 18.000', note: 'Best seller, gula aren asli' },
      { item: 'Matcha Latte', price: 'Rp 22.000', note: 'Tersedia panas/dingin' },
      { item: 'Croffle Original (isi 2)', price: 'Rp 20.000', note: 'Fresh dipanggang saat dipesan' }
    ],
    rules: 'Pemesanan antar area Ngaliyan minimal Rp 30.000 (gratis ongkir radius 3 km). Pembayaran via QRIS atau tunai.'
  },
  thrift: {
    name: 'Nusa Thrift & Apparel',
    adminWa: '6285885051906',
    hours: 'Senin – Sabtu pukul 10.00 – 21.00 WIB',
    location: 'Tembalang & pengiriman seluruh Indonesia',
    promoActive: true,
    promoText: 'Diskon 15% untuk pembelian minimal 2 item jaket atau kemeja flanel hari ini.',
    catalog: [
      { item: 'Work Jacket Vintage', price: 'Rp 145.000', note: 'Size L-XL, kondisi 9/10' },
      { item: 'Kemeja Flanel Uniqlo', price: 'Rp 85.000', note: 'Size M-L, sudah laundry siap pakai' },
      { item: 'Celana Cargo Loose', price: 'Rp 110.000', note: 'Size 30-32, warna olive & hitam' }
    ],
    rules: 'Booking maksimal 1x12 jam. Tidak menerima retur kecuali cacat yang tidak tertulis di deskripsi.'
  },
  laundry: {
    name: 'Kilat Express Laundry',
    adminWa: '6285885051906',
    hours: 'Setiap hari pukul 07.00 – 21.00 WIB',
    location: 'Tambakaji, Ngaliyan, Semarang (Antar-jemput gratis)',
    promoActive: false,
    promoText: 'Gratis cuci 1 pasang sepatu setiap transaksi cuci komplit minimal 5 kg.',
    catalog: [
      { item: 'Cuci Komplit Reguler (2 Hari)', price: 'Rp 6.000/kg', note: 'Cuci, kering, setrika, parfum' },
      { item: 'Cuci Express (6 Jam Selesai)', price: 'Rp 12.000/kg', note: 'Minimal 3 kg' },
      { item: 'Cuci Sepatu Deep Clean', price: 'Rp 35.000/pasang', note: 'Estimasi 2-3 hari kerja' }
    ],
    rules: 'Gratis antar-jemput area Ngaliyan & Tambakaji minimal 3 kg.'
  }
};

function needsHumanHandoff(message) {
  const lower = message.toLowerCase();
  const triggers = [
    'admin', 'manusia', 'cs asli', 'orang', 'komplain',
    'rusak', 'salah kirim', 'refund', 'nego', 'bayar', 'transfer', 'bukti'
  ];
  return triggers.some(word => lower.includes(word));
}

async function generateBotReply(business, userMessage) {
  const catalogText = business.catalog
    .map(c => `- ${c.item}: ${c.price} (${c.note})`)
    .join('\n');

  const promoInfo = business.promoActive
    ? `PROMO AKTIF HARI INI: ${business.promoText}`
    : 'PROMO HARI INI: Saat ini belum ada promo khusus yang aktif.';

  const systemInstruction = `Kamu adalah asisten WhatsApp resmi untuk "${business.name}".
Jawablah pertanyaan pelanggan secara sopan, ringkas, hangat, dan langsung ke inti dalam Bahasa Indonesia.
ATURAN KETAT:
1. HANYA gunakan data di bawah ini. JANGAN mengarang harga, menu, diskon, atau kebijakan baru.
2. Jika pelanggan ingin memesan, bantu buatkan format pesanan singkat (Nama, Item & Jumlah, Alamat/Metode Ambil) lalu sarankan ketik "admin" untuk konfirmasi pembayaran.
3. Jika pertanyaan di luar data berikut, sampaikan dengan sopan bahwa kamu akan menyambungkan ke admin.

DATA RESMI USAHA:
- Jam Operasional: ${business.hours}
- Lokasi: ${business.location}
- ${promoInfo}
- Daftar Produk/Layanan:
${catalogText}
- Ketentuan: ${business.rules}`;

  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents: [{ role: 'user', parts: [{ text: userMessage }] }],
          generationConfig: { temperature: 0.3, maxOutputTokens: 350 }
        })
      });
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) return text.trim();
    } catch (e) {}
  }

  const q = userMessage.toLowerCase();
  if (q.includes('promo') || q.includes('diskon') || q.includes('gratis')) {
    return business.promoActive
      ? `Halo! Promo aktif di *${business.name}* hari ini:\n\n${business.promoText}\n\nMau sekalian dipesankan kak?`
      : `Halo kak! Untuk hari ini di *${business.name}* belum ada promo khusus, namun seluruh menu/layanan kami tetap tersedia normal.`;
  }
  if (q.includes('harga') || q.includes('menu') || q.includes('katalog') || q.includes('daftar') || q.includes('berapa')) {
    return `Halo! Berikut daftar layanan/produk di *${business.name}*:\n\n${catalogText}\n\n${business.rules}\n\nMau pesan yang mana kak?`;
  }
  if (q.includes('buka') || q.includes('jam') || q.includes('lokasi') || q.includes('alamat')) {
    return `*${business.name}* buka ${business.hours}.\nLokasi: ${business.location}.\n\nAda yang bisa dibantu untuk pemesanan kak?`;
  }
  if (q.includes('pesan') || q.includes('order') || q.includes('beli')) {
    return `Siap kak! Silakan isi format pesanan berikut ya:\n\n• Nama:\n• Pesanan & Jumlah:\n• Alamat / Ambil di tempat:\n\nSetelah diisi, ketik *admin* agar langsung diproses pembayarannya oleh tim kami.`;
  }
  return `Terima kasih sudah menghubungi *${business.name}*! Kami melayani info harga/katalog, promo aktif, jam operasional (${business.hours}), dan pemesanan. Jika butuh bantuan khusus dari admin kami, silakan ketik *admin* ya kak.`;
}

// Endpoint Admin Server-Side untuk Update Harga ke Firebase secara Aman (Terlindungi PIN Server)
app.post('/api/admin/update-pricing', async (req, res) => {
  const { pin, pricing } = req.body || {};
  const expectedPin = process.env.OWNER_PIN || '050808';
  if (String(pin) !== String(expectedPin)) {
    return res.status(401).json({ error: 'PIN Owner salah.' });
  }
  if (!pricing || !pricing.lite || !pricing.hemat || !pricing.laris || !pricing.tahunan) {
    return res.status(400).json({ error: 'Format data harga tidak valid.' });
  }
  const dbUrl = process.env.FIREBASE_DATABASE_URL;
  if (!dbUrl) {
    return res.status(400).json({ error: 'FIREBASE_DATABASE_URL belum diatur di Vercel.' });
  }
  try {
    const clean = dbUrl.replace(/\/$/, '');
    const fbRes = await fetch(`${clean}/hnya_studio/pricing.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(pricing)
    });
    if (!fbRes.ok) {
      return res.status(502).json({ error: 'Gagal menulis ke Firebase. Cek Rules Firebase Anda.' });
    }
    return res.json({ ok: true, message: 'Harga berhasil diperbarui secara global di Firebase.' });
  } catch (err) {
    return res.status(500).json({ error: 'Terjadi kesalahan server saat menghubungi Firebase.' });
  }
});

// Webhook Universal untuk WA Gateway (Fonnte / Wablas / Custom Bridge)
app.post('/api/webhook/wa-gateway', async (req, res) => {
  try {
    const sender = req.body.sender || req.body.from || req.body.phone;
    const message = req.body.message || req.body.text || '';
    const preset = req.query.preset || 'kopi';

    if (!sender || !message) {
      return res.status(200).json({ status: 'ignored' });
    }

    const business = PRESET_BUSINESSES[preset] || PRESET_BUSINESSES.kopi;
    const chatState = await fbGet(`chats/${sender}`);

    if (chatState?.mode === 'HUMAN_MODE' && Date.now() - (chatState.handoffAt || 0) < 2 * 60 * 60 * 1000) {
      return res.status(200).json({ status: 'human_handling', reply: null });
    }

    if (needsHumanHandoff(message)) {
      await fbPatch(`chats/${sender}`, {
        mode: 'HUMAN_MODE',
        lastMessage: message,
        handoffAt: Date.now()
      });
      return res.status(200).json({
        status: 'handoff_triggered',
        reply: `Baik kak, pesan ini saya teruskan ke Admin ${business.name} agar segera dibantu langsung ya.`
      });
    }

    const reply = await generateBotReply(business, message);
    return res.status(200).json({ status: 'replied', reply });
  } catch (err) {
    return res.status(500).json({ error: 'Webhook error' });
  }
});

// Verifikasi Webhook WhatsApp Cloud API Resmi (Meta)
app.get('/api/webhook/meta', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  const verifyToken = process.env.META_VERIFY_TOKEN || 'hnya-studio-verify';

  if (mode === 'subscribe' && token === verifyToken) {
    return res.status(200).send(challenge);
  }
  return res.sendStatus(403);
});

const PORT = process.env.PORT || 3000;
if (process.env.NODE_ENV !== 'production') {
  app.listen(PORT, () => console.log(`HNYA Studio server berjalan di port ${PORT}`));
}

export default app;
