/**
 * Words of the public home page in English (/) and Indonesian (/id).
 * The two must have the same shape; TypeScript checks that through `LandingText`.
 */

import type { LeadBooths, LeadField } from "@/lib/partner-lead";

export type Lang = "en" | "id";

export const LANG_PATH: Record<Lang, string> = { en: "/", id: "/id" };

/** What happens in the booth, in the order the owner's list shows it. {n} is a photo number, {look} a look name. */
export type BoothEvent = "start" | "photo" | "paid" | "print" | "saved" | "look" | "off" | "on";

export type LandingText = {
  meta: { title: string; description: string };
  nav: { booth: string; owner: string; frames: string; faq: string; partner: string; signIn: string; language: string };
  hero: { title: string; body: string; who: string; join: string };
  play: {
    camera: string; pick: string; models: string; privacy: string;
    asking: string; photoOf: string; getReady: string; cancel: string;
    printing: string; done: string; changeFrame: string; save: string; saving: string; again: string;
    chute: string; stripAlt: string; offTitle: string; offBody: string; switchOn: string;
    noCamera: string; blocked: string; badPhoto: string; saveFailed: string;
  };
  owner: {
    title: string; body: string; panel: string; nothing: string; goPress: string;
    /** {amount}, {n} */
    oneSession: string; sessions: string; running: string; isOff: string; example: string;
    events: Record<BoothEvent, string>; list: string;
    controls: string; look: string; name: string; defaultName: string; turnOff: string; turnOn: string; offHint: string;
  };
  frames: { title: string; titleOwn: string; body: string; bodyOwn: string; all: string; categories: Record<string, string>; close: string; use: string; open: string };
  saturday: { title: string; body: string; items: Array<{ time: string; text: string }> };
  faq: { title: string; items: Array<{ q: string; a: string }> };
  partner: {
    title: string; body: string; trial: string;
    name: string; business: string; phone: string; email: string; city: string; booths: string;
    boothOptions: Record<LeadBooths, string>;
    note: string; notePlaceholder: string; send: string; sending: string; privacy: string;
    sentTitle: string; sentBody: string;
    errors: Record<LeadField | "busy" | "failed", string>;
  };
  cta: { title: string; button: string };
  footer: string;
  /** Words on the booth screen (the booth's own text when empty). */
  booth: Partial<Record<"brandName" | "attractTitle" | "attractSubtitle" | "attractCta" | "frameTitle" | "smile" | "printing" | "thankYou" | "thankYouSubtitle" | "backToHome", string>>;
  brandFallback: string;
};

export const LANDING_TEXT: Record<Lang, LandingText> = {
  en: {
    meta: {
      title: "MemoriAbadi Cloud: try the photobooth, then run one",
      description: "Take three photos on this page and keep the strip. Then see what the booth’s owner sees: payments, prints and problems, from anywhere.",
    },
    nav: { booth: "The booth", owner: "Owner’s side", frames: "Frames", faq: "Questions", partner: "Get a booth", signIn: "Sign in", language: "Language" },
    hero: {
      title: "This page is\u00a0a photobooth.",
      body: "Press the button. Three photos, one strip, yours to keep. Then scroll down to see what the booth’s owner just saw.",
      who: "MemoriAbadi is what photobox owners use to run their booths.",
      join: "Want it for yours?",
    },
    play: {
      camera: "Start with my camera", pick: "Pick photos", models: "No camera? Use ours", privacy: "Your photos stay in this browser. They are never sent to us.",
      asking: "Waiting for the camera. Your browser may ask you first.", photoOf: "Photo {n} of 3", getReady: "Get ready", cancel: "Stop",
      printing: "Printing. Don’t pull it yet.", done: "Take it, it’s yours.", changeFrame: "Try another frame", save: "Save the strip", saving: "Saving…", again: "Go again",
      chute: "Your strip drops here", stripAlt: "Your photo strip in the frame {frame}", offTitle: "This booth is switched off", offBody: "You did that, further down the page.", switchOn: "Switch it back on",
      noCamera: "We can’t find a camera here. Pick photos instead, or use ours.",
      blocked: "The browser blocked the camera. Allow it next to the web address, or pick photos instead.",
      badPhoto: "That file wouldn’t open. Try a JPG or PNG.", saveFailed: "The strip couldn’t be saved. Try again, or take a screenshot.",
    },
    owner: {
      title: "You were the guest. This is the owner.",
      body: "They can be at home while this happens. Everything you did up there is already on their list, and they can change your booth from here. Try it.",
      panel: "Today", nothing: "Nobody has used the booth yet.", goPress: "Go press the button",
      oneSession: "{amount} from one session.", sessions: "{amount} from {n} sessions.", running: "The booth is running.", isOff: "The booth is off.", example: "Pretend money, at Rp 35.000 a strip.",
      events: { start: "A guest pressed start", photo: "Photo {n} taken", paid: "QRIS payment received, Rp 35.000", print: "Strip printed", saved: "Guest saved a soft copy", look: "Booth look changed to {look}", off: "Booth switched off", on: "Booth switched on" },
      list: "What happened in the booth",
      controls: "Change the booth", look: "Look", name: "Name on the booth", defaultName: "Rina & Budi", turnOff: "Switch the booth off", turnOn: "Switch the booth on",
      offHint: "A real booth stops taking new guests within about a minute. Someone who already paid can still finish.",
    },
    frames: {
      title: "More than 30 frames, ready to print", titleOwn: "That’s you, in every strip we have",
      body: "Use the booth first and your own face shows up in all of them. Owners change the words and colours, or draw their own.",
      bodyOwn: "Pick one you like better and save it too. Owners change the words and colours, or draw their own.",
      all: "All", categories: {}, close: "Close", use: "Put it in the booth", open: "See {frame} bigger",
    },
    saturday: {
      title: "A Saturday with three booths",
      body: "An example of a normal busy day, and what you would get from us.",
      items: [
        { time: "10:00", text: "The wedding starts. The hall booth switches to Rina and Budi’s frames and colours on its own." },
        { time: "13:20", text: "The mall booth has 20 prints left. You get a note before the paper runs out, not after." },
        { time: "16:45", text: "The campus booth goes quiet. Three minutes later it says offline on your screen, so you call the crew." },
        { time: "18:10", text: "A print fails. You see which booth, which guest session, and what the printer said." },
        { time: "22:00", text: "The wedding ends and the hall booth goes back to normal. You download the day’s payments for your accountant." },
      ],
    },
    faq: {
      title: "Things owners ask us",
      items: [
        {
          q: "How do I start?",
          a: "Fill in the form below and we’ll message you on WhatsApp. The MemoriAbadi team then sets up your account and gives you a license key for each booth. Type the key into the Photobox app once, choose a booth look and frames, and connect your Midtrans account.",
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
    partner: {
      title: "Put this in your own booth",
      body: "Tell us a little about your business. Someone from our team reads it and messages you on WhatsApp to talk about the booth, the price and the setup.",
      trial: "You can ask to try it on one booth for free first.",
      name: "Your name", business: "Business name", phone: "WhatsApp number", email: "Email", city: "City", booths: "Booths you have now",
      boothOptions: { "0": "None yet", "1": "One", "2-4": "Two to four", "5+": "Five or more" },
      note: "Anything else? (optional)", notePlaceholder: "Which camera and printer you have, or an event date",
      send: "Ask for an account", sending: "Sending…", privacy: "We only use this to contact you about MemoriAbadi.",
      sentTitle: "Got it, {name}.", sentBody: "We’ll message you on WhatsApp at +{phone}. If that number is wrong, reload the page and send it again.",
      errors: {
        name: "Write your name.", business: "Write your business name.", phone: "That doesn’t look like a phone number. Example: 0812 3456 7890.",
        email: "That doesn’t look like an email address.", city: "Write your city.", booths: "Choose how many booths you have.", note: "Keep the note under 1,000 characters.",
        busy: "Too many tries from your connection. Wait ten minutes, then send it again.", failed: "It didn’t send. What you typed is still here, so try again.",
      },
    },
    cta: { title: "Already have an account?", button: "Sign in" },
    footer: "For people who own photoboxes",
    booth: {},
    brandFallback: "Your Studio",
  },

  id: {
    meta: {
      title: "MemoriAbadi Cloud: coba photobooth-nya, lalu kelola punya sendiri",
      description: "Ambil tiga foto di halaman ini dan simpan stripnya. Lalu lihat apa yang dilihat pemilik booth: pembayaran, cetakan, dan masalah, dari mana saja.",
    },
    nav: { booth: "Booth", owner: "Sisi pemilik", frames: "Frame", faq: "Pertanyaan", partner: "Jadi partner", signIn: "Masuk", language: "Bahasa" },
    hero: {
      title: "Halaman ini photobooth.",
      body: "Pencet tombolnya. Tiga foto, satu strip, boleh dibawa pulang. Habis itu scroll ke bawah dan lihat apa yang barusan dilihat pemilik booth.",
      who: "MemoriAbadi dipakai pemilik photobox untuk mengelola booth mereka.",
      join: "Mau pakai juga?",
    },
    play: {
      camera: "Mulai pakai kamera saya", pick: "Pilih foto", models: "Tidak ada kamera? Pakai foto kami", privacy: "Foto tetap di browser ini. Tidak pernah dikirim ke kami.",
      asking: "Menunggu kamera. Browser mungkin minta izin dulu.", photoOf: "Foto {n} dari 3", getReady: "Siap-siap", cancel: "Berhenti",
      printing: "Lagi dicetak. Jangan ditarik dulu.", done: "Ambil, ini punya kamu.", changeFrame: "Coba frame lain", save: "Simpan strip", saving: "Menyimpan…", again: "Foto lagi",
      chute: "Strip kamu keluar di sini", stripAlt: "Strip foto kamu dengan frame {frame}", offTitle: "Booth ini sedang dimatikan", offBody: "Kamu yang mematikannya, di bagian bawah.", switchOn: "Nyalakan lagi",
      noCamera: "Kameranya tidak ketemu. Pilih foto saja, atau pakai foto kami.",
      blocked: "Browser memblokir kamera. Izinkan di sebelah alamat web, atau pilih foto saja.",
      badPhoto: "File itu tidak bisa dibuka. Coba JPG atau PNG.", saveFailed: "Strip gagal disimpan. Coba lagi, atau screenshot saja.",
    },
    owner: {
      title: "Tadi kamu tamunya. Ini pemiliknya.",
      body: "Pemiliknya bisa saja sedang di rumah. Semua yang kamu lakukan di atas sudah masuk ke daftarnya, dan booth-nya bisa diubah dari sini. Coba saja.",
      panel: "Hari ini", nothing: "Belum ada yang pakai booth-nya.", goPress: "Pencet tombolnya dulu",
      oneSession: "{amount} dari satu sesi.", sessions: "{amount} dari {n} sesi.", running: "Booth sedang jalan.", isOff: "Booth sedang mati.", example: "Uang pura-pura, Rp 35.000 per strip.",
      events: { start: "Tamu menekan tombol mulai", photo: "Foto {n} diambil", paid: "Pembayaran QRIS masuk, Rp 35.000", print: "Strip dicetak", saved: "Tamu menyimpan soft copy", look: "Tampilan booth diganti ke {look}", off: "Booth dimatikan", on: "Booth dinyalakan" },
      list: "Yang terjadi di booth",
      controls: "Ubah booth-nya", look: "Tampilan", name: "Nama di booth", defaultName: "Rina & Budi", turnOff: "Matikan booth", turnOn: "Nyalakan booth",
      offHint: "Booth asli berhenti menerima tamu baru dalam sekitar satu menit. Yang sudah bayar tetap bisa menyelesaikan sesinya.",
    },
    frames: {
      title: "Lebih dari 30 frame, tinggal cetak", titleOwn: "Itu kamu, di semua strip kami",
      body: "Pakai booth-nya dulu, nanti wajah kamu muncul di semuanya. Pemilik booth bisa ganti tulisan dan warnanya, atau gambar sendiri.",
      bodyOwn: "Pilih yang lebih kamu suka dan simpan juga. Pemilik booth bisa ganti tulisan dan warnanya, atau gambar sendiri.",
      all: "Semua", categories: {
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
      }, close: "Tutup", use: "Pasang di booth", open: "Lihat {frame} lebih besar",
    },
    saturday: {
      title: "Hari Sabtu dengan tiga booth",
      body: "Contoh hari ramai biasa, dan apa yang Anda terima dari kami.",
      items: [
        { time: "10.00", text: "Acara nikahan mulai. Booth di gedung otomatis ganti ke frame dan warna Rina dan Budi." },
        { time: "13.20", text: "Kertas booth mal tinggal 20 cetakan. Anda dikabari sebelum habis, bukan sesudahnya." },
        { time: "16.45", text: "Booth kampus mendadak diam. Tiga menit kemudian statusnya offline di layar Anda, jadi Anda telepon kru." },
        { time: "18.10", text: "Ada cetakan gagal. Kelihatan booth mana, sesi tamu yang mana, dan apa kata printernya." },
        { time: "22.00", text: "Nikahan selesai, booth gedung kembali seperti biasa. Anda unduh pembayaran hari itu untuk akuntan." },
      ],
    },
    faq: {
      title: "Yang sering ditanya pemilik booth",
      items: [
        {
          q: "Bagaimana cara mulainya?",
          a: "Isi form di bawah, nanti kami hubungi lewat WhatsApp. Tim MemoriAbadi lalu menyiapkan akun dan memberi satu kunci lisensi untuk tiap booth. Masukkan kuncinya sekali ke aplikasi Photobox, pilih tampilan booth dan frame, lalu hubungkan akun Midtrans Anda.",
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
    partner: {
      title: "Pakai ini di booth Anda",
      body: "Ceritakan sedikit tentang bisnis Anda. Tim kami akan membacanya dan menghubungi Anda lewat WhatsApp untuk membahas booth, harga, dan pemasangannya.",
      trial: "Anda bisa minta coba gratis dulu di satu booth.",
      name: "Nama Anda", business: "Nama bisnis", phone: "Nomor WhatsApp", email: "Email", city: "Kota", booths: "Jumlah booth sekarang",
      boothOptions: { "0": "Belum punya", "1": "Satu", "2-4": "Dua sampai empat", "5+": "Lima atau lebih" },
      note: "Ada yang mau ditambahkan? (boleh kosong)", notePlaceholder: "Kamera dan printer yang dipakai, atau tanggal acara",
      send: "Minta akun", sending: "Mengirim…", privacy: "Data ini hanya dipakai untuk menghubungi Anda soal MemoriAbadi.",
      sentTitle: "Sudah kami terima, {name}.", sentBody: "Kami akan menghubungi Anda lewat WhatsApp di +{phone}. Kalau nomornya salah, muat ulang halaman ini dan kirim lagi.",
      errors: {
        name: "Tulis nama Anda.", business: "Tulis nama bisnis Anda.", phone: "Nomornya sepertinya salah. Contoh: 0812 3456 7890.",
        email: "Alamat emailnya sepertinya salah.", city: "Tulis kota Anda.", booths: "Pilih jumlah booth Anda.", note: "Catatannya maksimal 1.000 karakter.",
        busy: "Terlalu banyak percobaan dari koneksi Anda. Tunggu sepuluh menit, lalu kirim lagi.", failed: "Belum terkirim. Isian Anda masih ada, silakan coba lagi.",
      },
    },
    cta: { title: "Sudah punya akun?", button: "Masuk" },
    footer: "Untuk orang yang punya photobox",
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
