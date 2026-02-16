export const LOCATIONS_NUSANTARA = [
  "Borobudur","Prambanan","Bromo","Danau Toba","Raja Ampat",
  "Ubud","Labuan Bajo","Komodo","Kawah Ijen","Malioboro",
  "Monas","Kota Tua Jakarta","Pantai Kuta","Pink Beach","Lembang",
  "Tana Toraja","Derawan","Bukittinggi","Samosir","Gili Trawangan",
  "Pantai Parangtritis","Braga Bandung","Pantai Losari","Pantai Pandawa",
  "Pulau Weh","Wae Rebo","Gunung Rinjani","Likupang","Morotai"
];

export const PROMPTS = [
  "Sebutkan makanan/minuman yang biasanya kamu cari di tempat ini.",
  "Kalau kamu di lokasi ini, aktivitas pertama yang kamu lakukan apa?",
  "Sebutkan 1 hal yang kamu lihat/temui di lokasi ini.",
  "Jelasin suasana di lokasi ini pakai 3 kata.",
  "Kalau ngajak teman ke sini, kamu rekomendasiin apa?",
  "Apa suara yang paling sering kamu dengar di lokasi ini?",
  "Kalau foto di sini, spot terbaik biasanya di mana?",
  "Cuaca di lokasi ini biasanya gimana?",
  "Sebutkan 1 barang yang wajib dibawa kalau ke lokasi ini.",
  "Kalau beli oleh-oleh di sini, biasanya apa?"
];

export function pickRandom<T>(arr: T[]) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function makeCode(len = 4) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < len; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}
