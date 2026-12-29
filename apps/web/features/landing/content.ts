/**
 * Words of the public home page in English (/) and Indonesian (/id).
 * The two must have the same shape; TypeScript checks that through `LandingText`.
 */

export type Lang = "en" | "id";

export const LANG_PATH: Record<Lang, string> = { en: "/", id: "/id" };

export type LandingText = {
  meta: { title: string; description: string };
  nav: { look: string; work: string; guests: string; faq: string; signIn: string; language: string };
  /** The headline is set as four lines around the collage; lines 2 and 4 are orange. Keep line 2 short: it touches the figure. */
  hero: { lines: [string, string, string, string]; body: string; cta: string; figureAlt: string; postcardAlt: string };
  look: { title: string; body: string; pickLook: string; yourName: string; yourWords: string; defaultName: string; defaultWords: string };
  work: { title: string; items: Array<{ title: string; body: string }> };
  frames: { title: string; body: string; all: string; categories: Record<string, string> };
  guests: { title: string; steps: [string, string, string, string, string] };
  faq: { title: string; items: Array<{ q: string; a: string }> };
  cta: { title: string; body: string; button: string };
  footer: string;
  /** Words on the booth screen in the demo (the booth's own text when empty). */
  booth: Partial<Record<"brandName" | "attractTitle" | "attractSubtitle" | "attractCta" | "frameTitle" | "smile" | "printing" | "thankYou" | "thankYouSubtitle" | "backToHome", string>>;
  brandFallback: string;
};

export const LANDING_TEXT: Record<Lang, LandingText> = {
  en: {
    meta: {
      title: "MemoriAbadi Cloud: every photobox in view from one screen",
      description: "See your booths, alerts and QRIS payments, and design the frames and screens your guests see.",
    },
    nav: { look: "Booth look", work: "What you can do", guests: "For guests", faq: "Questions", signIn: "Sign in", language: "Language" },
    hero: {
      lines: ["Every booth", "in view", "from one", "screen"],
      body: "See which booth is out of paper, which print failed and what QRIS brought in today, for every photobox you run.",
      cta: "Sign in",
      figureAlt: "Paper collage: a figure in a cream jacket with a photobox for a head, holding a bouquet of flowers and printed photo strips. The screen says Strike a pose.",
      postcardAlt: "A printed postcard of three laughing friends, captioned Greetings from the booth",
    },
    look: {
      title: "Your booth, dressed in your colours",
      body: "Choose colours, fonts, a logo and the words on screen. The booth changes the next time it is waiting for a guest.",
      pickLook: "Try a look",
      yourName: "Name on screen",
      yourWords: "Words on screen",
      defaultName: "Rina & Budi",
      defaultWords: "Strike a pose",
    },
    work: {
      title: "Run the booth without standing next to it",
      items: [
        { title: "Know what broke", body: "A failed print, a camera that stopped answering, paper running low. A booth that goes silent is marked offline after three minutes." },
        { title: "Draw the frames", body: "Start from a template, add your own pictures, and let the Christmas frame appear and disappear on its own dates." },
        { title: "Set up an event", body: "For one wedding, one booth shows only that couple’s frames and colours. When it ends, everything goes back." },
        { title: "Count the money", body: "Every QRIS payment by booth and by day, with a file your accountant can open." },
      ],
    },
    frames: { title: "Frames for the day it is", body: "More than 30 templates to change and print. Pick an occasion.", all: "All", categories: {} },
    guests: { title: "Meanwhile, at the booth", steps: ["Pick a frame", "Pay with QRIS", "Pose", "Take the print", "Get the soft copy"] },
    faq: {
      title: "Questions partners ask",
      items: [
        {
          q: "How do I start?",
          a: "The MemoriAbadi team sets up your account and gives you a license key for each booth. Type the key into the Photobox app once, choose a booth look and frames, and connect your Midtrans account.",
        },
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
        { q: "Can I switch a booth off remotely?", a: "Yes. Switching a license off stops new sessions on that booth within about a minute. A guest who has already paid can finish their session." },
        {
          q: "Do I need a designer for frames?",
          a: "No. Start from one of 30+ templates and change the words and colours, or build your own with text, icons, shapes and pictures in the browser. You can also upload a finished PNG.",
        },
      ],
    },
    cta: { title: "Your booths are waiting", body: "New partners get their account from the MemoriAbadi team.", button: "Sign in" },
    footer: "The back office for the Photobox app",
    booth: {},
    brandFallback: "Your Studio",
  },

  id: {
    meta: {
      title: "MemoriAbadi Cloud: semua photobox tampak dari satu layar",
      description: "Lihat booth, notifikasi, dan pembayaran QRIS, lalu desain frame dan layar yang dilihat tamu Anda.",
    },
    nav: { look: "Tampilan booth", work: "Yang bisa dilakukan", guests: "Untuk tamu", faq: "Pertanyaan", signIn: "Masuk", language: "Bahasa" },
    hero: {
      lines: ["Semua booth", "tampak", "dari satu", "layar"],
      body: "Lihat booth mana yang kehabisan kertas, cetakan mana yang gagal, dan berapa QRIS hari ini, untuk semua photobox Anda.",
      cta: "Masuk",
      figureAlt: "Kolase kertas: sosok berjaket krem dengan kepala photobox, memegang buket bunga dan strip foto. Layarnya bertuliskan Strike a pose.",
      postcardAlt: "Kartu pos bergambar tiga teman yang tertawa, bertuliskan Greetings from the booth",
    },
    look: {
      title: "Booth Anda, dengan warna Anda",
      body: "Pilih warna, font, logo, dan tulisan di layar. Booth berganti tampilan saat sedang menunggu tamu berikutnya.",
      pickLook: "Coba tampilan",
      yourName: "Nama di layar",
      yourWords: "Tulisan di layar",
      defaultName: "Rina & Budi",
      defaultWords: "Ayo bergaya",
    },
    work: {
      title: "Jalankan booth tanpa berdiri di sampingnya",
      items: [
        { title: "Tahu apa yang rusak", body: "Cetakan gagal, kamera tidak merespons, kertas hampir habis. Booth yang diam ditandai offline setelah tiga menit." },
        { title: "Buat framenya", body: "Mulai dari template, tambahkan gambar sendiri, dan biarkan frame Natal muncul dan hilang sesuai tanggalnya." },
        { title: "Siapkan acara", body: "Untuk satu pernikahan, satu booth hanya menampilkan frame dan warna pasangan itu. Setelah selesai, semuanya kembali." },
        { title: "Hitung uangnya", body: "Setiap pembayaran QRIS per booth dan per hari, lengkap dengan file untuk akuntan Anda." },
      ],
    },
    frames: {
      title: "Frame untuk setiap momen",
      body: "Lebih dari 30 template yang tinggal diubah lalu dicetak. Pilih acaranya.",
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
    },
    guests: { title: "Sementara itu, di booth", steps: ["Pilih frame", "Bayar pakai QRIS", "Bergaya", "Ambil cetakan", "Terima soft copy"] },
    faq: {
      title: "Yang sering ditanyakan partner",
      items: [
        {
          q: "Bagaimana cara mulainya?",
          a: "Tim MemoriAbadi menyiapkan akun dan memberi satu kunci lisensi untuk tiap booth. Masukkan kuncinya sekali ke aplikasi Photobox, pilih tampilan booth dan frame, lalu hubungkan akun Midtrans Anda.",
        },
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
    cta: { title: "Booth Anda sudah menunggu", body: "Partner baru mendapat akun dari tim MemoriAbadi.", button: "Masuk" },
    footer: "Dapur untuk aplikasi Photobox",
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
};
