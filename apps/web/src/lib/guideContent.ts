import {
  FileText,
  Search,
  Sparkles,
  Download,
  Mic,
  Monitor,
  Shield,
  Keyboard,
  Zap,
  Tag,
  Upload,
  Save,
  Trash2,
  Pin,
  Archive,
  SortAsc,
  Filter,
  Moon,
  Maximize,
  Lock,
  LucideIcon,
  Calendar,
  Briefcase,
  Layers,
  RefreshCw,
  FolderOpen,
} from "lucide-react";
import { securityClaims, SECURITY_LIMIT_TOPICS } from "@/content/securityClaims";

interface Feature {
  title: string;
  description: string;
  howTo: string[];
  shortcut?: string;
  tips?: string[];
  icon: LucideIcon;
}

interface GuideSection {
  id: string;
  title: string;
  icon: LucideIcon;
  description: string;
  features?: Feature[];
}

interface KeyboardShortcut {
  keys: string;
  action: string;
  description: string;
  category: string;
}

interface FAQItem {
  question: string;
  answer: string;
}

interface TipItem {
  title: string;
  description: string;
  icon: LucideIcon;
}

export const quickStartSteps = [
  {
    number: 1,
    title: "Buat Akun atau Login",
    description: "Klik tombol 'Get Started' atau 'Sign In' di halaman utama. Daftar dengan email dan password, gunakan Google Sign-In, atau gunakan magic link via email untuk proses yang lebih cepat dan aman.",
    icon: "👤",
  },
  {
    number: 2,
    title: "Buat Note Pertama",
    description: "Setelah login, tekan tombol 'Buat Note Baru' atau gunakan shortcut Ctrl+M. Anda akan langsung masuk ke editor note yang bersih dan siap digunakan.",
    icon: "📝",
  },
  {
    number: 3,
    title: "Tulis dan Simpan Konten",
    description: "Mulai menulis! Ketik judul di bagian atas dan konten note di area editor. Tidak perlu khawatir tentang menyimpan - semua perubahan tersimpan otomatis dan disinkronkan ke cloud dengan enkripsi.",
    icon: "✍️",
  },
  {
    number: 4,
    title: "Organisasi dengan Label",
    description: "Tambahkan hingga 2 label per note untuk mengelompokkan catatan Anda. Klik icon label di toolbar dan ketik kategori seperti 'kerja', 'pribadi', atau 'urgent'. Label membantu Anda menemukan note terkait dengan cepat.",
    icon: "🏷️",
  },
  {
    number: 5,
    title: "Cari dan Temukan Note",
    description: "Gunakan search box di bagian atas sidebar untuk menemukan note dengan cepat. Ketik kata kunci - hasil muncul secara instant berdasarkan judul dan konten note. Anda juga bisa filter berdasarkan label.",
    icon: "🔍",
  },
  {
    number: 6,
    title: "Eksplorasi Fitur Lanjutan",
    description: "Selamat! Anda sudah menguasai dasar-dasar Satset. Sekarang coba fitur lanjutan seperti AI untuk generate judul otomatis (Ctrl+G), voice recording untuk capture ide cepat (Ctrl+/), dan Obsidian sync. Scroll ke bawah untuk panduan lengkap!",
    icon: "🚀",
  },
];

export const guideSections: GuideSection[] = [
  {
    id: "note-management",
    title: "Manajemen Note",
    icon: FileText,
    description: "Fitur dasar untuk membuat, mengedit, dan mengatur note Anda",
    features: [
      {
        title: "Membuat Note Baru",
        description: "Buat note baru dengan cepat untuk menangkap ide Anda",
        howTo: [
          "Klik tombol 'Buat Note Baru' di sidebar, atau",
          "Tekan keyboard shortcut Ctrl+M",
          "Note baru akan muncul dengan editor kosong siap digunakan",
          "Mulai mengetik langsung - tidak perlu klik save!",
        ],
        shortcut: "Ctrl+M",
        tips: [
          "Gunakan shortcut untuk kecepatan maksimal",
          "Note baru otomatis muncul di bagian atas list",
          "Anda bisa membuat note sebanyak yang Anda mau - tidak ada batasan!",
        ],
        icon: FileText,
      },
      {
        title: "Mengedit Title dan Content",
        description: "Edit note Anda kapan saja dengan auto-save otomatis",
        howTo: [
          "Klik pada note yang ingin diedit dari sidebar",
          "Edit judul di bagian atas editor (field yang lebih besar)",
          "Tulis atau edit konten di area editor utama",
          "Semua perubahan tersimpan otomatis setiap beberapa detik",
          "Lihat status 'Saving...' atau 'Saved' di pojok kanan bawah",
        ],
        tips: [
          "Tidak perlu menekan tombol save - semuanya otomatis!",
          "Auto-save bekerja bahkan saat Anda sedang mengetik",
          "Perubahan langsung disinkronkan ke cloud dengan enkripsi",
        ],
        icon: FileText,
      },
      {
        title: "Pin/Unpin Note",
        description: "Sematkan note penting agar selalu muncul di bagian atas",
        howTo: [
          "Klik icon pin 📌 di toolbar note yang sedang terbuka",
          "Note yang di-pin akan berpindah ke bagian paling atas sidebar",
          "Note yang di-pin tetap di atas meski Anda mengubah urutan sorting",
          "Klik icon pin lagi untuk unpin note",
        ],
        tips: [
          "Gunakan pin untuk note yang sering Anda akses",
          "Cocok untuk to-do list harian atau note project penting",
          "Anda bisa pin lebih dari satu note sekaligus",
        ],
        icon: Pin,
      },
      {
        title: "Menghapus Note",
        description: "Hapus note yang tidak diperlukan lagi",
        howTo: [
          "Buka note yang ingin dihapus",
          "Klik icon trash 🗑️ di toolbar, atau tekan Ctrl+D",
          "Konfirmasi penghapusan di dialog yang muncul",
          "Note akan dihapus permanen dari akun Anda",
        ],
        shortcut: "Ctrl+D",
        tips: [
          "Hati-hati! Penghapusan bersifat permanen",
          "Pastikan Anda sudah export note penting sebagai backup",
          "Gunakan archive daripada delete jika masih ragu",
        ],
        icon: Trash2,
      },
      {
        title: "Archive Note",
        description: "Sembunyikan note yang tidak aktif tanpa menghapusnya",
        howTo: [
          "Archive note melalui menu atau tombol archive",
          "Note yang di-archive tidak muncul di list utama",
          "Anda masih bisa mencari dan membuka archived notes",
          "Unarchive kapan saja untuk mengembalikannya",
        ],
        tips: [
          "Lebih aman daripada delete untuk note lama",
          "Bagus untuk note project yang sudah selesai",
          "Archive notes tetap ter-enkripsi dan aman",
        ],
        icon: Archive,
      },
    ],
  },
  {
    id: "search-organize",
    title: "Pencarian & Organisasi",
    icon: Search,
    description: "Temukan dan organisir note Anda dengan mudah",
    features: [
      {
        title: "Instant Search",
        description: "Cari note berdasarkan judul atau konten secara real-time",
        howTo: [
          "Klik pada search box di bagian atas sidebar",
          "Ketik kata kunci yang ingin dicari",
          "Hasil muncul secara instant saat Anda mengetik",
          "Search bekerja untuk judul dan isi konten note",
          "Hapus text search untuk melihat semua note lagi",
        ],
        tips: [
          "Search sangat cepat - tidak perlu menunggu!",
          "Gunakan kata kunci spesifik untuk hasil lebih akurat",
          "Search juga mencari di dalam konten note, bukan hanya judul",
          "Saat search aktif, semua note dimuat untuk hasil maksimal",
        ],
        icon: Search,
      },
      {
        title: "Smart Labels (Manual)",
        description: "Tambahkan hingga 2 label per note untuk organisasi yang lebih baik",
        howTo: [
          "Klik icon label 🏷️ di toolbar note",
          "Ketik nama label yang diinginkan (maks 20 karakter)",
          "Tekan Enter untuk menambahkan label",
          "Anda bisa menambahkan maksimal 2 label per note",
          "Klik X pada label untuk menghapusnya",
        ],
        tips: [
          "Gunakan label untuk mengelompokkan note berdasarkan topik",
          "Contoh label: 'work', 'personal', 'ideas', 'urgent', dll",
          "Label membantu Anda menemukan note terkait dengan cepat",
          "Maksimal 2 label untuk menjaga fokus dan kesederhanaan",
        ],
        icon: Tag,
      },
      {
        title: "Filter by Label",
        description: "Tampilkan hanya note dengan label tertentu",
        howTo: [
          "Lihat daftar label di bagian filter sidebar",
          "Klik pada label yang ingin difilter",
          "Sidebar akan menampilkan hanya note dengan label tersebut",
          "Klik label lagi atau klik 'Clear Filter' untuk reset",
        ],
        tips: [
          "Berguna saat Anda punya banyak note",
          "Combine dengan search untuk filtering lebih spesifik",
          "Label count menunjukkan berapa note dalam setiap label",
        ],
        icon: Filter,
      },
      {
        title: "Sorting Options",
        description: "Urutkan note sesuai preferensi Anda",
        howTo: [
          "Klik dropdown sort di bagian atas sidebar",
          "Pilih urutan yang diinginkan:",
          "• Newest First - Note terbaru di atas (default)",
          "• Oldest First - Note terlama di atas",
          "• A-Z - Urut alfabetis berdasarkan judul",
          "• Z-A - Urut reverse alfabetis",
          "Note yang di-pin selalu muncul paling atas",
        ],
        tips: [
          "Newest first bagus untuk note aktif",
          "Oldest first bagus untuk review note lama",
          "A-Z bagus untuk note reference yang banyak",
        ],
        icon: SortAsc,
      },
    ],
  },
  {
    id: "ai-features",
    title: "Fitur AI",
    icon: Sparkles,
    description: "Fitur AI untuk meningkatkan produktivitas Anda",
    features: [
      {
        title: "Auto-Generate Title",
        description: "Biarkan AI membuat judul yang relevan dari konten note Anda",
        howTo: [
          "Tulis konten note Anda terlebih dahulu (minimal beberapa kalimat)",
          "Klik icon sparkles ✨ di toolbar atau tekan Ctrl+G",
          "AI akan menganalisis konten Anda (2000 karakter pertama)",
          "Judul yang dihasilkan akan otomatis muncul di field title",
          "Edit judul jika perlu - Anda tetap punya kontrol penuh",
        ],
        shortcut: "Ctrl+G",
        tips: [
          "Tulis setidaknya 2-3 kalimat untuk hasil terbaik",
          "AI menggunakan 2000 karakter pertama sebagai konteks",
          "Jika konten terlalu pendek, akan muncul 'Untitled Note'",
          "Fitur ini menggunakan AI model terkini untuk hasil optimal",
        ],
        icon: Sparkles,
      },
      {
        title: "Auto-Generate Labels",
        description: "AI akan menyarankan 2 label relevan berdasarkan konten",
        howTo: [
          "Pastikan note Anda sudah memiliki konten",
          "Klik icon label dengan sparkles atau tekan Ctrl+L",
          "AI akan menganalisis konten dan menghasilkan 2 label",
          "Label akan otomatis ditambahkan ke note Anda",
          "Anda bisa menghapus dan menggantinya secara manual jika perlu",
        ],
        shortcut: "Ctrl+L",
        tips: [
          "AI mencoba memahami topik utama dari note Anda",
          "Hasil lebih baik dengan konten yang lebih panjang",
          "Jika AI tidak tersedia, sistem akan ekstrak keyword otomatis",
          "Label yang dihasilkan tetap bisa diedit manual",
        ],
        icon: Sparkles,
      },
    ],
  },
  {
    id: "import-export",
    title: "Import/Export",
    icon: Download,
    description: "Backup dan transfer note Anda",
    features: [
      {
        title: "Import dari File",
        description: "Import konten dari file .txt ke note Anda",
        howTo: [
          "Klik icon upload ⬆️ di toolbar atau tekan Ctrl+I",
          "Pilih file .txt dari komputer Anda, atau",
          "Drag-and-drop file .txt langsung ke area editor",
          "Konten file akan digabungkan ke note yang sedang aktif",
          "Anda bisa edit hasil import sesuai kebutuhan",
        ],
        shortcut: "Ctrl+I",
        tips: [
          "Hanya file .txt yang didukung saat ini",
          "Konten akan ditambahkan ke note yang sedang terbuka",
          "Berguna untuk migrasi dari app note-taking lain",
          "Drag-and-drop lebih cepat daripada klik button",
        ],
        icon: Upload,
      },
      {
        title: "Export Single Note",
        description: "Download note individual sebagai file .txt",
        howTo: [
          "Buka note yang ingin di-export",
          "Klik icon download ⬇️ di toolbar atau tekan Ctrl+E",
          "File .txt akan otomatis ter-download ke komputer Anda",
          "Nama file sesuai dengan judul note",
          "Format: markdown dengan judul sebagai heading",
        ],
        shortcut: "Ctrl+E",
        tips: [
          "Bagus untuk sharing note ke orang lain",
          "File bisa dibuka di text editor manapun",
          "Export tidak menghapus note dari aplikasi",
          "Gunakan untuk backup note penting",
        ],
        icon: Download,
      },
      {
        title: "Export All Notes",
        description: "Backup semua note Anda sekaligus dalam satu file",
        howTo: [
          "Buka halaman Profile (klik menu profile di header)",
          "Scroll ke bagian 'Backup & Export'",
          "Klik tombol 'Download All Notes'",
          "Semua note akan di-export ke satu file .txt",
          "File akan diberi nama dengan timestamp",
        ],
        tips: [
          "Lakukan backup rutin (misalnya setiap bulan)",
          "File berisi semua note Anda dalam satu dokumen",
          "Setiap note dipisahkan dengan separator jelas",
          "Simpan backup di cloud storage untuk keamanan ekstra",
        ],
        icon: Save,
      },
    ],
  },
  {
    id: "audio",
    title: "Audio & Voice",
    icon: Mic,
    description: "Rekam suara dan konversi ke teks",
    features: [
      {
        title: "Voice Recording",
        description: "Rekam audio langsung dari aplikasi",
        howTo: [
          "Klik icon microphone 🎤 di toolbar atau tekan Ctrl+/",
          "Izinkan akses microphone saat browser meminta",
          "Klik 'Start Recording' untuk mulai merekam",
          "Berbicara dengan jelas ke microphone",
          "Klik 'Stop Recording' saat selesai",
          "Audio akan otomatis ditranskripsi ke text",
        ],
        shortcut: "Ctrl+/",
        tips: [
          "Pastikan microphone Anda berfungsi dengan baik",
          "Berbicara di lingkungan yang relatif tenang",
          "Audio di-record dalam format WebM Opus",
          "Di mobile, ada floating button di pojok kanan bawah",
        ],
        icon: Mic,
      },
      {
        title: "Audio to Text",
        description: "Transkrip otomatis dari audio ke text",
        howTo: [
          "Setelah merekam audio, proses transkripsi berjalan otomatis",
          "Tunggu beberapa detik (tergantung panjang audio)",
          "Text hasil transkrip akan muncul di posisi kursor",
          "Edit text jika ada kesalahan transkripsi",
          "Text langsung tersimpan di note Anda",
        ],
        tips: [
          "Transkripsi menggunakan Whisper di Cloudflare Workers AI",
          "Hasil terbaik dengan audio yang jelas",
          "Bisa mengenali berbagai aksen dan bahasa",
          "Jika gagal, akan muncul error notification",
        ],
        icon: Mic,
      },
    ],
  },
  {
    id: "appearance",
    title: "Tampilan & Personalisasi",
    icon: Monitor,
    description: "Sesuaikan tampilan sesuai preferensi Anda",
    features: [
      {
        title: "Dark Mode",
        description: "Toggle antara tema terang dan gelap",
        howTo: [
          "Klik icon moon/sun 🌙☀️ di header atau sidebar",
          "Tema akan langsung berubah ke dark/light mode",
          "Preferensi Anda disimpan di browser",
          "Saat pertama kali buka, mengikuti sistem preference",
        ],
        tips: [
          "Dark mode lebih nyaman untuk mata di malam hari",
          "Light mode lebih baik di lingkungan terang",
          "Semua UI mendukung dark mode penuh",
          "Preferensi tersimpan bahkan setelah logout",
        ],
        icon: Moon,
      },
      {
        title: "Full-Screen Mode",
        description: "Sembunyikan sidebar untuk fokus maksimal",
        howTo: [
          "Tekan shortcut Alt+A untuk toggle fullscreen",
          "Sidebar akan tersembunyi, editor jadi fullwidth",
          "Fokus penuh ke konten note tanpa distraksi",
          "Tekan Alt+A lagi untuk keluar fullscreen",
        ],
        shortcut: "Alt+A",
        tips: [
          "Perfect untuk sesi writing yang deep focus",
          "Sidebar masih bisa dibuka dengan hamburger menu",
          "Mobile otomatis dalam mode fullscreen (sidebar drawer)",
          "Kombinasi dengan dark mode untuk pengalaman optimal",
        ],
        icon: Maximize,
      },
    ],
  },
  {
    id: "security",
    title: "Keamanan & Privacy",
    icon: Shield,
    description: "Perlindungan data dan privasi Anda",
    features: [
      {
        title: "End-to-End Encryption (E2EE)",
        description: "Judul dan isi note dienkripsi di perangkat Anda",
        howTo: [
          "E2EE aktif setelah Anda membuat passphrase enkripsi, untuk judul dan isi semua note",
          "Passphrase enkripsi terpisah dari password login dan tidak pernah dikirim ke server",
          "Note di-enkripsi di device Anda sebelum dikirim ke server",
          "Server hanya menyimpan judul dan isi note dalam bentuk terenkripsi",
          "Di perangkat baru, buka note dengan passphrase enkripsi atau kunci pemulihan",
        ],
        tips: [
          "Menggunakan AES-GCM 256-bit encryption",
          "PBKDF2-SHA256 600.000 iterasi untuk menurunkan kunci dari passphrase",
          securityClaims.summary,
          securityClaims.limits.lostKeys,
        ],
        icon: Lock,
      },
      {
        title: "Password Management",
        description: "Kelola password dan keamanan akun Anda",
        howTo: [
          "Buka halaman Profile dari menu header",
          "Scroll ke bagian 'Change Password'",
          "Masukkan password lama dan password baru",
          "Konfirmasi password baru",
          "Klik 'Update Password' untuk menyimpan",
        ],
        tips: [
          "Gunakan password yang kuat dan unik",
          "Kombinasi huruf besar, kecil, angka, dan simbol",
          "Minimal 8 karakter untuk keamanan optimal",
          "Jangan share password ke siapapun",
        ],
        icon: Shield,
      },
    ],
  },
  {
    id: "obsidian-sync",
    title: "Obsidian Vault Sync",
    icon: RefreshCw,
    description: "Sinkronisasi note dengan vault Obsidian Anda",
    features: [
      {
        title: "Menghubungkan Vault Obsidian",
        description: "Sinkronkan note Satset ke vault Obsidian secara otomatis",
        howTo: [
          "Buka halaman /app/obsidian-sync dari menu profil atau navigasi",
          "Download plugin Satset Sync dari GitHub Releases",
          "Ekstrak 3 file (main.js, manifest.json, styles.css) ke folder .obsidian/plugins/satset-sync/ di vault Anda",
          "Restart Obsidian dan aktifkan plugin Satset Sync di Settings → Community Plugins",
          "Masukkan email dan password Satset Anda di settings plugin",
          "Plugin akan otomatis mulai sinkronisasi",
        ],
        tips: [
          "Sinkronisasi bersifat satu arah: Satset → Obsidian",
          "Note disimpan sebagai file .md di folder 'Satset Notes/' di vault Anda",
          "Gunakan Force Resync (Ctrl+P → 'Satset: Force Resync') untuk sync ulang semua note",
          "Plugin mendukung Obsidian Desktop dan Mobile (iOS/Android)",
        ],
        icon: RefreshCw,
      },
      {
        title: "Mengakses Note di Obsidian",
        description: "Baca dan edit note Satset langsung dari Obsidian",
        howTo: [
          "Setelah sync berhasil, buka folder 'Satset Notes/' di vault Obsidian",
          "Semua note Anda tersimpan sebagai file Markdown (.md)",
          "Klik pada file untuk membaca atau mengedit di Obsidian",
          "Note dapat diakses offline — tidak perlu koneksi internet",
          "Gunakan fitur Obsidian seperti backlinks dan graph view dengan note Satset Anda",
        ],
        tips: [
          "File di Obsidian adalah plaintext — tidak terenkripsi di perangkat lokal",
          "Gunakan enkripsi disk (BitLocker/FileVault) untuk proteksi tambahan",
          "Edit di Obsidian tidak akan sync balik ke Satset (one-way only)",
          "Label dari Satset disimpan sebagai tags di frontmatter file Markdown",
        ],
        icon: FolderOpen,
      },
    ],
  },
];

export const keyboardShortcuts: KeyboardShortcut[] = [
  {
    keys: "Ctrl+M",
    action: "Buat Note Baru",
    description: "Membuat note baru dan membuka editor kosong",
    category: "Note Management",
  },
  {
    keys: "Ctrl+D",
    action: "Hapus Note",
    description: "Menghapus note yang sedang terbuka (dengan konfirmasi)",
    category: "Note Management",
  },
  {
    keys: "Ctrl+G",
    action: "Generate Title",
    description: "Generate judul otomatis menggunakan AI dari konten note",
    category: "AI Features",
  },
  {
    keys: "Ctrl+L",
    action: "Generate Labels",
    description: "Generate 2 label otomatis menggunakan AI dari konten",
    category: "AI Features",
  },
  {
    keys: "Ctrl+I",
    action: "Import dari File",
    description: "Import konten dari file .txt ke note saat ini",
    category: "Import/Export",
  },
  {
    keys: "Ctrl+E",
    action: "Export Note",
    description: "Download note yang sedang terbuka sebagai file .txt",
    category: "Import/Export",
  },
  {
    keys: "Ctrl+/",
    action: "Voice Recording",
    description: "Buka dialog untuk merekam audio dan transkrip ke text",
    category: "Audio",
  },
  {
    keys: "Alt+A",
    action: "Toggle Fullscreen",
    description: "Sembunyikan/tampilkan sidebar untuk fokus maksimal",
    category: "Appearance",
  },
  {
    keys: "Escape",
    action: "Close Input",
    description: "Tutup input label atau dialog yang sedang terbuka",
    category: "Navigation",
  },
];

export const tips: TipItem[] = [
  {
    title: "Capture Dulu, Organisasi Nanti",
    description:
      "Jangan biarkan ide hilang karena memikirkan kategori yang tepat. Langsung tulis note dengan Ctrl+M, tangkap semua pemikiran Anda, lalu organisir dengan label nanti. Velocity adalah kunci!",
    icon: Zap,
  },
  {
    title: "Rutinitas Daily Note",
    description:
      "Buat kebiasaan membuat daily note setiap pagi untuk journaling, to-do list, atau tracking progress. Pin note hari ini agar selalu di atas, dan archive note kemarin saat hari berganti.",
    icon: Calendar,
  },
  {
    title: "Combine Voice + AI untuk Capture Cepat",
    description:
      "Power user workflow: Rekam ide dengan Ctrl+/ saat sedang on-the-go, tunggu transkripsi selesai, lalu gunakan Ctrl+G dan Ctrl+L untuk generate judul dan label otomatis. Sempurna untuk brainstorming!",
    icon: Sparkles,
  },
  {
    title: "Sistem Label yang Efektif",
    description:
      "Gunakan konvensi penamaan yang konsisten untuk label Anda, misalnya: 'work', 'personal', 'ideas', 'urgent', 'project-x'. Dengan maksimal 2 label per note, pilih kategori yang paling relevan untuk fokus optimal.",
    icon: Layers,
  },
  {
    title: "Meeting Notes Workflow",
    description:
      "Sebelum meeting: buat note baru dengan agenda. Saat meeting: gunakan voice recording untuk capture poin penting. Setelah meeting: edit transkrip dan gunakan AI untuk generate summary title. Tambah label 'meeting' + 'project-name'.",
    icon: Briefcase,
  },
  {
    title: "Obsidian sebagai Local Backup",
    description:
      "Gunakan Obsidian Sync untuk backup lokal otomatis. Note Anda akan tersimpan sebagai file .md di komputer — bisa diakses offline kapan saja. Cocok untuk knowledge workers yang butuh akses cepat tanpa internet.",
    icon: RefreshCw,
  },
  {
    title: "Gunakan Keyboard Shortcuts",
    description:
      "Kuasai shortcuts seperti Ctrl+M (note baru), Ctrl+G (AI title), Ctrl+L (AI label), dan Alt+A (fullscreen) untuk workflow yang super cepat. Anda bisa bekerja tanpa perlu menggunakan mouse!",
    icon: Keyboard,
  },
  {
    title: "Backup Rutin",
    description:
      "Lakukan export all notes setiap bulan sebagai backup tambahan. Meskipun judul dan isi note Anda tersimpan terenkripsi di cloud, backup lokal memberikan peace of mind ekstra dan bisa dibuka di text editor manapun.",
    icon: Save,
  },
  {
    title: "Search Everything, Organisasi Minimal",
    description:
      "Jangan terlalu khawatir tentang organisasi yang sempurna. Instant search memungkinkan Anda menemukan note apapun dengan cepat berdasarkan judul atau konten. Capture banyak, organisir sedikit, search cepat!",
    icon: Search,
  },
  {
    title: "Dark Mode untuk Malam Hari",
    description:
      "Aktifkan dark mode saat bekerja di malam hari untuk mengurangi eye strain. Tema akan tersimpan dan otomatis aktif saat Anda login berikutnya. Kombinasikan dengan fullscreen untuk deep focus maksimal.",
    icon: Moon,
  },
  {
    title: "Pin untuk Quick Access",
    description:
      "Gunakan fitur pin untuk note yang sering diakses seperti daily to-do list, meeting agenda, atau project overview. Note yang di-pin selalu muncul di bagian atas, tidak peduli sorting order yang dipilih.",
    icon: Pin,
  },
];

export const faqs: FAQItem[] = [
  {
    question: "Apakah note saya aman dan private?",
    answer:
      `${securityClaims.summary} ${securityClaims.notEncrypted} Batasannya: ${SECURITY_LIMIT_TOPICS.map((topic) => securityClaims.limits[topic]).join(" ")} ${securityClaims.limits.aiPhoto}`,
  },
  {
    question: "Berapa maksimal note yang bisa saya buat?",
    answer:
      "Tidak ada batasan! Anda bisa membuat sebanyak mungkin note yang Anda butuhkan. Aplikasi menggunakan pagination untuk performa optimal, jadi bahkan dengan ribuan note, aplikasi tetap cepat dan responsive.",
  },
  {
    question: "Apakah ada batasan panjang konten note?",
    answer:
      "Tidak ada batasan hard limit untuk panjang konten note. Namun, untuk fitur AI (generate title dan label), hanya 2000 karakter pertama yang dianalisis sebagai konteks. Ini untuk memastikan performa yang optimal dan hasil AI yang akurat.",
  },
  {
    question: "Berapa maksimal label per note?",
    answer:
      "Maksimal 2 label per note. Ini adalah design decision berdasarkan prinsip Satset tentang simplicity. Dengan membatasi 2 label, Anda dipaksa untuk fokus pada kategorisasi yang benar-benar penting, menghindari over-organization yang justru membingungkan.",
  },
  {
    question: "Apakah note tersimpan otomatis?",
    answer:
      "Ya! Auto-save aktif setiap beberapa detik saat Anda mengetik. Anda tidak perlu menekan tombol save sama sekali. Semua perubahan langsung disinkronkan ke cloud dengan enkripsi, jadi Anda tidak akan kehilangan data bahkan jika browser crash.",
  },
  {
    question: "Bagaimana cara kerja fitur AI?",
    answer:
      "Fitur AI menggunakan Claude dari Anthropic melalui server Satset di Cloudflare. Untuk generate title (Ctrl+G), AI membaca isi note Anda (maksimal 12.000 karakter) dan menghasilkan judul yang relevan. Untuk generate label (Ctrl+L), AI menganalisis konten dan menyarankan 2 label topik yang paling sesuai. Jika AI tidak tersedia, sistem akan fallback ke ekstraksi keyword otomatis.",
  },
  {
    question: "Apakah bisa digunakan offline?",
    answer:
      "Aplikasi memiliki PWA support dengan offline queue. Jika Anda offline, perubahan akan di-queue di IndexedDB dan otomatis disinkronkan saat koneksi kembali. Namun, fitur AI dan transkrip audio membutuhkan koneksi internet.",
  },
  {
    question: "Bagaimana cara backup note saya?",
    answer:
      "Ada beberapa cara: 1) Export single note dengan Ctrl+E untuk download note individual, 2) Export all notes dari halaman Profile untuk backup semua note sekaligus dalam satu file. Disarankan melakukan backup rutin (misalnya setiap bulan) dan simpan di cloud storage Anda sebagai extra safety.",
  },
  {
    question: "Apa yang terjadi jika saya kehilangan akses akun?",
    answer:
      `Login dan enkripsi terpisah. Pulihkan dulu akses login Anda (misalnya reset password via email), lalu buka catatan dengan passphrase enkripsi atau kunci pemulihan. ${securityClaims.limits.lostKeys} Lakukan backup note secara berkala.`,
  },
  {
    question: "Apakah ada aplikasi mobile?",
    answer:
      "Saat ini belum ada aplikasi mobile native, tapi web app fully responsive dan bekerja sempurna di mobile browser. Anda bisa 'Add to Home Screen' di iOS atau Android untuk pengalaman seperti native app. Semua fitur termasuk voice recording berfungsi dengan baik di mobile.",
  },
  {
    question: "Format apa saja yang didukung untuk import/export?",
    answer:
      "Saat ini hanya format .txt (plain text) yang didukung untuk import dan export. Note di-export dalam format markdown dengan judul sebagai heading. Ini memastikan kompatibilitas maksimal dengan text editor dan aplikasi note-taking lainnya.",
  },
  {
    question: "Bagaimana cara mengubah email atau profile?",
    answer:
      "Buka halaman Profile dari dropdown menu di header. Di sana Anda bisa edit display name, phone number, ganti email, dan change password. Semua perubahan akan langsung disimpan ke akun Satset Anda.",
  },
  {
    question: "Apa itu Satset Principles?",
    answer:
      "Satset dibangun dengan 5 prinsip inti: Velocity (capture ide secepat Anda berpikir), Simplicity (UI minimal tanpa fitur berlebihan), Immediacy (instant search dan real-time sync), Intelligence (AI untuk productivity), dan Security (enkripsi judul dan isi catatan di perangkat). Kunjungi halaman /satset-principles untuk penjelasan detail tentang filosofi di balik Satset.",
  },
  {
    question: "Apakah Satset bisa digunakan di beberapa perangkat sekaligus?",
    answer:
      "Ya! Semua note Anda disinkronkan secara real-time melalui cloud. Anda bisa login dari desktop, laptop, tablet, atau smartphone dan note Anda akan selalu up-to-date. Perubahan yang Anda buat di satu perangkat akan langsung tersinkronkan ke perangkat lain saat online. Judul dan isi catatan tetap terenkripsi; di perangkat baru Anda perlu memasukkan passphrase enkripsi.",
  },
  {
    question: "Browser apa saja yang didukung?",
    answer:
      "Satset mendukung semua browser modern termasuk Chrome, Firefox, Safari, dan Edge (versi terbaru). Aplikasi menggunakan Web Crypto API dan fitur web standar modern. Anda juga bisa install Satset sebagai Progressive Web App (PWA) melalui menu browser: 'Add to Home Screen' di mobile atau 'Install' di desktop untuk pengalaman seperti aplikasi native.",
  },
  {
    question: "Berapa batas penggunaan fitur AI?",
    answer:
      "Fitur AI memiliki batasan penggunaan untuk memastikan fair use bagi semua pengguna. Gunakan fitur AI dengan bijak untuk generate title dan label yang benar-benar Anda butuhkan. Jika Anda mencapai batas, sistem akan fallback ke ekstraksi keyword otomatis yang tetap berfungsi dengan baik. Batas ini di-reset secara berkala.",
  },
  {
    question: "Bagaimana cara menghubungkan Obsidian vault?",
    answer:
      "Buka halaman Obsidian Sync dari menu profil. Download plugin Satset Sync dari GitHub Releases, lalu ekstrak 3 file (main.js, manifest.json, styles.css) ke folder .obsidian/plugins/satset-sync/ di vault Anda. Restart Obsidian, aktifkan plugin di Settings → Community Plugins, dan masukkan email + password Satset Anda di settings plugin. Plugin akan otomatis mulai sinkronisasi.",
  },
  {
    question: "Apakah sinkronisasi Obsidian bersifat dua arah?",
    answer:
      "Tidak. Sinkronisasi saat ini bersifat satu arah (one-way): Satset → Obsidian. Note yang Anda tulis di Satset akan otomatis tersinkron ke vault Obsidian, tetapi perubahan yang dibuat langsung di file Obsidian tidak akan dikirim balik ke Satset. Ini untuk menghindari konflik data dan menjaga integritas note di cloud.",
  },
  {
    question: "Format file apa yang didukung untuk Obsidian sync?",
    answer:
      "Note di-sync ke Obsidian sebagai file Markdown (.md). Setiap note disimpan sebagai file individual di folder 'Satset Notes/' dalam vault Anda. Label dari Satset disimpan sebagai tags di frontmatter Markdown. File bisa dibaca di Obsidian atau text editor manapun yang mendukung Markdown.",
  },
  {
    question: "Apakah perlu Obsidian untuk menggunakan Satset?",
    answer:
      "Tidak sama sekali! Obsidian Sync adalah fitur opsional untuk pengguna yang ingin backup lokal atau integrasi dengan workflow Obsidian mereka. Anda bisa menggunakan Satset sepenuhnya dari web app tanpa perlu install Obsidian. Semua fitur core (note-taking, enkripsi, AI, voice recording) berfungsi mandiri tanpa Obsidian.",
  },
  {
    question: "Apakah note Obsidian saya aman saat disinkronkan?",
    answer:
      "Note dienkripsi saat transit dari Satset ke plugin Obsidian menggunakan HTTPS. Namun, setelah di-sync, file di vault Obsidian disimpan sebagai plaintext (tidak terenkripsi) agar bisa dibaca di Obsidian. Untuk keamanan maksimal, gunakan enkripsi disk pada perangkat Anda (BitLocker di Windows, FileVault di macOS, atau LUKS di Linux).",
  },
];
