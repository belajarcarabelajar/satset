import { useState, useEffect } from 'react';

interface DemoNote {
  id: string;
  title: string;
  content: string;
  labels: string[];
  timestamp: number;
  pinned: boolean;
}

const DEMO_STORAGE_KEY = 'satset-demo-notes';

const initialDemoNotes: DemoNote[] = [
  {
    id: 'demo-welcome',
    title: 'Selamat Datang di Satset! 🎉',
    content: 'Ini adalah demo interaktif Satset Note-taking.\n\nCoba fitur-fitur berikut:\n• Klik catatan untuk melihat atau mengedit\n• Tambah catatan baru dengan tombol "+"\n• Generate judul otomatis dengan AI (Ctrl+T)\n• Generate label untuk kategorisasi (Ctrl+L)\n• Sematkan catatan penting ke atas\n\nSemua perubahan tersimpan otomatis di browser Anda!\n\nUntuk pengalaman lengkap dengan fitur AI, Audio Recording, Obsidian Sync, dan Telegram Integration, silakan buat akun gratis.',
    labels: ['demo', 'tutorial'],
    timestamp: Date.now() - 3600000,
    pinned: true
  },
  {
    id: 'demo-meeting',
    title: 'Catatan Rapat - Sync Tim Mingguan',
    content: 'Agenda Rapat 17 Februari 2026:\n\n1. Review roadmap produk Q1\n2. Perencanaan sprint minggu depan\n3. Diskusi utang teknis yang perlu diprioritaskan\n\nKeputusan:\n- Fitur export PDF akan dijadwalkan di sprint 5\n- Bug audio recording di Safari sudah di-assign ke Andi\n\nTindak lanjut:\n- Update dokumentasi API (PIC: Budi, deadline: Jumat)\n- Review pull request belajarcarabelajar/satset-notetaking#187 dan belajarcarabelajar/satset-notetaking#189\n- Jadwalkan sesi retrospektif hari Kamis',
    labels: ['kerja', 'rapat'],
    timestamp: Date.now() - 7200000,
    pinned: false
  },
  {
    id: 'demo-shopping',
    title: 'Daftar Belanja Mingguan 🛒',
    content: 'Keperluan dapur minggu ini:\n\n🥬 Sayuran:\n- Bayam, kangkung, wortel\n- Tomat dan cabai rawit\n- Bawang merah & putih\n\n🥚 Protein:\n- Telur 2 kg\n- Tempe dan tahu\n- Ayam potong 1 kg\n\n☕ Lainnya:\n- Kopi bubuk\n- Susu UHT\n- Roti tawar\n- Buah (jeruk, pisang, apel)\n\nJangan lupa cek persediaan di dapur sebelum belanja!\nBudget: Rp 350.000',
    labels: ['pribadi', 'belanja'],
    timestamp: Date.now() - 10800000,
    pinned: false
  },
  {
    id: 'demo-learning',
    title: 'Ringkasan Belajar TypeScript',
    content: 'Catatan belajar TypeScript - Generics:\n\nGenerics memungkinkan kita membuat komponen yang bisa bekerja dengan berbagai tipe data, bukan hanya satu tipe saja.\n\nContoh dasar:\nfunction identity<T>(arg: T): T {\n  return arg;\n}\n\nPoin penting:\n• Gunakan generics saat fungsi/class perlu fleksibel terhadap tipe\n• Convention: T untuk Type, K untuk Key, V untuk Value\n• Bisa dibatasi dengan constraints: <T extends HasLength>\n• Berguna untuk utility types seperti Partial<T>, Pick<T, K>\n\nResource:\n- TypeScript Handbook (typescriptlang.org)\n- Matt Pocock YouTube channel',
    labels: ['belajar', 'teknologi'],
    timestamp: Date.now() - 14400000,
    pinned: false
  }
];

export const useDemoNotes = () => {
  const [notes, setNotes] = useState<DemoNote[]>(() => {
    // Check if we're in browser environment
    if (typeof window === 'undefined') {
      return initialDemoNotes;
    }

    try {
      const stored = localStorage.getItem(DEMO_STORAGE_KEY);
      if (stored) {
        return JSON.parse(stored);
      }
    } catch (error) {
      if (import.meta.env.DEV) {
         
        console.log("[ERROR]",'[useDemoNotes] Error loading demo notes:', error);
      }
    }
    return initialDemoNotes;
  });

  const [activeNoteId, setActiveNoteId] = useState<string>(notes[0]?.id || 'demo-welcome');

  // Save to localStorage whenever notes change
  useEffect(() => {
    // Only save in browser environment
    if (typeof window === 'undefined') return;

    try {
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(notes));
    } catch (error) {
      if (import.meta.env.DEV) {
         
        console.log("[ERROR]",'[useDemoNotes] Error saving demo notes:', error);
      }
    }
  }, [notes]);

  const addNote = () => {
    const newNote: DemoNote = {
      id: `note-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
      title: 'Catatan Baru',
      content: '',
      labels: [],
      timestamp: Date.now(),
      pinned: false
    };
    setNotes(prev => [newNote, ...prev]);
    setActiveNoteId(newNote.id);
  };

  const updateNote = (id: string, updates: Partial<DemoNote>) => {
    setNotes(prev =>
      prev.map(note =>
        note.id === id
          ? { ...note, ...updates, timestamp: Date.now() }
          : note
      )
    );
  };

  const deleteNote = (id: string) => {
    setNotes(prev => {
      const filtered = prev.filter(note => note.id !== id);
      if (activeNoteId === id && filtered.length > 0) {
        setActiveNoteId(filtered[0].id);
      }
      return filtered;
    });
  };

  const togglePinned = (id: string) => {
    setNotes(prev =>
      prev.map(note =>
        note.id === id ? { ...note, pinned: !note.pinned } : note
      )
    );
  };

  const resetDemo = () => {
    setNotes(initialDemoNotes);
    setActiveNoteId(initialDemoNotes[0].id);
  };

  // Ensure we always have a valid active note
  const activeNote = notes.find(note => note.id === activeNoteId) || notes[0] || initialDemoNotes[0];

  return {
    notes,
    activeNote,
    activeNoteId,
    setActiveNoteId,
    addNote,
    updateNote,
    deleteNote,
    togglePinned,
    resetDemo
  };
};
