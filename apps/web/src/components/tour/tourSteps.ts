/**
 * @file tourSteps.ts
 * @description Step definitions for the interactive product tour.
 * Each step targets a DOM element via a CSS selector (`data-tour` attribute)
 * and provides a title and description in Indonesian.
 *
 * Consumed by {@link ProductTour} to drive the spotlight overlay and tooltip
 * content for each step.
 *
 * Exported: {@link TourStep} (interface), {@link tourSteps} (data array)
 *
 * @module components/tour
 */

/** A single step in the product tour. */
interface TourStep {
  /** CSS selector that targets the element to highlight, e.g. `'[data-tour="bold"]'`. */
  target: string;
  /** Step title displayed in the tooltip (Indonesian). */
  title: string;
  /** Detailed description shown below the title (Indonesian). */
  content: string;
}

/**
 * Ordered list of product tour steps.
 * Each step is matched to a DOM element via its `data-tour` attribute.
 */
export const tourSteps: TourStep[] = [
  {
    target: '[data-tour="rich-text-toggle"]',
    title: 'Mode Teks Kaya',
    content: 'Aktifkan mode Rich Text untuk menggunakan toolbar pemformatan WYSIWYG dengan kontrol visual yang lengkap.',
  },
  {
    target: '[data-tour="new-note"]',
    title: 'Buat Catatan Baru',
    content: 'Klik tombol ini untuk membuat catatan baru. Anda juga bisa menggunakan shortcut Ctrl+N (Cmd+N di Mac).',
  },
  {
    target: '[data-tour="generate-title"]',
    title: 'Generate Judul Otomatis',
    content: 'Biarkan AI membuat judul catatan secara otomatis berdasarkan konten yang Anda tulis.',
  },
  {
    target: '[data-tour="generate-labels"]',
    title: 'Generate Label Otomatis',
    content: 'AI akan menganalisa konten catatan Anda dan menyarankan label yang relevan untuk organisasi lebih baik.',
  },
  {
    target: '[data-tour="import"]',
    title: 'Import File',
    content: 'Import catatan dari file .txt, .pdf, .doc, atau .docx langsung ke dalam editor.',
  },
  {
    target: '[data-tour="export"]',
    title: 'Export Catatan',
    content: 'Export catatan Anda ke file .txt untuk backup atau transfer ke aplikasi lain. Gunakan shortcut Ctrl+E.',
  },
  {
    target: '[data-tour="image-upload"]',
    title: 'Upload Gambar & OCR',
    content: 'Upload gambar dan ekstrak teks dari gambar menggunakan OCR (Optical Character Recognition).',
  },
  {
    target: '[data-tour="audio-recorder"]',
    title: 'Rekam Audio',
    content: 'Rekam audio dan transkripsi otomatis akan dimasukkan ke dalam catatan Anda.',
  },
  {
    target: '[data-tour="delete-note"]',
    title: 'Hapus Catatan',
    content: 'Hapus catatan yang tidak diperlukan lagi. Shortcut: Ctrl+D. Akan ada konfirmasi sebelum dihapus.',
  },
  {
    target: '[data-tour="dark-mode"]',
    title: 'Mode Gelap',
    content: 'Toggle antara mode terang dan gelap untuk kenyamanan mata Anda saat menulis.',
  },
  {
    target: '[data-tour="fullscreen"]',
    title: 'Mode Layar Penuh',
    content: 'Masuk ke mode layar penuh untuk fokus menulis tanpa distraksi. Shortcut: Alt+A.',
  },
  {
    target: '[data-tour="sidebar"]',
    title: 'Sidebar Navigasi',
    content: 'Sidebar ini adalah tempat Anda mengelola semua catatan. Di sini Anda dapat mencari, memfilter, mengurutkan, dan mengakses catatan dengan mudah.',
  },
  {
    target: '[data-tour="sidebar-search"]',
    title: 'Cari Catatan',
    content: 'Gunakan kolom pencarian ini untuk menemukan catatan berdasarkan judul atau isi dengan cepat.',
  },
  {
    target: '[data-tour="sidebar-filter-toggle"]',
    title: 'Toggle Filter & Urutan',
    content: 'Klik tombol filter ini untuk menampilkan atau menyembunyikan opsi pengurutan catatan.',
  },
  {
    target: '[data-tour="sidebar-note-list"]',
    title: 'Daftar Catatan',
    content: 'Semua catatan Anda ditampilkan di sini. Klik salah satu catatan untuk membukanya di editor.',
  },
];
