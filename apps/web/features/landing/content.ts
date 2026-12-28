/**
 * Words of the public home page in English (/) and Indonesian (/id).
 * The two must have the same shape; TypeScript checks that through `LandingText`.
 */

export type Lang = "en" | "id";

export const LANG_PATH: Record<Lang, string> = { en: "/", id: "/id" };

type Item = { title: string; body: string };

export type LandingText = {
  meta: { title: string; description: string };
  nav: { look: string; features: string; frames: string; faq: string; signIn: string; language: string };
  hero: {
    badge: string;
    title: string;
    highlight: string;
    body: string;
    ctaPrimary: string;
    ctaSecondary: string;
    trust: string[];
    online: string;
    revenueToday: string;
    prints: string;
    alertTitle: string;
    alertBody: string;
  };
  facts: Array<{ value: string; label: string }>;
  look: { eyebrow: string; title: string; body: string };
  features: {
    eyebrow: string;
    title: string;
    body: string;
    monitoring: Item & { rows: Array<[string, string, "ok" | "warn" | "bad", string]> };
    alerts: Item & { rows: Array<["ok" | "warn" | "bad", string]> };
    licenses: Item & { lifetime: string };
    revenue: Item;
    designer: Item;
    teams: Item;
  };
  frames: { eyebrow: string; title: string; body: string };
  journey: { eyebrow: string; title: string; body: string; step: string; steps: Item[] };
  how: { eyebrow: string; title: string; steps: Item[] };
  faq: { eyebrow: string; title: string; items: Array<{ q: string; a: string }> };
  cta: { title: string; body: string; button: string };
  footer: string;
  demo: {
    pickLook: string;
    yourName: string;
    yourWords: string;
    defaultName: string;
    defaultWords: string;
    points: string[];
    screens: Record<"start" | "frame" | "countdown" | "done", string>;
    note: string;
    all: string;
    categories: Record<string, string>;
    /** Words on the booth screens in the demo (the booth's own text when empty). */
    booth: Partial<Record<"brandName" | "attractTitle" | "attractSubtitle" | "attractCta" | "frameTitle" | "smile" | "printing" | "thankYou" | "thankYouSubtitle" | "backToHome", string>>;
    brandFallback: string;
  };
};

export const LANDING_TEXT: Record<Lang, LandingText> = {
  en: {
    meta: {
      title: "MemoriAbadi Cloud · run every photobox from one place",
      description: "Licenses, live monitoring, alerts, QRIS revenue, frames and a booth look in your brand, for every Photobox you run.",
    },
    nav: { look: "Booth look", features: "Features", frames: "Frames", faq: "FAQ", signIn: "Sign in", language: "Language" },
    hero: {
      badge: "For photobox businesses",
      title: "Your photobox business,",
      highlight: "on autopilot",
      body: "License every booth, watch cameras and printers live, get told the moment a print fails, collect QRIS payments, and make every screen and frame look like your brand. All from one website.",
      ctaPrimary: "Sign in to your dashboard",
      ctaSecondary: "Try the booth look →",
      trust: ["Windows booth app", "Canon + DNP", "QRIS by Midtrans", "Works offline"],
      online: "● Online",
      revenueToday: "Revenue today",
      prints: "Prints",
      alertTitle: "Print failed ×2",
      alertBody: "Paper jam · Booth Kota Tua · now",
    },
    facts: [
      { value: "< 1 min", label: "to turn a booth on or off from anywhere" },
      { value: "3 min", label: "until a silent booth is flagged offline" },
      { value: "24 h", label: "a booth keeps working without internet" },
      { value: "30+ · 16", label: "frame templates and booth looks to start from" },
    ],
    look: {
      eyebrow: "New · Booth look",
      title: "Every booth screen, in your brand.",
      body: "Try it right here: pick a look, type your name and words, and flip through the booth screens. Partners do exactly this on their website.",
    },
    features: {
      eyebrow: "Everything in one place",
      title: "Built for running booths, not spreadsheets.",
      body: "Everything the booth knows reaches you here: its license, its health, its problems and its money.",
      monitoring: {
        title: "Live monitoring",
        body: "Camera, printer, paper left, disk and app version for every booth, with a 24-hour availability strip and history.",
        rows: [
          ["Booth Grand Mall", "Online", "ok", "212 prints left"],
          ["Booth Campus", "Paper low", "warn", "18 prints left"],
          ["Booth Kota Tua", "Offline", "bad", "since 14:02"],
        ],
      },
      alerts: {
        title: "Alerts that matter",
        body: "Failed captures and prints, crashes, paper and disk. Repeats are grouped, not spammed.",
        rows: [
          ["bad", "Print failed ×3"],
          ["warn", "Paper low · 18 left"],
          ["ok", "Printer working again"],
        ],
      },
      licenses: { title: "License keys", body: "Lifetime or until a date. Turn a booth off from anywhere, move a key to a new PC.", lifetime: "Lifetime" },
      revenue: { title: "QRIS revenue", body: "Every Midtrans payment per booth and per day: paid, expired and refunded, with a CSV export for your accountant." },
      designer: { title: "Frame designer", body: "Like a simple Canva: text, icons, shapes, your pictures, filters, undo, drafts in the cloud and PNG download." },
      teams: { title: "Team and many businesses", body: "Owners, Admins, Operators and Viewers. One account can run several businesses, each with its own booths." },
    },
    frames: {
      eyebrow: "Frames",
      title: "30+ templates for every occasion. Change the words, done.",
      body: "Wedding, birthday, Christmas, Lebaran, Chinese New Year, 17 Agustus, graduation, company events… Every template fits any collage. Give a frame dates, or plan an event, and booths switch on their own.",
    },
    journey: {
      eyebrow: "For your guests",
      title: "A booth guests love to use.",
      body: "Fast, clear and in your brand, from the first tap to the printed strip.",
      step: "Step",
      steps: [
        { title: "Tap to start", body: "Your logo, colours and words greet every guest." },
        { title: "Pick a frame", body: "Strips or postcards, grouped by theme like Wedding or Christmas." },
        { title: "Pay with QRIS", body: "A Midtrans QR code for the package. Vouchers still work too." },
        { title: "Smile!", body: "Countdown, capture, retake if needed. Problems alert you at once." },
        { title: "Print & take home", body: "Printed in seconds, plus a soft copy by email." },
      ],
    },
    how: {
      eyebrow: "Getting started",
      title: "Up and running in an afternoon.",
      steps: [
        { title: "Get your account", body: "MemoriAbadi sets up your business. Invite your team as Admin, Operator or Viewer." },
        { title: "Activate each photobox", body: "Type the license key into the Photobox app once. The booth appears on your monitoring page." },
        { title: "Make it yours", body: "Choose a booth look, upload or design your frames, and connect your Midtrans account." },
        { title: "Watch, fix, get paid", body: "Follow every booth live, react to alerts, and see revenue, prints and favourite frames." },
      ],
    },
    faq: {
      eyebrow: "FAQ",
      title: "Questions partners ask.",
      items: [
        {
          q: "What happens when the internet drops at the venue?",
          a: "The booth keeps taking photos and printing for 24 hours with its signed offline lease. Logs, frames and the booth look are stored on the PC and catch up when the connection is back.",
        },
        {
          q: "Which hardware does it work with?",
          a: "The Photobox desktop app runs on Windows with a Canon camera (through digiCamControl) and a DNP photo printer, for 2×6 strips and 4×6 postcards, cut or not cut.",
        },
        {
          q: "How do guests pay, and where does the money go?",
          a: "Guests scan a QRIS code made by Midtrans. Each business can use its own Midtrans account, so payments go straight to you, or the central MemoriAbadi account. Every payment shows up per booth and per day.",
        },
        {
          q: "Can each booth look different?",
          a: "Yes. Set one look for the whole business and give a booth its own look when it needs one, like a wedding booth. Frames can be shown on all booths or only on chosen ones.",
        },
        { q: "Can I turn a booth off remotely?", a: "Yes. Turning a license off stops new sessions on that booth within about a minute. A guest who already paid can finish their session." },
        {
          q: "Do I need a designer for frames?",
          a: "No. Start from 30+ templates, change the words and colours, or design your own with text, icons, shapes and pictures right in the browser. You can also upload a finished PNG.",
        },
      ],
    },
    cta: { title: "Ready when your booths are.", body: "Sign in to activate your photoboxes, set up your booth look and start collecting payments.", button: "Sign in" },
    footer: "MemoriAbadi Cloud · the control room for the Photobox app",
    demo: {
      pickLook: "1. Pick a look",
      yourName: "2. Your name",
      yourWords: "3. Your words",
      defaultName: "Rina & Budi",
      defaultWords: "Smile, it's your day!",
      points: [
        "Colours with a readability check, so guests can always read the screen",
        "13 free fonts, your logo and a start picture",
        "One look for every booth, or a different one for a wedding booth",
        "Booths switch between guests, never in the middle of a session",
      ],
      screens: { start: "Start", frame: "Choose frame", countdown: "Countdown", done: "Thank you" },
      note: "This is the real booth preview from the website editor.",
      all: "All",
      categories: {},
      booth: {},
      brandFallback: "Your Studio",
    },
  },

  id: {
    meta: {
      title: "MemoriAbadi Cloud · kelola semua photobox dari satu tempat",
      description: "Lisensi, pemantauan langsung, notifikasi, pendapatan QRIS, frame, dan tampilan booth sesuai brand Anda, untuk setiap Photobox.",
    },
    nav: { look: "Tampilan booth", features: "Fitur", frames: "Frame", faq: "FAQ", signIn: "Masuk", language: "Bahasa" },
    hero: {
      badge: "Untuk bisnis photobox",
      title: "Bisnis photobox Anda,",
      highlight: "jalan otomatis",
      body: "Beri lisensi setiap booth, pantau kamera dan printer secara langsung, dapat notifikasi saat cetak gagal, terima pembayaran QRIS, dan buat setiap layar dan frame sesuai brand Anda. Semua dari satu website.",
      ctaPrimary: "Masuk ke dashboard",
      ctaSecondary: "Coba tampilan booth →",
      trust: ["Aplikasi booth Windows", "Canon + DNP", "QRIS lewat Midtrans", "Tetap jalan offline"],
      online: "● Online",
      revenueToday: "Pendapatan hari ini",
      prints: "Cetak",
      alertTitle: "Cetak gagal ×2",
      alertBody: "Kertas macet · Booth Kota Tua · baru saja",
    },
    facts: [
      { value: "< 1 menit", label: "untuk menyalakan atau mematikan booth dari mana saja" },
      { value: "3 menit", label: "sampai booth yang diam ditandai offline" },
      { value: "24 jam", label: "booth tetap jalan tanpa internet" },
      { value: "30+ · 16", label: "template frame dan tampilan booth siap pakai" },
    ],
    look: {
      eyebrow: "Baru · Tampilan booth",
      title: "Setiap layar booth, sesuai brand Anda.",
      body: "Coba langsung di sini: pilih tampilan, ketik nama dan kata-kata Anda, lalu lihat setiap layar booth. Partner melakukan hal yang sama di website mereka.",
    },
    features: {
      eyebrow: "Semua di satu tempat",
      title: "Dibuat untuk menjalankan booth, bukan spreadsheet.",
      body: "Semua yang diketahui booth sampai ke sini: lisensinya, kondisinya, masalahnya, dan uangnya.",
      monitoring: {
        title: "Pemantauan langsung",
        body: "Kamera, printer, sisa kertas, disk, dan versi aplikasi setiap booth, dengan riwayat dan status 24 jam.",
        rows: [
          ["Booth Grand Mall", "Online", "ok", "sisa 212 cetak"],
          ["Booth Campus", "Kertas menipis", "warn", "sisa 18 cetak"],
          ["Booth Kota Tua", "Offline", "bad", "sejak 14:02"],
        ],
      },
      alerts: {
        title: "Notifikasi yang penting",
        body: "Foto atau cetak gagal, aplikasi crash, kertas, dan disk. Masalah yang berulang digabung, tidak dikirim berkali-kali.",
        rows: [
          ["bad", "Cetak gagal ×3"],
          ["warn", "Kertas menipis · sisa 18"],
          ["ok", "Printer jalan lagi"],
        ],
      },
      licenses: { title: "Kunci lisensi", body: "Selamanya atau sampai tanggal tertentu. Matikan booth dari mana saja, pindahkan kunci ke PC baru.", lifetime: "Selamanya" },
      revenue: { title: "Pendapatan QRIS", body: "Setiap pembayaran Midtrans per booth dan per hari: lunas, kedaluwarsa, dan refund, dengan ekspor CSV untuk akuntan Anda." },
      designer: { title: "Desain frame", body: "Seperti Canva sederhana: teks, ikon, bentuk, gambar Anda, filter, undo, draft di cloud, dan download PNG." },
      teams: { title: "Tim dan banyak bisnis", body: "Owner, Admin, Operator, dan Viewer. Satu akun bisa mengelola beberapa bisnis, masing-masing dengan booth sendiri." },
    },
    frames: {
      eyebrow: "Frame",
      title: "30+ template untuk setiap acara. Ganti kata-katanya, selesai.",
      body: "Pernikahan, ulang tahun, Natal, Lebaran, Imlek, 17 Agustus, wisuda, acara kantor… Setiap template cocok untuk semua kolase. Beri frame tanggal tampil, atau rencanakan event, dan booth berganti sendiri.",
    },
    journey: {
      eyebrow: "Untuk tamu Anda",
      title: "Booth yang disukai tamu.",
      body: "Cepat, jelas, dan sesuai brand Anda, dari sentuhan pertama sampai strip foto tercetak.",
      step: "Langkah",
      steps: [
        { title: "Sentuh untuk mulai", body: "Logo, warna, dan kata-kata Anda menyambut setiap tamu." },
        { title: "Pilih frame", body: "Strip atau postcard, dikelompokkan per tema seperti Pernikahan atau Natal." },
        { title: "Bayar pakai QRIS", body: "QR code Midtrans untuk paket yang dipilih. Voucher juga tetap bisa dipakai." },
        { title: "Senyum!", body: "Hitung mundur, foto, ulangi kalau perlu. Ada masalah, Anda langsung diberi tahu." },
        { title: "Cetak & bawa pulang", body: "Tercetak dalam hitungan detik, plus soft copy lewat email." },
      ],
    },
    how: {
      eyebrow: "Cara mulai",
      title: "Siap jalan dalam satu sore.",
      steps: [
        { title: "Dapatkan akun", body: "MemoriAbadi menyiapkan bisnis Anda. Undang tim Anda sebagai Admin, Operator, atau Viewer." },
        { title: "Aktifkan setiap photobox", body: "Masukkan kunci lisensi ke aplikasi Photobox sekali. Booth langsung muncul di halaman pemantauan." },
        { title: "Buat sesuai brand", body: "Pilih tampilan booth, upload atau desain frame Anda, dan hubungkan akun Midtrans Anda." },
        { title: "Pantau, perbaiki, terima uang", body: "Ikuti setiap booth secara langsung, tanggapi notifikasi, dan lihat pendapatan, cetakan, dan frame favorit." },
      ],
    },
    faq: {
      eyebrow: "FAQ",
      title: "Pertanyaan yang sering ditanyakan partner.",
      items: [
        {
          q: "Bagaimana kalau internet di lokasi putus?",
          a: "Booth tetap bisa foto dan mencetak selama 24 jam dengan lisensi offline yang ditandatangani. Log, frame, dan tampilan booth disimpan di PC dan akan disinkronkan lagi saat koneksi kembali.",
        },
        {
          q: "Hardware apa yang didukung?",
          a: "Aplikasi desktop Photobox berjalan di Windows dengan kamera Canon (lewat digiCamControl) dan printer foto DNP, untuk strip 2×6 dan postcard 4×6, dipotong atau tidak.",
        },
        {
          q: "Bagaimana tamu membayar, dan uangnya masuk ke mana?",
          a: "Tamu scan kode QRIS dari Midtrans. Setiap bisnis bisa memakai akun Midtrans sendiri, jadi uang langsung masuk ke Anda, atau akun pusat MemoriAbadi. Setiap pembayaran terlihat per booth dan per hari.",
        },
        {
          q: "Apakah setiap booth bisa punya tampilan berbeda?",
          a: "Bisa. Atur satu tampilan untuk seluruh bisnis, lalu beri booth tertentu tampilan sendiri kalau perlu, misalnya booth pernikahan. Frame juga bisa ditampilkan di semua booth atau hanya di booth tertentu.",
        },
        {
          q: "Apakah booth bisa dimatikan dari jauh?",
          a: "Bisa. Kalau lisensi dimatikan, booth berhenti menerima sesi baru dalam sekitar satu menit. Tamu yang sudah bayar tetap bisa menyelesaikan sesinya.",
        },
        {
          q: "Apakah saya perlu desainer untuk membuat frame?",
          a: "Tidak. Mulai dari 30+ template, ganti kata-kata dan warnanya, atau desain sendiri dengan teks, ikon, bentuk, dan gambar langsung di browser. Anda juga bisa upload PNG yang sudah jadi.",
        },
      ],
    },
    cta: { title: "Siap saat booth Anda siap.", body: "Masuk untuk mengaktifkan photobox, mengatur tampilan booth, dan mulai menerima pembayaran.", button: "Masuk" },
    footer: "MemoriAbadi Cloud · ruang kendali untuk aplikasi Photobox",
    demo: {
      pickLook: "1. Pilih tampilan",
      yourName: "2. Nama Anda",
      yourWords: "3. Kata-kata Anda",
      defaultName: "Rina & Budi",
      defaultWords: "Senyum dulu, ya!",
      points: [
        "Warna dengan cek keterbacaan, jadi tamu selalu bisa membaca layar",
        "13 font gratis, logo Anda, dan gambar latar",
        "Satu tampilan untuk semua booth, atau tampilan lain untuk booth pernikahan",
        "Booth berganti tampilan di antara tamu, tidak pernah di tengah sesi",
      ],
      screens: { start: "Mulai", frame: "Pilih frame", countdown: "Hitung mundur", done: "Terima kasih" },
      note: "Ini preview booth asli dari editor di website.",
      all: "Semua",
      categories: {
        basic: "Dasar",
        wedding: "Pernikahan",
        birthday: "Ulang tahun",
        christmas: "Natal",
        lebaran: "Lebaran & Ramadan",
        graduation: "Wisuda",
        party: "Pesta",
        company: "Acara kantor",
        love: "Cinta & Valentine",
        imlek: "Imlek",
        newyear: "Tahun Baru",
        halloween: "Halloween",
        independence: "17 Agustus",
        baby: "Bayi",
        school: "Sekolah & reuni",
      },
      booth: {
        attractSubtitle: "Sentuh layar untuk mulai",
        attractCta: "Mulai",
        frameTitle: "Pilih frame kamu",
        smile: "Senyum!",
        printing: "Sedang mencetak foto…",
        thankYou: "Terima kasih!",
        thankYouSubtitle: "Silakan ambil foto Anda",
        backToHome: "Kembali ke awal",
      },
      brandFallback: "Studio Anda",
    },
  },
};
