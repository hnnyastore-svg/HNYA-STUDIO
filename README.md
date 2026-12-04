# HNYA Studio — WhatsApp Chatbot & AI CS UMKM

Paket siap unggah ke GitHub dan deploy ke Vercel untuk **HNYA Studio** (WhatsApp resmi: `6285885051906`).

## Struktur File
- `public/index.html` — Landing page, simulator interaktif (Bot Grup Rp 6.000 vs AI Chatbot UMKM), rincian paket & rules lengkap, serta panel pengaturan harga dinamis berbasis Firebase.
- `api/index.js` — Server Express & webhook WhatsApp (mendukung WA Gateway / Cloud API Meta + human handoff `AI_ACTIVE` / `HUMAN_MODE`).
- `package.json` — Konfigurasi dependensi Node.js (`express`).
- `vercel.json` — Konfigurasi routing Vercel agar `/api/*` diarahkan ke server dan halaman utama ke `public/index.html`.

## Langkah Unggah ke GitHub & Deploy ke Vercel
1. Buat repository baru di GitHub (misalnya `hnya-studio`).
2. Ekstrak seluruh file dari ZIP ini dan unggah ke repository tersebut dengan struktur folder yang sama (`public/index.html`, `api/index.js`, `package.json`, `vercel.json`).
3. Import repository ke **Vercel** lalu klik **Deploy**.
4. (Opsional) Tambahkan Environment Variables di Vercel:
   - `GEMINI_API_KEY`: API Key dari Google AI Studio.
   - `FIREBASE_DATABASE_URL`: URL Firebase Realtime Database Anda.
