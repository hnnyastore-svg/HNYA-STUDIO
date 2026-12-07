<script>
    const TEMPLATES = {
      fashion: {
        name: 'Aura Boutique Official',
        knowledge: `Produk & Harga:
- Gamis Silk Premium: Rp 245.000 (Ukuran S, M, L, XL | Warna: Sage, Mocca, Dusty Pink)
- Tunik Linen Casual: Rp 165.000 (All size fit to XL | Warna: Broken White, Khaki)
- Pashmina Ceruty Babydoll: Rp 45.000 (Beli 3 hanya Rp 120.000)

Info Pengiriman & Jam Buka:
- Pengiriman dari Semarang setiap Senin–Sabtu jam 16.00 WIB.
- Pembayaran via Transfer Bank & QRIS.
- Format Order: Nama Penerima, Alamat Lengkap, Nomor HP, dan Nama Produk + Ukuran.`,
        greeting: 'Halo Kak! Selamat datang di <strong>Aura Boutique</strong>. Ada yang bisa dibantu soal koleksi gamis/tunik terbaru, cek ukuran, atau cara order?',
        chips: [
          'Harga gamis silk & warna apa aja yang ready?',
          'Bisa kirim hari ini dari mana?',
          'Saya mau bicara dengan admin'
        ]
      },
      klinik: {
        name: 'Nirmala Skin & Beauty Clinic',
        knowledge: `Daftar Treatment & Tarif:
- Signature Facial Glowing: Rp 199.000 (Durasi 60 menit, termasuk konsultasi dokter)
- Acne Peeling Treatment: Rp 275.000 (Mengatasi jerawat aktif & bekas kemerahan)
- Laser Brightening: Rp 450.000 (Mencerahkan wajah kusam & flek ringan)

Jam Operasional & Reservasi:
- Buka Selasa – Minggu pukul 09.00 – 19.00 WIB (Senin libur).
- Alamat: Jl. Pandanaran No. 45, Semarang.
- Syarat booking: Sebutkan Nama, Pilihan Treatment, dan Hari/Jam kedatangan.`,
        greeting: 'Selamat datang di <strong>Nirmala Skin Clinic</strong>. Silakan tanyakan daftar treatment, harga, atau jadwal reservasi kunjungan ya Kak.',
        chips: [
          'Berapa harga Facial Glowing?',
          'Hari Senin klinik buka jam berapa?',
          'Tolong hubungkan ke admin CS'
        ]
      },
      jasa: {
        name: 'Prima Tech & AC Service',
        knowledge: `Daftar Layanan & Estimasi Biaya:
- Cuci AC Split (0.5 – 1 PK): Rp 75.000 / unit
- Cuci AC Split (1.5 – 2 PK): Rp 95.000 / unit
- Tambah Freon R32 / R410A: Mulai Rp 150.000
- Bongkar Pasang AC Split: Rp 350.000 / unit

Ketentuan Layanan:
- Melayani area Semarang Kota & sekitarnya setiap hari pukul 08.00 – 17.00 WIB.
- Garansi pengerjaan & kebocoran selama 14 hari sejak tanggal servis.`,
        greeting: 'Halo! Dengan <strong>Prima Tech Service</strong>. Butuh bantuan cuci AC, isi freon, atau jadwal teknisi ke lokasi?',
        chips: [
          'Biaya cuci AC 1 PK berapa?',
          'Apakah ada garansi servis?',
          'Mau chat admin asli dong'
        ]
      }
    };

    let demoPaused = false;
    let demoHistory = [];

    function selectTemplate(key) {
      ['fashion', 'klinik', 'jasa'].forEach(k => {
        const el = document.getElementById(`tpl-${k}`);
        el.className = k === key
          ? 'text-left p-4 rounded-xl bg-slate-900 border border-emerald-500/60 transition'
          : 'text-left p-4 rounded-xl bg-slate-900/50 border border-slate-800 hover:border-slate-700 transition';
      });

      const tpl = TEMPLATES[key];
      document.getElementById('demoBizName').value = tpl.name;
      document.getElementById('demoKnowledge').value = tpl.knowledge;

      document.getElementById('demoQuickChips').innerHTML = tpl.chips.map(c => `
        <button type="button" onclick="sendQuickChip('${c.replace(/'/g, "\\'")}')" class="px-2.5 py-1 rounded-lg bg-slate-800/90 hover:bg-slate-700 text-slate-300 transition">
          ${c}
        </button>
      `).join('');

      resetDemoChat(tpl.greeting);
    }

    function syncDemoHeader() {
      const val = document.getElementById('demoBizName').value.trim();
      document.getElementById('chatHeaderTitle').textContent = val || 'Bisnis Anda';
    }

    function resetDemoChat(customGreeting) {
      demoPaused = false;
      demoHistory = [];
      syncDemoHeader();
      document.getElementById('chatHeaderStatus').textContent = 'AI CS Aktif • Siap Menjawab';
      document.getElementById('chatHeaderStatus').className = 'text-[11px] text-emerald-400';

      const biz = document.getElementById('demoBizName').value.trim() || 'kami';
      const greeting = customGreeting || `Halo Kak! Selamat datang di <strong>${biz}</strong>. Silakan tanyakan produk, harga, atau info layanan kami.`;

      document.getElementById('demoChatMessages').innerHTML = `
        <div class="bg-[#1b2434] text-slate-100 p-3.5 rounded-2xl rounded-tl-none max-w-[85%] leading-relaxed">
          ${greeting}
        </div>
      `;
    }

    function sendQuickChip(text) {
      document.getElementById('demoUserInput').value = text;
      submitDemoMessage(new Event('submit'));
    }

    async function submitDemoMessage(e) {
      e.preventDefault();
      const input = document.getElementById('demoUserInput');
      const box = document.getElementById('demoChatMessages');
      const btn = document.getElementById('demoSendBtn');
      const msg = input.value.trim();
      if (!msg) return;

      box.innerHTML += `<div class="ml-auto bg-emerald-700 text-white p-3.5 rounded-2xl rounded-tr-none max-w-[82%] leading-relaxed">${escapeHtml(msg)}</div>`;
      input.value = '';
      box.scrollTop = box.scrollHeight;

      if (demoPaused) {
        box.innerHTML += `<div class="text-center text-[11px] text-amber-400/90 py-1">[AI nonaktif 48 jam — chat dialihkan ke Admin manusia]</div>`;
        box.scrollTop = box.scrollHeight;
        return;
      }

      const typingId = 'typing-' + Date.now();
      box.innerHTML += `<div id="${typingId}" class="bg-[#1b2434] text-slate-400 px-3.5 py-2.5 rounded-2xl rounded-tl-none w-fit">Mengetik...</div>`;
      box.scrollTop = box.scrollHeight;
      btn.disabled = true;

      try {
        const res = await fetch('/api/demo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: msg,
            businessName: document.getElementById('demoBizName').value,
            knowledge: document.getElementById('demoKnowledge').value,
            history: demoHistory
          })
        });
        const data = await res.json();
        document.getElementById(typingId)?.remove();

        if (!res.ok) {
          box.innerHTML += `<div class="bg-red-950/70 border border-red-800/60 text-red-200 p-3 rounded-xl">Gagal memuat respon AI: ${escapeHtml(data.error || 'Coba lagi')}</div>`;
        } else {
          demoHistory.push({ role: 'user', text: msg });
          demoHistory.push({ role: 'model', text: data.reply });

          if (data.handoff) {
            demoPaused = true;
            document.getElementById('chatHeaderStatus').textContent = 'Dijeda 48 Jam (Mode Admin Manusia)';
            document.getElementById('chatHeaderStatus').className = 'text-[11px] text-amber-400';
          }
          box.innerHTML += `<div class="bg-[#1b2434] text-slate-100 p-3.5 rounded-2xl rounded-tl-none max-w-[85%] leading-relaxed whitespace-pre-line">${escapeHtml(data.reply)}</div>`;
        }
      } catch (err) {
        document.getElementById(typingId)?.remove();
        box.innerHTML += `<div class="bg-red-950/70 text-red-200 p-3 rounded-xl">Koneksi terputus. Silakan coba lagi.</div>`;
      } finally {
        btn.disabled = false;
        box.scrollTop = box.scrollHeight;
      }
    }

    function escapeHtml(str) {
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    }

    selectTemplate('fashion');
  </script>
