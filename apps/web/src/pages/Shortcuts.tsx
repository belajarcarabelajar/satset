/**
 * @file Keyboard shortcuts reference page.
 *
 * @route /app/shortcuts
 * @access Protected — requires authentication.
 * @exports Shortcuts — Default page component listing all keyboard shortcuts with search filtering.
 */
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useNavigate } from "react-router";
import { Helmet } from "react-helmet-async";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useState } from "react";
import { ArrowLeft, Keyboard, Download, Info, Search, Command } from "lucide-react";

interface Shortcut {
  action: string;
  keys: string[];
  description: string;
  category: string;
  scope: "Editor" | "Rich Text Only" | "Global";
}

/**
 * Keyboard shortcuts reference page component.
 *
 * Renders a searchable, categorised table of all keyboard shortcuts available
 * in Satset Notetaking (editor, rich text, global). Users can filter shortcuts
 * by name or description and download the full list as a text file.
 *
 * @route /app/shortcuts
 * @returns The Shortcuts page UI.
 */
const Shortcuts = () => {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState("");

  const siteUrl = "https://satset.belajarcarabelajar.com";
  const pageUrl = `${siteUrl}/shortcuts`;
  const title = "Keyboard Shortcuts - Satset Note-taking";
  const description = "Daftar lengkap keyboard shortcuts yang tersedia di Satset Note-taking. Pelajari shortcut editor, AI, dan formatting untuk workflow lebih cepat.";
  const imageUrl = "https://storage.googleapis.com/gpt-engineer-file-uploads/a0sdQp4s3gMMZYU4tiVFgibKXcv2/social-images/social-1763461850091-1f4dd.png";

  const shortcuts: Shortcut[] = [
    // Note Actions
    { action: "Create New Note", keys: ["Ctrl", "M"], description: "Buat note baru dari editor", category: "Note Actions", scope: "Editor" },
    { action: "Delete Note", keys: ["Ctrl", "D"], description: "Hapus note yang sedang aktif (dengan konfirmasi)", category: "Note Actions", scope: "Editor" },
    { action: "Export Note", keys: ["Ctrl", "E"], description: "Export note saat ini ke file", category: "Note Actions", scope: "Editor" },
    { action: "Import Notes", keys: ["Ctrl", "O"], description: "Import notes dari file (.txt, .pdf, .doc, .pptx)", category: "Note Actions", scope: "Editor" },

    // AI Features
    { action: "Generate Title", keys: ["Ctrl", "G"], description: "Generate judul otomatis dengan AI berdasarkan isi note", category: "AI Features", scope: "Editor" },
    { action: "Generate Labels", keys: ["Ctrl", "L"], description: "Generate labels otomatis dengan AI berdasarkan isi note", category: "AI Features", scope: "Editor" },

    // Labels
    { action: "Toggle Manual Label Input", keys: ["Ctrl", "Shift", "L"], description: "Tampilkan/sembunyikan input label manual", category: "Labels", scope: "Editor" },
    { action: "Close Label Input", keys: ["Escape"], description: "Tutup input label manual yang sedang terbuka", category: "Labels", scope: "Editor" },

    // View & Layout
    { action: "Toggle Fullscreen Editor", keys: ["Alt", "A"], description: "Masuk/keluar mode fullscreen editor", category: "View & Layout", scope: "Editor" },
    { action: "Toggle Rich Text Mode", keys: ["Ctrl", "Shift", "M"], description: "Beralih antara Plain Text dan Rich Text (WYSIWYG) mode", category: "View & Layout", scope: "Editor" },

    // Rich Text Formatting (handled by editor library, not custom code)
    { action: "Bold", keys: ["Ctrl", "B"], description: "Format teks bold (hanya aktif di Rich Text mode)", category: "Rich Text Formatting", scope: "Rich Text Only" },
    { action: "Italic", keys: ["Ctrl", "I"], description: "Format teks italic (hanya aktif di Rich Text mode)", category: "Rich Text Formatting", scope: "Rich Text Only" },
    { action: "Underline", keys: ["Ctrl", "U"], description: "Format teks underline (hanya aktif di Rich Text mode)", category: "Rich Text Formatting", scope: "Rich Text Only" },
    { action: "Undo", keys: ["Ctrl", "Z"], description: "Undo aksi formatting terakhir (Rich Text mode)", category: "Rich Text Formatting", scope: "Rich Text Only" },
    { action: "Redo", keys: ["Ctrl", "Y"], description: "Redo aksi formatting (Rich Text mode)", category: "Rich Text Formatting", scope: "Rich Text Only" },
  ];

  const categories = Array.from(new Set(shortcuts.map(s => s.category)));

  const filteredShortcuts = shortcuts.filter(s =>
    s.action.toLowerCase().includes(searchQuery.toLowerCase()) ||
    s.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
    s.keys.some(k => k.toLowerCase().includes(searchQuery.toLowerCase())) ||
    s.scope.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const scopeColor = (scope: Shortcut["scope"]) => {
    switch (scope) {
      case "Editor": return "default";
      case "Rich Text Only": return "secondary";
      case "Global": return "outline";
      default: return "default";
    }
  };

  const exportCheatsheet = () => {
    const content = `
Satset Note-taking - Keyboard Shortcuts Cheatsheet
Generated: ${new Date().toLocaleDateString('id-ID')}

NOTE: Shortcuts bertanda [Editor] hanya aktif saat Note Editor terbuka.
      Shortcuts bertanda [Rich Text Only] hanya aktif di Rich Text (WYSIWYG) mode.

${categories.map(category => {
      const categoryShortcuts = shortcuts.filter(s => s.category === category);
      return `
=== ${category} ===
${categoryShortcuts.map(s => `[${s.scope}] ${s.action.padEnd(30)} ${s.keys.join(' + ').padEnd(20)} ${s.description}`).join('\n')}
`;
    }).join('\n')}

---
Catatan:
- Semua note tersimpan otomatis (auto-save). Tidak perlu Ctrl+S.
- Formatting shortcuts (Bold, Italic, dll.) ditangani oleh editor bawaan
  dan hanya berfungsi saat Rich Text mode aktif.
- Pada macOS, gunakan Cmd sebagai pengganti Ctrl.

---
Satset Note-taking - Smart, Simple, Secure
https://satset.belajarcarabelajar.com
    `.trim();

    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'satset-shortcuts-cheatsheet.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <Helmet>
        <title>{title}</title>
        <meta name="description" content={description} />
        <link rel="canonical" href={pageUrl} />
        <meta name="robots" content="index, follow" />

        {/* Open Graph */}
        <meta property="og:type" content="website" />
        <meta property="og:url" content={pageUrl} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <meta property="og:image" content={imageUrl} />
        <meta property="og:locale" content="id_ID" />

        {/* Twitter */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:url" content={pageUrl} />
        <meta name="twitter:title" content={title} />
        <meta name="twitter:description" content={description} />
        <meta name="twitter:image" content={imageUrl} />
        <meta name="twitter:creator" content="@belajarcarabelajar" />

        {/* Structured Data */}
        <script type="application/ld+json">
          {JSON.stringify({
            "@context": "https://schema.org",
            "@type": "WebPage",
            "name": title,
            "description": description,
            "url": pageUrl,
            "isPartOf": {
              "@type": "WebSite",
              "name": "Satset Note-taking",
              "url": siteUrl
            },
            "author": {
              "@type": "Person",
              "name": "Iwan Kurniawan",
              "url": "https://belajarcarabelajar.com"
            }
          })}
        </script>
      </Helmet>

      <div className="min-h-screen bg-background">
        <div className="container mx-auto px-4 py-8 landscape:py-4">
          <div className="max-w-5xl mx-auto">
            {/* Mobile Banner */}
            <div className="md:hidden mb-6 landscape:mb-3 p-4 rounded-lg bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800">
              <div className="flex items-start gap-3">
                <Info className="h-5 w-5 text-yellow-600 dark:text-yellow-500 mt-0.5 shrink-0" />
                <div>
                  <h3 className="font-semibold text-yellow-800 dark:text-yellow-400 text-sm mb-1">
                    Didesain untuk Desktop
                  </h3>
                  <p className="text-sm text-yellow-700 dark:text-yellow-300 mb-2">
                    Keyboard shortcuts ini membutuhkan keyboard fisik. Di mobile, gunakan tombol yang tersedia di toolbar editor.
                  </p>
                  <Button
                    variant="link"
                    className="p-0 h-auto text-yellow-800 dark:text-yellow-400 underline decoration-yellow-500/50"
                    onClick={() => navigate('/beginner-guide')}
                  >
                    Lihat Panduan Pemula &rarr;
                  </Button>
                </div>
              </div>
            </div>

            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center gap-4 mb-8 landscape:mb-4">
              <div className="flex items-start gap-4 flex-1">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => navigate(-1)}
                  className="h-10 w-10 shrink-0 mt-1 md:mt-0"
                >
                  <ArrowLeft className="h-4 w-4" />
                </Button>
                <div>
                  <h1 className="text-2xl md:text-3xl font-bold flex items-center gap-2">
                    <Keyboard className="h-6 w-6 md:h-8 md:w-8 text-primary" />
                    Keyboard Shortcuts
                  </h1>
                  <p className="text-sm md:text-base text-muted-foreground">
                    Shortcut yang tersedia di Satset Note-taking
                  </p>
                </div>
              </div>
              <Button onClick={exportCheatsheet} variant="outline" className="w-full md:w-auto md:self-center ml-0 md:ml-0">
                <Download className="h-4 w-4 mr-2" />
                Export Cheatsheet
              </Button>
            </div>

            {/* Scope Legend */}
            <Card className="mb-6 border-dashed">
              <CardContent className="pt-6">
                <div className="flex items-start gap-2 mb-3">
                  <Info className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                  <div className="text-sm text-muted-foreground">
                    Setiap shortcut memiliki <strong>scope</strong> yang menunjukkan di mana shortcut tersebut aktif.
                    Pada macOS, gunakan <Badge variant="secondary" className="font-mono mx-1">Cmd</Badge> sebagai pengganti <Badge variant="secondary" className="font-mono mx-1">Ctrl</Badge>.
                  </div>
                </div>
                <div className="flex flex-wrap gap-3">
                  <div className="flex items-center gap-1.5">
                    <Badge variant="default" className="text-xs">Editor</Badge>
                    <span className="text-xs text-muted-foreground">Aktif saat Note Editor terbuka</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge variant="secondary" className="text-xs">Rich Text Only</Badge>
                    <span className="text-xs text-muted-foreground">Hanya di Rich Text (WYSIWYG) mode</span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Search */}
            <Card className="mb-8">
              <CardContent className="pt-6">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    type="text"
                    placeholder="Cari shortcut berdasarkan action, key, atau scope..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-10"
                  />
                </div>
              </CardContent>
            </Card>

            {/* Shortcuts by Category */}
            {categories.map(category => {
              const categoryShortcuts = filteredShortcuts.filter(s => s.category === category);
              if (categoryShortcuts.length === 0) return null;

              return (
                <Card key={category} className="mb-6">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Command className="h-5 w-5" />
                      {category}
                    </CardTitle>
                    <CardDescription>
                      {categoryShortcuts.length} shortcut{categoryShortcuts.length > 1 ? "s" : ""}
                      {category === "Rich Text Formatting" && (
                        <span className="ml-1 text-yellow-600 dark:text-yellow-400">
                          — ditangani oleh editor library, bukan custom Satset code
                        </span>
                      )}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {categoryShortcuts.map((shortcut, index) => (
                        <div
                          key={index}
                          className="flex flex-col sm:flex-row sm:items-center justify-between p-4 border rounded-lg hover:bg-accent transition-colors gap-3 sm:gap-4"
                        >
                          <div className="flex-1 w-full">
                            <div className="flex items-center gap-2 mb-1 flex-wrap">
                              <h3 className="font-semibold text-sm sm:text-base">{shortcut.action}</h3>
                              <Badge variant={scopeColor(shortcut.scope)} className="text-[10px] px-1.5 py-0 whitespace-nowrap">
                                {shortcut.scope}
                              </Badge>
                            </div>
                            <p className="text-xs sm:text-sm text-muted-foreground">{shortcut.description}</p>
                          </div>
                          <div className="flex items-center gap-1 self-start sm:self-center">
                            {shortcut.keys.map((key, keyIndex) => (
                              <span key={keyIndex} className="flex items-center">
                                <Badge variant="secondary" className="font-mono px-2 py-1 sm:px-3 text-xs sm:text-sm whitespace-nowrap">
                                  {key}
                                </Badge>
                                {keyIndex < shortcut.keys.length - 1 && (
                                  <span className="mx-1 text-muted-foreground">+</span>
                                )}
                              </span>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              );
            })}

            {filteredShortcuts.length === 0 && (
              <Card>
                <CardContent className="py-12 text-center">
                  <Search className="h-12 w-12 mx-auto mb-4 text-muted-foreground opacity-50" />
                  <p className="text-muted-foreground">
                    Tidak ada shortcut yang cocok dengan pencarian &quot;{searchQuery}&quot;
                  </p>
                </CardContent>
              </Card>
            )}

            {/* Tips */}
            <Card className="mb-8 border-2 border-primary/20">
              <CardHeader>
                <CardTitle>Pro Tips</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2 text-sm">
                  <li className="flex items-start gap-2">
                    <span className="text-primary mt-1">•</span>
                    <span>
                      Satset menggunakan <strong>auto-save</strong> — setiap perubahan langsung tersimpan, tidak perlu <Badge variant="secondary" className="font-mono mx-1">Ctrl + S</Badge>.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-primary mt-1">•</span>
                    <span>
                      Gunakan <Badge variant="secondary" className="font-mono mx-1">Alt + A</Badge> untuk masuk fullscreen dan fokus tanpa gangguan.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-primary mt-1">•</span>
                    <span>
                      Shortcut formatting (Bold, Italic, Underline) hanya bekerja saat <strong>Rich Text mode</strong> aktif. Toggle dengan <Badge variant="secondary" className="font-mono mx-1">Ctrl + Shift + M</Badge>.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-primary mt-1">•</span>
                    <span>Export cheatsheet ini untuk referensi offline.</span>
                  </li>
                </ul>
              </CardContent>
            </Card>

            {/* Back Button */}
            <div className="flex justify-center">
              <Button onClick={() => navigate('/app')} size="lg">
                Kembali ke Beranda
              </Button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default Shortcuts;
