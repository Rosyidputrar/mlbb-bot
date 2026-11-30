export const texts = {
  welcome: (botName) =>
    `👋 <b>Selamat datang di ${botName}!</b>\n\n` +
    `Bot ini menstalk profil & statistik pemain <b>Mobile Legends</b> langsung dari server Moonton — tanpa akun, real-time.\n\n` +
    `<b>Cara pakai:</b>\n` +
    `Kirim ID player dengan format <code>GameID (ZoneID)</code>, contoh:\n` +
    `<code>/stalk 691438098 (8747)</code>\n\n` +
    `Game ID & Zone ID ada di profil MLBB kamu (bawah nickname).\n` +
    `Belum tahu caranya? Ketik /myid`,

  help:
    `📖 <b>Bantuan</b>\n\n` +
    `<b>Perintah:</b>\n` +
    `/stalk <code>id (zone)</code> — profil + rank + statistik + 10 match terakhir\n` +
    `/stats <code>id (zone)</code> — statistik detail (MVP, multikill, top hero, per mode)\n` +
    `/compare <code>id1 (z1) vs id2 (z2)</code> — bandingkan 2 player\n` +
    `/skins <code>id (zone)</code> — daftar skin player\n` +
    `/skin <code>nama</code> — cari skin berdasarkan nama (offline)\n` +
    `/skinhero <code>hero</code> — semua skin satu hero (offline)\n` +
    `/skincat <code>[kategori]</code> — skin per kategori (offline)\n` +
    `/watch <code>add|del</code> — pantau perubahan rank player (tiap 6 jam)\n` +
    `/rank <code>poin</code> — cek nama rank dari poin rank (offline, instant)\n` +
    `/myid — cara mencari Game ID kamu\n` +
    `/ping — status bot\n` +
    `/help — pesan ini\n\n` +
    `<b>Format ID yang diterima:</b>\n` +
    `<code>691438098 (8747)</code> · <code>691438098 8747</code> · <code>691438098-8747</code>\n\n` +
    `<b>Batasan:</b>\n` +
    `• Riwayat match dibatasi 10 terakhir (dari server game)\n` +
    `• Data diambil real-time; hasil di-cache 5 menit\n` +
    `• Jangan spam — ada antrean serial demi kestabilan`,

  myid:
    `🔎 <b>Cara mencari Game ID & Zone ID</b>\n\n` +
    `1. Buka Mobile Legends\n` +
    `2. Ketuk <b>avatar/foto profil</b> di pojok kiri atas\n` +
    `3. Di bawah nickname ada angka seperti:\n` +
    `   <code>691438098 (8747)</code>\n` +
    `   → angka depan = <b>Game ID</b>, dalam kurung = <b>Zone ID</b>\n\n` +
    `4. Kirim ke bot ini: <code>/stalk 691438098 (8747)</code>`,

  privateOnly: '🔒 Bot ini sedang dalam mode privat. Hanya owner yang bisa memakai.',

  invalidIds:
    `🤔 <b>Format ID tidak dikenali.</b>\n\n` +
    `Contoh yang benar:\n` +
    `<code>/stalk 691438098 (8747)</code>\n` +
    `<code>/stalk 691438098 8747</code>\n\n` +
    `Belum tahu ID kamu? Ketik /myid`,

  processing: (target, position) =>
    position > 0
      ? `⏳ Mengambil data <b>${target}</b>…\nPosisi antrean: #${position} (±${position * 5} detik)`
      : `⏳ Mengambil data <b>${target}</b>…`,

  busy: (pending) =>
    `😵 <b>Bot lagi ramai!</b>\nAntrean penuh (${pending} job menunggu). Coba lagi 1–2 menit ya.`,

  moontonDown: (minutes) =>
    `🔌 <b>Server game Moonton sedang tidak bisa dihubungi.</b>\n` +
    `Bot berhenti mencoba sementara (~${minutes} menit) agar tidak membebani server.\nSilakan coba lagi nanti.`,

  notFound: (target) =>
    `🤔 <b>Player tidak ditemukan atau Zone ID salah.</b>\n\n` +
    `Cek lagi ID <code>${target}</code>. Panduan: /myid`,

  partialError: (parts) => `⚠️ Sebagian data gagal diambil (${parts.join(', ')}). Sisanya tetap ditampilkan.`,

  refreshedTooSoon: (seconds) => `🐌 Refresh terlalu cepat. Tunggu ${seconds} detik lagi.`,

  rankCheck: (level, rank) =>
    rank
      ? `🏅 Poin rank <b>${level}</b> = <b>${rank.fullName}</b>`
      : `🏅 Poin rank <b>${level}</b> tidak dikenali (harus angka positif).`,
};

export const errorMessageFor = (error) => {
  const message = String(error?.message ?? '');
  if (message.includes('pass roleId and zoneId')) return texts.invalidIds;
  if (message.includes('did not return an account')) return '😵 Login guest ke server Moonton gagal. Coba lagi sebentar.';
  if (message.includes('did not return a zone address')) return '😵 Server Moonton tidak memberikan alamat zone. Coba lagi sebentar.';
  if (message.includes('did not respond') || message.includes('timed out') || message.includes('did not answer'))
    return '⏱️ Server game tidak merespons (mungkin sibuk). Coba lagi ±1 menit.';
  if (message.includes('connection closed') || message.includes('ECONN') || message.includes('ENOTFOUND'))
    return '🔌 Koneksi ke server Moonton terputus. Coba lagi.';
  return '💥 Terjadi kesalahan tak terduga. Sudah dicatat — coba lagi.';
};
