/**
 * Words of the public home page in English (/) and Indonesian (/id).
 * The two must have the same shape; TypeScript checks that through `LandingText`.
 * Numbers in the "example" blocks are made up for illustration and are labelled as such on the page.
 */

export type Lang = "en" | "id";

export const LANG_PATH: Record<Lang, string> = { en: "/", id: "/id" };

type Item = { title: string; body: string };
type Tone = "ok" | "warn" | "bad";
/** The head of every numbered section ("Sheet 03 · …"). */
type Sheet = { sheet: string; title: string; body?: string };

export type LandingText = {
  meta: { title: string; description: string };
  nav: { look: string; features: string; frames: string; faq: string; signIn: string; language: string };
  hero: {
    sheet: string;
    title: string;
    body: string;
    cta: string;
    ctaSecondary: string;
    specs: string[];
    sheetLabel: string;
    example: string;
    boothCaption: string;
    stripCaptions: [string, string];
  };
  facts: { title: string; rows: Array<{ value: string; label: string }> };
  look: Sheet;
  features: Sheet & {
    colItem: string;
    colWhat: string;
    items: Item[];
    example: string;
    board: { title: string; rows: Array<[string, string, Tone, string]> };
    log: { title: string; rows: Array<[string, Tone, string]> };
    licence: { title: string; key: string; state: string; until: string };
    receipt: {
      title: string;
      colBooth: string;
      colPaid: string;
      colAmount: string;
      rows: Array<[string, string, string]>;
      expired: string;
      refunded: string;
      total: string;
      totalPaid: string;
      totalAmount: string;
      foot: string;
    };
  };
  frames: Sheet;
  journey: Sheet & { steps: Item[] };
  how: Sheet & { formTitle: string; formNote: string; steps: Item[] };
  faq: Sheet & { items: Array<{ q: string; a: string }> };
  cta: { title: string; body: string; button: string; note: string };
  footer: string;
  demo: {
    pickLook: string;
    yourName: string;
    yourWords: string;
    screensLabel: string;
    defaultName: string;
    defaultWords: string;
    points: string[];
    screens: Record<"start" | "frame" | "countdown" | "done", string>;
    note: string;
    all: string;
    shown: string;
    categories: Record<string, string>;
    /** Words on the booth screens in the demo (the booth's own text when empty). */
    booth: Partial<Record<"brandName" | "attractTitle" | "attractSubtitle" | "attractCta" | "frameTitle" | "smile" | "printing" | "thankYou" | "thankYouSubtitle" | "backToHome", string>>;
    brandFallback: string;
  };
};

export const LANDING_TEXT: Record<Lang, LandingText> = {
  en: {
    meta: {
      title: "MemoriAbadi Cloud · the back office for your photobox booths",
      description: "Licences, live booth status, notifications, QRIS revenue, frames and booth looks for every Photobox you run.",
    },
    nav: { look: "Booth look", features: "What it does", frames: "Frames", faq: "Questions", signIn: "Sign in", language: "Language" },
    hero: {
      sheet: "Sheet 01 · For photobox businesses",
      title: "The back office behind your photobox booths.",
      body: "License each booth, see whether its camera and printer are working, hear about a failed print straight away, check QRIS payments, and set the frames and screens your guests see. It works with the Photobox app for Windows.",
      cta: "Sign in",
      ctaSecondary: "Try the booth look below",
      specs: ["Photobox app for Windows", "Canon camera, DNP printer", "QRIS through Midtrans", "Keeps working 24 h offline"],
      sheetLabel: "Contact sheet",
      example: "Example",
      boothCaption: "Start screen. The look changes every few seconds.",
      stripCaptions: ["Christmas strip", "Wedding gold strip"],
    },
    facts: {
      title: "Numbers worth knowing",
      rows: [
        { value: "< 1 min", label: "to switch a booth off from anywhere" },
        { value: "3 min", label: "of silence before a booth is marked offline" },
        { value: "24 h", label: "a booth keeps working without internet" },
        { value: "30+ / 16", label: "frame templates / booth looks to start from" },
      ],
    },
    look: {
      sheet: "Sheet 02 · Booth look",
      title: "Change what the booth screens look like.",
      body: "Pick one of 16 looks, type a name and a line of text, and click through the four screens a guest sees. This is the same preview partners use in the editor.",
    },
    features: {
      sheet: "Sheet 03 · What it does",
      title: "What the website handles for you.",
      body: "Whatever a booth reports ends up here: its licence, its health, its problems and its money.",
      colItem: "Item",
      colWhat: "What you get",
      items: [
        { title: "Live monitoring", body: "Camera, printer, paper left, disk space and app version for each booth, with a 24-hour availability strip and a history." },
        { title: "Notifications", body: "Failed photos and prints, app crashes, low paper and full disks. A problem that repeats is grouped into one message." },
        { title: "Licence keys", body: "Lifetime or valid until a date. Switch a booth off from anywhere, or move its key to a new PC." },
        { title: "QRIS revenue", body: "Every Midtrans payment per booth and per day: paid, expired and refunded. Export a CSV for your accountant." },
        { title: "Frame designer", body: "Text, icons, shapes, your own pictures, filters and undo, right in the browser. Drafts are saved online; download a PNG when done." },
        { title: "Team and businesses", body: "Owner, Admin, Operator and Viewer roles. One account can run several businesses, each with its own booths." },
      ],
      example: "Example",
      board: {
        title: "Booth board",
        rows: [
          ["Grand Mall", "Online", "ok", "212 prints left"],
          ["Campus", "Paper low", "warn", "18 prints left"],
          ["Kota Tua", "Offline", "bad", "since 14:02"],
        ],
      },
      log: {
        title: "Notification log",
        rows: [
          ["14:02", "bad", "Print failed ×3 · Kota Tua"],
          ["13:47", "warn", "Paper low, 18 left · Campus"],
          ["13:10", "ok", "Printer working again · Grand Mall"],
        ],
      },
      licence: { title: "Licence", key: "S2S-TT44J-Q8V9A-····", state: "Active", until: "Lifetime" },
      receipt: {
        title: "QRIS · day total",
        colBooth: "Booth",
        colPaid: "Paid",
        colAmount: "Amount",
        rows: [
          ["Grand Mall", "38", "Rp 1.330.000"],
          ["Campus", "22", "Rp 770.000"],
          ["Kota Tua", "9", "Rp 315.000"],
        ],
        expired: "Expired QR codes",
        refunded: "Refunded",
        total: "Total paid",
        totalPaid: "69",
        totalAmount: "Rp 2.415.000",
        foot: "Export as CSV",
      },
    },
    frames: {
      sheet: "Sheet 04 · Frames",
      title: "30+ frame templates. Change the words and print.",
      body: "Wedding, birthday, Christmas, Lebaran, Imlek, 17 Agustus, graduation, office events and more. Each template fits every collage layout. Give a frame start and end dates, or attach it to an event, and the booths switch to it on their own.",
    },
    journey: {
      sheet: "Sheet 05 · At the booth",
      title: "What a guest does at the booth.",
      body: "Five steps, from the first tap to a printed strip.",
      steps: [
        { title: "Tap to start", body: "Your logo, colours and words are on the first screen." },
        { title: "Pick a frame", body: "Strips or postcards, grouped by theme such as Wedding or Christmas." },
        { title: "Pay with QRIS", body: "A Midtrans QR code for the chosen package. Vouchers also work." },
        { title: "Take the photos", body: "Countdown, photo, retake if needed. If the camera fails, you get a notification." },
        { title: "Print", body: "The print comes out in seconds, and a copy goes to the guest by email." },
      ],
    },
    how: {
      sheet: "Sheet 06 · Getting started",
      title: "How to start.",
      formTitle: "Start-up order",
      formNote: "Four steps, done once per business.",
      steps: [
        { title: "Get an account", body: "MemoriAbadi sets up your business. You invite your team as Admin, Operator or Viewer." },
        { title: "Activate each booth", body: "Type the licence key into the Photobox app once. The booth then shows on your monitoring page." },
        { title: "Set it up", body: "Choose a booth look, upload or design your frames, and connect your Midtrans account." },
        { title: "Run it", body: "Watch the booths, act on notifications, and check revenue, prints and the most used frames." },
      ],
    },
    faq: {
      sheet: "Sheet 07 · Questions",
      title: "Questions partners ask.",
      items: [
        {
          q: "What happens when the internet drops at the venue?",
          a: "The booth keeps taking photos and printing for 24 hours on its signed offline lease. Logs, frames and the booth look are stored on the PC and are sent once the connection is back.",
        },
        {
          q: "Which hardware does it work with?",
          a: "The Photobox app runs on Windows with a Canon camera (through digiCamControl) and a DNP photo printer, for 2×6 strips and 4×6 postcards, cut or uncut.",
        },
        {
          q: "How do guests pay, and where does the money go?",
          a: "Guests scan a QRIS code made by Midtrans. Each business can use its own Midtrans account, so the money goes straight to you, or the central MemoriAbadi account. Every payment is listed per booth and per day.",
        },
        {
          q: "Can each booth look different?",
          a: "Yes. Set one look for the whole business, then give a single booth its own look when needed, for example a wedding booth. Frames can be shown on all booths or only on chosen ones.",
        },
        { q: "Can I switch a booth off remotely?", a: "Yes. Switching a licence off stops new sessions on that booth within about a minute. A guest who has already paid can finish their session." },
        {
          q: "Do I need a designer for frames?",
          a: "No. Start from one of 30+ templates and change the words and colours, or build your own with text, icons, shapes and pictures in the browser. You can also upload a finished PNG.",
        },
      ],
    },
    cta: {
      title: "Already a partner?",
      body: "Sign in to activate booths, change the booth look and check today's payments.",
      button: "Sign in",
      note: "New partners get their account from the MemoriAbadi team.",
    },
    footer: "MemoriAbadi Cloud · back office for the Photobox app",
    demo: {
      pickLook: "Look",
      yourName: "Name on screen",
      yourWords: "Line of text",
      screensLabel: "Screen",
      defaultName: "Rina & Budi",
      defaultWords: "Smile, it's your day",
      points: [
        "Colours are checked for contrast, so guests can always read the screen",
        "13 free fonts, your logo and a background picture",
        "One look for every booth, or a different one for a wedding booth",
        "Booths change look between guests, never in the middle of a session",
      ],
      screens: { start: "Start", frame: "Choose frame", countdown: "Countdown", done: "Thank you" },
      note: "Live preview from the editor. Nothing here is saved.",
      all: "All",
      shown: "shown",
      categories: {},
      booth: { thankYou: "Thank you!", thankYouSubtitle: "Please take your photos", backToHome: "Back to start" },
      brandFallback: "Your Studio",
    },
  },

  id: {
    meta: {
      title: "MemoriAbadi Cloud · dapur di balik booth photobox Anda",
      description: "Lisensi, status booth langsung, notifikasi, pendapatan QRIS, frame, dan tampilan booth untuk setiap Photobox yang Anda jalankan.",
    },
    nav: { look: "Tampilan booth", features: "Fungsinya", frames: "Frame", faq: "Pertanyaan", signIn: "Masuk", language: "Bahasa" },
    hero: {
      sheet: "Lembar 01 · Untuk bisnis photobox",
      title: "Dapur di balik booth photobox Anda.",
      body: "Beri lisensi tiap booth, cek apakah kamera dan printernya jalan, langsung tahu kalau ada cetakan gagal, lihat pembayaran QRIS, dan atur frame serta layar yang dilihat tamu. Dipakai bersama aplikasi Photobox untuk Windows.",
      cta: "Masuk",
      ctaSecondary: "Coba tampilan booth di bawah",
      specs: ["Aplikasi Photobox untuk Windows", "Kamera Canon, printer DNP", "QRIS lewat Midtrans", "Tetap jalan 24 jam tanpa internet"],
      sheetLabel: "Lembar kontak",
      example: "Contoh",
      boothCaption: "Layar awal. Tampilannya berganti tiap beberapa detik.",
      stripCaptions: ["Strip Natal", "Strip Wedding gold"],
    },
    facts: {
      title: "Angka yang perlu Anda tahu",
      rows: [
        { value: "< 1 mnt", label: "untuk mematikan booth dari mana saja" },
        { value: "3 mnt", label: "tanpa kabar sebelum booth ditandai offline" },
        { value: "24 jam", label: "booth tetap jalan tanpa internet" },
        { value: "30+ / 16", label: "template frame / tampilan booth siap pakai" },
      ],
    },
    look: {
      sheet: "Lembar 02 · Tampilan booth",
      title: "Ubah tampilan layar booth.",
      body: "Pilih salah satu dari 16 tampilan, ketik nama dan satu kalimat, lalu klik empat layar yang dilihat tamu. Ini preview yang sama dengan yang dipakai partner di editor.",
    },
    features: {
      sheet: "Lembar 03 · Fungsinya",
      title: "Yang diurus website ini untuk Anda.",
      body: "Apa pun yang dilaporkan booth masuk ke sini: lisensinya, kondisinya, masalahnya, dan uangnya.",
      colItem: "Bagian",
      colWhat: "Yang Anda dapat",
      items: [
        { title: "Pemantauan langsung", body: "Kamera, printer, sisa kertas, ruang disk, dan versi aplikasi tiap booth, dengan status 24 jam terakhir dan riwayatnya." },
        { title: "Notifikasi", body: "Foto atau cetak gagal, aplikasi crash, kertas menipis, dan disk penuh. Masalah yang berulang digabung jadi satu pesan." },
        { title: "Kunci lisensi", body: "Berlaku selamanya atau sampai tanggal tertentu. Matikan booth dari mana saja, atau pindahkan kuncinya ke PC baru." },
        { title: "Pendapatan QRIS", body: "Setiap pembayaran Midtrans per booth dan per hari: lunas, kedaluwarsa, dan refund. Ekspor CSV untuk akuntan Anda." },
        { title: "Desain frame", body: "Teks, ikon, bentuk, gambar sendiri, filter, dan undo, langsung di browser. Draft tersimpan online, lalu download PNG kalau sudah jadi." },
        { title: "Tim dan bisnis", body: "Peran Owner, Admin, Operator, dan Viewer. Satu akun bisa mengelola beberapa bisnis, masing-masing dengan booth sendiri." },
      ],
      example: "Contoh",
      board: {
        title: "Papan booth",
        rows: [
          ["Grand Mall", "Online", "ok", "sisa 212 cetak"],
          ["Campus", "Kertas menipis", "warn", "sisa 18 cetak"],
          ["Kota Tua", "Offline", "bad", "sejak 14:02"],
        ],
      },
      log: {
        title: "Catatan notifikasi",
        rows: [
          ["14:02", "bad", "Cetak gagal ×3 · Kota Tua"],
          ["13:47", "warn", "Kertas menipis, sisa 18 · Campus"],
          ["13:10", "ok", "Printer jalan lagi · Grand Mall"],
        ],
      },
      licence: { title: "Lisensi", key: "S2S-TT44J-Q8V9A-····", state: "Aktif", until: "Selamanya" },
      receipt: {
        title: "QRIS · total hari ini",
        colBooth: "Booth",
        colPaid: "Lunas",
        colAmount: "Jumlah",
        rows: [
          ["Grand Mall", "38", "Rp 1.330.000"],
          ["Campus", "22", "Rp 770.000"],
          ["Kota Tua", "9", "Rp 315.000"],
        ],
        expired: "QR kedaluwarsa",
        refunded: "Refund",
        total: "Total lunas",
        totalPaid: "69",
        totalAmount: "Rp 2.415.000",
        foot: "Ekspor ke CSV",
      },
    },
    frames: {
      sheet: "Lembar 04 · Frame",
      title: "30+ template frame. Ganti tulisannya, lalu cetak.",
      body: "Pernikahan, ulang tahun, Natal, Lebaran, Imlek, 17 Agustus, wisuda, acara kantor, dan lainnya. Setiap template cocok untuk semua bentuk kolase. Beri frame tanggal mulai dan selesai, atau pasang di sebuah event, maka booth berganti sendiri.",
    },
    journey: {
      sheet: "Lembar 05 · Di booth",
      title: "Yang dilakukan tamu di booth.",
      body: "Lima langkah, dari sentuhan pertama sampai strip foto tercetak.",
      steps: [
        { title: "Sentuh untuk mulai", body: "Logo, warna, dan tulisan Anda ada di layar pertama." },
        { title: "Pilih frame", body: "Strip atau postcard, dikelompokkan per tema seperti Pernikahan atau Natal." },
        { title: "Bayar pakai QRIS", body: "QR code Midtrans untuk paket yang dipilih. Voucher juga bisa dipakai." },
        { title: "Foto", body: "Hitung mundur, foto, ulangi kalau perlu. Kalau kamera bermasalah, Anda dapat notifikasi." },
        { title: "Cetak", body: "Foto tercetak dalam hitungan detik, dan salinannya dikirim ke email tamu." },
      ],
    },
    how: {
      sheet: "Lembar 06 · Cara mulai",
      title: "Cara mulai.",
      formTitle: "Daftar persiapan",
      formNote: "Empat langkah, cukup sekali untuk tiap bisnis.",
      steps: [
        { title: "Dapatkan akun", body: "MemoriAbadi menyiapkan bisnis Anda. Lalu Anda undang tim sebagai Admin, Operator, atau Viewer." },
        { title: "Aktifkan tiap booth", body: "Masukkan kunci lisensi ke aplikasi Photobox sekali saja. Setelah itu booth muncul di halaman pemantauan." },
        { title: "Atur", body: "Pilih tampilan booth, upload atau desain frame, dan hubungkan akun Midtrans Anda." },
        { title: "Jalankan", body: "Pantau booth, tanggapi notifikasi, dan lihat pendapatan, jumlah cetak, dan frame yang paling sering dipakai." },
      ],
    },
    faq: {
      sheet: "Lembar 07 · Pertanyaan",
      title: "Yang sering ditanyakan partner.",
      items: [
        {
          q: "Bagaimana kalau internet di lokasi putus?",
          a: "Booth tetap bisa foto dan mencetak selama 24 jam dengan lisensi offline yang sudah ditandatangani. Log, frame, dan tampilan booth disimpan di PC dan dikirim lagi saat koneksi kembali.",
        },
        {
          q: "Hardware apa yang didukung?",
          a: "Aplikasi Photobox berjalan di Windows dengan kamera Canon (lewat digiCamControl) dan printer foto DNP, untuk strip 2×6 dan postcard 4×6, dipotong atau tidak.",
        },
        {
          q: "Bagaimana tamu membayar, dan uangnya masuk ke mana?",
          a: "Tamu scan kode QRIS dari Midtrans. Setiap bisnis bisa memakai akun Midtrans sendiri, jadi uang langsung masuk ke Anda, atau memakai akun pusat MemoriAbadi. Setiap pembayaran tercatat per booth dan per hari.",
        },
        {
          q: "Apakah tiap booth bisa punya tampilan berbeda?",
          a: "Bisa. Atur satu tampilan untuk seluruh bisnis, lalu beri booth tertentu tampilan sendiri kalau perlu, misalnya booth pernikahan. Frame juga bisa tampil di semua booth atau hanya di booth tertentu.",
        },
        {
          q: "Apakah booth bisa dimatikan dari jauh?",
          a: "Bisa. Kalau lisensi dimatikan, booth berhenti menerima sesi baru dalam sekitar satu menit. Tamu yang sudah bayar tetap bisa menyelesaikan sesinya.",
        },
        {
          q: "Apakah saya perlu desainer untuk membuat frame?",
          a: "Tidak. Mulai dari salah satu dari 30+ template, ganti tulisan dan warnanya, atau buat sendiri dengan teks, ikon, bentuk, dan gambar di browser. Anda juga bisa upload PNG yang sudah jadi.",
        },
      ],
    },
    cta: {
      title: "Sudah jadi partner?",
      body: "Masuk untuk mengaktifkan booth, mengubah tampilan booth, dan melihat pembayaran hari ini.",
      button: "Masuk",
      note: "Partner baru mendapat akun dari tim MemoriAbadi.",
    },
    footer: "MemoriAbadi Cloud · dapur untuk aplikasi Photobox",
    demo: {
      pickLook: "Tampilan",
      yourName: "Nama di layar",
      yourWords: "Satu kalimat",
      screensLabel: "Layar",
      defaultName: "Rina & Budi",
      defaultWords: "Senyum dulu, ya",
      points: [
        "Kontras warna dicek, jadi tamu selalu bisa membaca layar",
        "13 font gratis, logo Anda, dan gambar latar",
        "Satu tampilan untuk semua booth, atau tampilan lain untuk booth pernikahan",
        "Booth berganti tampilan di antara tamu, tidak pernah di tengah sesi",
      ],
      screens: { start: "Mulai", frame: "Pilih frame", countdown: "Hitung mundur", done: "Terima kasih" },
      note: "Preview langsung dari editor. Tidak ada yang disimpan.",
      all: "Semua",
      shown: "ditampilkan",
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
        attractTitle: "Ayo bergaya!",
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
