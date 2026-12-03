/**
 * @file Public guide for saving notes from AI agents into the agent inbox.
 *
 * @route /panduan/agen-ai
 * @access Public.
 * @see docs/AGENT_API.md for the protocol this page describes.
 */
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AGENT_CLI_COMMAND, AGENT_CLI_PACKAGE, AGENT_MCP_PACKAGE, AGENT_MCP_SERVER } from "@/lib/agentPackages";
import { Helmet } from "react-helmet-async";
import {
    ArrowLeft,
    ArrowRight,
    Bell,
    Bot,
    CheckCircle2,
    EyeOff,
    KeyRound,
    Link2,
    ListChecks,
    Plug,
    ShieldCheck,
    Wrench,
    XCircle,
} from "lucide-react";
import { Link, useNavigate } from "react-router";
import type { ReactNode } from "react";

const CLI = AGENT_CLI_COMMAND;

const HARNESSES: { name: string; label: string }[] = [
    { name: "claude-code", label: "Claude Code" },
    { name: "codex", label: "Codex CLI" },
    { name: "opencode", label: "OpenCode" },
    { name: "cursor", label: "Cursor" },
    { name: "antigravity", label: "Antigravity" },
    { name: "gemini", label: "Gemini CLI" },
    { name: "vscode", label: "VS Code Copilot" },
];

const MCP_CONFIG = JSON.stringify(
    { mcpServers: { satset: AGENT_MCP_SERVER } },
    null,
    2,
);

const ERROR_CODES: { codes: string[]; meaning: string; action: string }[] = [
    {
        codes: ["not_paired", "bad_pairing"],
        meaning: "Mesin agen belum dipasangkan, atau string pairing tidak terbaca.",
        action: `Buat string pairing baru di halaman Integrasi, lalu jalankan ${CLI} pair - di mesin agen.`,
    },
    {
        codes: ["invalid_key", "key_revoked", "key_expired"],
        meaning: "Kunci API agen tidak berlaku lagi: tidak dikenal, sudah dicabut, atau sudah kedaluwarsa.",
        action: "Pasangkan ulang agen dari halaman Integrasi.",
    },
    {
        codes: ["plan_required"],
        meaning: "Menyimpan dari agen butuh paket Pro atau Team.",
        action: "Tingkatkan paket Anda ke Pro atau Team.",
    },
    {
        codes: ["inbox_key_rotated"],
        meaning: "Kunci inbox sudah Anda ganti, jadi pairing lama tidak berlaku.",
        action: "Pasangkan ulang setiap agen.",
    },
    {
        codes: ["rate_limited"],
        meaning: "Lebih dari 30 penyimpanan dalam satu menit.",
        action: "Tunggu satu menit, lalu coba lagi.",
    },
    {
        codes: ["inbox_full"],
        meaning: "Sudah ada 500 catatan yang menunggu diimpor.",
        action: "Impor catatan dari lonceng notifikasi, lalu coba lagi.",
    },
    {
        codes: ["too_large"],
        meaning: "Catatan lebih dari sekitar 256 KB setelah disegel.",
        action: "Pecah menjadi beberapa catatan yang lebih kecil.",
    },
    {
        codes: ["bad_envelope"],
        meaning: "Agen mengirim catatan dalam format yang rusak.",
        action: "Klien agen sudah usang. Ganti entri satset di konfigurasi MCP harness dengan blok di bagian Manual halaman ini, lalu mulai ulang harness.",
    },
    {
        codes: ["network_error"],
        meaning: "Server Satset tidak bisa dihubungi.",
        action: "Periksa koneksi dan coba lagi nanti.",
    },
];

const CodeBlock = ({ children, testId }: { children: string; testId?: string }) => (
    <pre className="bg-gray-100 dark:bg-gray-800 rounded-lg p-3 text-sm overflow-x-auto">
        <code data-testid={testId}>{children}</code>
    </pre>
);

const InlineCode = ({ children }: { children: string }) => (
    <code className="bg-gray-100 dark:bg-gray-800 px-1 rounded text-xs">{children}</code>
);

const Step = ({ number, title, children }: { number: number; title: string; children: ReactNode }) => (
    <div className="flex gap-4 items-start">
        <div className="shrink-0 w-8 h-8 rounded-full bg-violet-100 dark:bg-violet-900/50 flex items-center justify-center text-violet-600 font-bold text-sm">
            {number}
        </div>
        <div className="min-w-0 flex-1 space-y-2">
            <h4 className="font-semibold">{title}</h4>
            {children}
        </div>
    </div>
);

/**
 * Public guide page for the agent inbox: pairing, harness setup, import, privacy and errors.
 *
 * @route /panduan/agen-ai
 * @returns The AgenAiGuide page UI.
 */
const AgenAiGuide = () => {
    const navigate = useNavigate();

    const siteUrl = "https://satset.belajarcarabelajar.com";
    const pageUrl = `${siteUrl}/panduan/agen-ai`;
    const title = "Panduan Agen AI - Satset Note-taking";
    const description =
        "Simpan catatan dari Claude Code, Codex, OpenCode, Cursor, Antigravity, Gemini CLI, dan VS Code Copilot ke Satset. Catatan disegel di mesin agen, server hanya menyimpan ciphertext, dan agen tidak bisa membaca catatan Anda.";

    return (
        <>
            <Helmet>
                <title>{title}</title>
                <meta name="description" content={description} />
                <link rel="canonical" href={pageUrl} />

                <meta property="og:type" content="website" />
                <meta property="og:url" content={pageUrl} />
                <meta property="og:title" content={title} />
                <meta property="og:description" content={description} />
                <meta property="og:locale" content="id_ID" />

                <meta name="twitter:card" content="summary" />
                <meta name="twitter:url" content={pageUrl} />
                <meta name="twitter:title" content={title} />
                <meta name="twitter:description" content={description} />
                <meta name="twitter:creator" content="@belajarcarabelajar" />

                <script type="application/ld+json">
                    {JSON.stringify({
                        "@context": "https://schema.org",
                        "@type": "WebPage",
                        name: title,
                        description,
                        url: pageUrl,
                        inLanguage: "id-ID",
                        isPartOf: { "@type": "WebSite", name: "Satset Note-taking", url: siteUrl },
                    })}
                </script>
            </Helmet>

            <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
                <div className="container mx-auto px-4 py-8">
                    <div className="max-w-4xl mx-auto">
                        <div className="flex items-center gap-4 mb-8">
                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => navigate(-1)}
                                className="h-10 w-10"
                                aria-label="Kembali"
                            >
                                <ArrowLeft className="h-4 w-4" />
                            </Button>
                            <div>
                                <h1 className="text-3xl font-bold">Simpan catatan dari agen AI ke Satset</h1>
                                <p className="text-gray-600 dark:text-gray-400">
                                    Hubungkan Claude Code, Codex, OpenCode, Cursor, Antigravity, Gemini CLI, atau VS Code Copilot ke inbox agen Anda.
                                </p>
                            </div>
                        </div>

                        <Card className="mb-8">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    <Bot className="h-5 w-5 text-violet-600" />
                                    Apa itu inbox agen?
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-3 text-sm text-gray-600 dark:text-gray-400">
                                <p>
                                    Agen AI bisa menyimpan catatan ke inbox agen di akun Satset Anda, misalnya ringkasan, keputusan, atau hasil kerja.
                                    Aksesnya hanya menulis: agen tidak bisa membaca, mencari, atau menampilkan daftar catatan Anda.
                                </p>
                                <p>
                                    Setiap catatan disegel di mesin agen dengan kunci publik inbox Anda sebelum dikirim. Server hanya menyimpan ciphertext
                                    sampai Anda mengimpornya dari lonceng notifikasi di aplikasi web.
                                </p>
                            </CardContent>
                        </Card>

                        <Card className="mb-8">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    <ListChecks className="h-5 w-5 text-violet-600" />
                                    Yang Anda butuhkan
                                </CardTitle>
                            </CardHeader>
                            <CardContent>
                                <ul className="space-y-2 text-sm text-gray-600 dark:text-gray-400">
                                    <li className="flex items-start gap-2">
                                        <CheckCircle2 className="h-4 w-4 text-green-500 mt-0.5 shrink-0" />
                                        Paket Pro atau Team.
                                    </li>
                                    <li className="flex items-start gap-2">
                                        <CheckCircle2 className="h-4 w-4 text-green-500 mt-0.5 shrink-0" />
                                        Catatan sudah dibuka di aplikasi web (passphrase sudah dimasukkan).
                                    </li>
                                    <li className="flex items-start gap-2">
                                        <CheckCircle2 className="h-4 w-4 text-green-500 mt-0.5 shrink-0" />
                                        Bun di mesin agen (lihat bun.sh) untuk menjalankan <InlineCode>bunx</InlineCode>.
                                    </li>
                                </ul>
                            </CardContent>
                        </Card>

                        <Card className="mb-8">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    <Link2 className="h-5 w-5 text-violet-600" />
                                    Pasangkan agen
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-6 text-sm text-gray-600 dark:text-gray-400">
                                <Step number={1} title="Buat string pairing di aplikasi web">
                                    <p>
                                        Buka halaman Integrasi, cari kartu <strong>Agen AI</strong>, lalu tekan <strong>Hubungkan agen</strong>.
                                        Aplikasi menampilkan string pairing satu kali saja, bersama fingerprint kunci inbox Anda.
                                    </p>
                                    <p>String pairing berisi kunci API. Perlakukan sebagai rahasia dan jangan dibagikan.</p>
                                </Step>
                                <Step number={2} title="Tempel string di mesin agen">
                                    <p>Jalankan perintah ini, lalu tempel string pairing saat diminta:</p>
                                    <CodeBlock>{`${CLI} pair -`}</CodeBlock>
                                </Step>
                                <Step number={3} title="Cocokkan fingerprint">
                                    <p>Tampilkan status pairing dan bandingkan fingerprint dengan yang tampil di aplikasi web. Keduanya harus sama persis.</p>
                                    <CodeBlock>{`${CLI} status`}</CodeBlock>
                                </Step>
                            </CardContent>
                        </Card>

                        <Card className="mb-8">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    <Plug className="h-5 w-5 text-violet-600" />
                                    Hubungkan harness
                                </CardTitle>
                                <CardDescription>
                                    <InlineCode>{AGENT_CLI_PACKAGE}</InlineCode> dan <InlineCode>{AGENT_MCP_PACKAGE}</InlineCode> tidak ada di npm. Perintah di halaman ini mengambilnya dari rilis GitHub Satset
                                    dan menjalankannya dengan Bun. Paket npm bernama <InlineCode>satset</InlineCode> saja adalah paket lain yang tidak terkait.
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-6 text-sm text-gray-600 dark:text-gray-400">
                                <div className="space-y-2">
                                    <h4 className="font-semibold text-gray-900 dark:text-gray-100">Otomatis dengan init</h4>
                                    <p>
                                        Perintah ini menambahkan server MCP Satset ke konfigurasi harness. Tambahkan <InlineCode>--project</InlineCode> untuk
                                        menulis file proyek di folder saat ini. Mulai ulang harness setelahnya.
                                    </p>
                                    <CodeBlock>{`${CLI} init <harness> [--project]`}</CodeBlock>
                                    <ul className="grid sm:grid-cols-2 gap-2">
                                        {HARNESSES.map((h) => (
                                            <li key={h.name} className="flex items-center gap-2">
                                                <InlineCode>{h.name}</InlineCode>
                                                <span>{h.label}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                                <div className="space-y-2">
                                    <h4 className="font-semibold text-gray-900 dark:text-gray-100">Manual</h4>
                                    <p>Tambahkan blok ini ke konfigurasi MCP harness Anda:</p>
                                    <CodeBlock testId="mcp-config">{MCP_CONFIG}</CodeBlock>
                                    <p>
                                        Agen lalu mendapat dua tool: <InlineCode>satset_save_note</InlineCode> (judul, isi, dan label opsional)
                                        dan <InlineCode>satset_status</InlineCode>.
                                    </p>
                                </div>
                                <div className="space-y-2">
                                    <h4 className="font-semibold text-gray-900 dark:text-gray-100">Tanpa MCP, lewat CLI</h4>
                                    <p>Simpan file Markdown, atau kirim teks lewat stdin:</p>
                                    <CodeBlock>{`${CLI} save --title "Keputusan rilis" --labels kerja,keputusan catatan.md`}</CodeBlock>
                                </div>
                            </CardContent>
                        </Card>

                        <Card className="mb-8">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    <Bell className="h-5 w-5 text-violet-600" />
                                    Impor dari lonceng notifikasi
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-3 text-sm text-gray-600 dark:text-gray-400">
                                <p>
                                    Catatan dari agen menunggu di inbox agen. Jumlahnya tampil di lonceng notifikasi aplikasi web. Buka lonceng, lalu impor
                                    dari bagian <strong>Inbox agen</strong> selagi catatan Anda terbuka. Catatan yang tidak Anda inginkan bisa dibuang di sana.
                                </p>
                                <p>Setelah diimpor, catatan agen menjadi catatan biasa yang terenkripsi seperti catatan Anda yang lain.</p>
                            </CardContent>
                        </Card>

                        <Card className="mb-8">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    <ShieldCheck className="h-5 w-5 text-violet-600" />
                                    Yang bisa dan tidak bisa dilihat server
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="grid md:grid-cols-2 gap-6 text-sm text-gray-600 dark:text-gray-400">
                                <div className="space-y-2">
                                    <h4 className="font-semibold text-gray-900 dark:text-gray-100">Tidak bisa dilihat</h4>
                                    <ul className="space-y-2">
                                        <li className="flex items-start gap-2">
                                            <EyeOff className="h-4 w-4 text-green-500 mt-0.5 shrink-0" />
                                            Judul, isi, label, dan sumber catatan sebelum diimpor. Semuanya ada di dalam amplop yang disegel.
                                        </li>
                                    </ul>
                                </div>
                                <div className="space-y-2">
                                    <h4 className="font-semibold text-gray-900 dark:text-gray-100">Bisa dilihat</h4>
                                    <ul className="space-y-2">
                                        <li className="flex items-start gap-2">
                                            <XCircle className="h-4 w-4 text-amber-500 mt-0.5 shrink-0" />
                                            Ukuran dan waktu tiba setiap catatan.
                                        </li>
                                        <li className="flex items-start gap-2">
                                            <XCircle className="h-4 w-4 text-amber-500 mt-0.5 shrink-0" />
                                            Kunci API yang menulisnya, jadi juga akun pemiliknya.
                                        </li>
                                        <li className="flex items-start gap-2">
                                            <XCircle className="h-4 w-4 text-amber-500 mt-0.5 shrink-0" />
                                            Kunci publik inbox dan id kuncinya.
                                        </li>
                                        <li className="flex items-start gap-2">
                                            <XCircle className="h-4 w-4 text-amber-500 mt-0.5 shrink-0" />
                                            Waktu terakhir kunci dipakai dan jumlah permintaan per menit.
                                        </li>
                                        <li className="flex items-start gap-2">
                                            <XCircle className="h-4 w-4 text-amber-500 mt-0.5 shrink-0" />
                                            Label catatan setelah diimpor, karena Satset menyimpan label tanpa enkripsi.
                                        </li>
                                    </ul>
                                </div>
                            </CardContent>
                        </Card>

                        <Card className="mb-8">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    <Wrench className="h-5 w-5 text-violet-600" />
                                    Mengatasi masalah
                                </CardTitle>
                                <CardDescription>Agen dan CLI melaporkan kode berikut saat penyimpanan gagal.</CardDescription>
                            </CardHeader>
                            <CardContent>
                                <Table className="min-w-[36rem]">
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Kode</TableHead>
                                            <TableHead>Artinya</TableHead>
                                            <TableHead>Yang perlu dilakukan</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {ERROR_CODES.map((row) => (
                                            <TableRow key={row.codes.join(",")}>
                                                <TableCell className="align-top">
                                                    <div className="flex flex-col gap-1">
                                                        {row.codes.map((code) => (
                                                            <InlineCode key={code}>{code}</InlineCode>
                                                        ))}
                                                    </div>
                                                </TableCell>
                                                <TableCell className="align-top">{row.meaning}</TableCell>
                                                <TableCell className="align-top">{row.action}</TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </CardContent>
                        </Card>

                        <Card className="mb-8">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    <KeyRound className="h-5 w-5 text-violet-600" />
                                    Ganti kunci inbox dan cabut akses
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-3 text-sm text-gray-600 dark:text-gray-400">
                                <p>
                                    Kunci inbox hanya bisa diganti saat inbox agen kosong, karena catatan yang disegel dengan kunci lama tidak bisa dibuka lagi.
                                    Impor atau buang semua catatan yang menunggu lebih dulu, lalu tekan Ganti kunci inbox di kartu Agen AI pada halaman Integrasi. Setelah kunci diganti, setiap agen harus dipasangkan ulang.
                                </p>
                                <p>
                                    Untuk menghentikan satu agen, cabut kunci API Agent miliknya di bagian API Keys. Agen itu langsung tidak bisa menyimpan lagi.
                                </p>
                            </CardContent>
                        </Card>

                        <Card>
                            <CardContent className="text-center py-8">
                                <h3 className="text-xl font-semibold mb-2">Siap menghubungkan agen?</h3>
                                <p className="text-gray-600 dark:text-gray-400 mb-6">
                                    Buka halaman Integrasi dan tekan Hubungkan agen di kartu Agen AI.
                                </p>
                                <Button size="lg" className="bg-violet-600 hover:bg-violet-700" asChild>
                                    <Link to="/app/integrations">
                                        <ArrowRight className="h-5 w-5 mr-2" />
                                        Buka Integrasi
                                    </Link>
                                </Button>
                            </CardContent>
                        </Card>
                    </div>
                </div>
            </div>
        </>
    );
};

export default AgenAiGuide;
