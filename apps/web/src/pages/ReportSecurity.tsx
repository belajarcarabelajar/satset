/**
 * @file Security vulnerability reporting page.
 *
 * @route /report-security
 * @access Public
 * @exports ReportSecurity — Default page component with responsible disclosure guidelines and contact channels.
 * @see Security.tsx for the general security architecture documentation page.
 */
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { ArrowLeft, Send, ShieldAlert, CheckCircle2, Clock, Scale } from "lucide-react";
import { useNavigate } from "react-router";
import { Helmet } from "react-helmet-async";

/**
 * Security vulnerability reporting page component.
 *
 * Explains the responsible disclosure policy, acceptable disclosure timelines,
 * out-of-scope categories, and the preferred contact channel for reporting
 * security vulnerabilities in Satset Notetaking.
 *
 * @route /report-security
 * @returns The ReportSecurity page UI.
 */
const ReportSecurity = () => {
    const navigate = useNavigate();

    const siteUrl = "https://satset.belajarcarabelajar.com";
    const pageUrl = `${siteUrl}/report-security`;
    const title = "Report Security Issue - Satset Note-taking";
    const description = "Panduan pelaporan kerentanan keamanan dan kebijakan responsible disclosure Satset Note-taking.";
    const imageUrl = "https://storage.googleapis.com/gpt-engineer-file-uploads/a0sdQp4s3gMMZYU4tiVFgibKXcv2/social-images/social-1763461850091-1f4dd.png";

    return (
        <>
            <Helmet>
                <title>{title}</title>
                <meta name="description" content={description} />
                <link rel="canonical" href={pageUrl} />
                <meta name="robots" content="noindex, follow" />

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
            </Helmet>

            <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
                <div className="container mx-auto px-4 py-8">
                    <div className="max-w-4xl mx-auto">
                        {/* Header */}
                        <div className="flex items-center gap-4 mb-8">
                            <Button
                aria-label="Halaman sebelumnya"
                                variant="ghost"
                                size="icon"
                                onClick={() => navigate(-1)}
                                className="h-10 w-10"
                            >
                                <ArrowLeft className="h-4 w-4" />
                            </Button>
                            <div>
                                <h1 className="text-3xl font-bold flex items-center gap-2">
                                    <ShieldAlert className="h-8 w-8 text-orange-600" />
                                    Report Security Vulnerability
                                </h1>
                                <p className="text-gray-600 dark:text-gray-400">
                                    Help us make Satset Note-taking safer for everyone.
                                </p>
                            </div>
                        </div>

                        <div className="grid gap-6">
                            {/* Introduction */}
                            <Card>
                                <CardHeader>
                                    <CardTitle>Responsible Disclosure Policy</CardTitle>
                                    <CardDescription>
                                        Kami sangat menghargai komunitas keamanan dan peneliti yang membantu kami mengidentifikasi dan memperbaiki kerentanan.
                                        Kami berkomitmen untuk bekerja sama dengan Anda.
                                    </CardDescription>
                                </CardHeader>
                                <CardContent className="space-y-4">
                                    <p className="text-sm text-gray-700 dark:text-gray-300">
                                        Jika Anda menemukan masalah keamanan di Satset Note-taking, kami mohon agar Anda melaporkannya kepada kami terlebih dahulu sebelum mempublikasikannya secara luas.
                                    </p>

                                    <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
                                        <h3 className="font-semibold text-blue-800 dark:text-blue-300 mb-2 flex items-center gap-2">
                                            <Scale className="h-4 w-4" />
                                            Safe Harbor (Perlindungan Hukum)
                                        </h3>
                                        <p className="text-sm text-gray-700 dark:text-gray-300">
                                            Kami <strong>tidak akan mengambil tindakan hukum</strong> terhadap peneliti keamanan yang:
                                        </p>
                                        <ul className="list-disc list-inside text-sm text-gray-600 dark:text-gray-400 mt-2 space-y-1 ml-2">
                                            <li>Bertindak dengan itikad baik (good faith) untuk tujuan perbaikan.</li>
                                            <li>Tidak mengakses atau memodifikasi data pengguna lain tanpa izin.</li>
                                            <li>Tidak merusak sistem atau layanan kami (cth: DoS attack).</li>
                                            <li>Memberikan kami waktu yang wajar untuk memperbaiki masalah sebelum publikasi.</li>
                                        </ul>
                                    </div>
                                </CardContent>
                            </Card>

                            {/* Reporting Guidelines */}
                            <Card>
                                <CardHeader>
                                    <CardTitle>How to Report</CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-6">
                                    <div>
                                        <h3 className="font-semibold mb-2">Step 1: Prepare Your Report</h3>
                                        <p className="text-sm text-gray-600 dark:text-gray-400 mb-3">
                                            Laporan yang berkualitas membantu kami memperbaiki masalah lebih cepat. Harap sertakan:
                                        </p>
                                        <ul className="space-y-2">
                                            <li className="flex gap-2 text-sm text-gray-700 dark:text-gray-300">
                                                <CheckCircle2 className="h-5 w-5 text-green-600 shrink-0" />
                                                <span><strong>Deskripsi Vulnerability:</strong> Apa masalahnya dan di mana lokasinya?</span>
                                            </li>
                                            <li className="flex gap-2 text-sm text-gray-700 dark:text-gray-300">
                                                <CheckCircle2 className="h-5 w-5 text-green-600 shrink-0" />
                                                <span><strong>Steps to Reproduce:</strong> Langkah-langkah detail untuk mereproduksi bug.</span>
                                            </li>
                                            <li className="flex gap-2 text-sm text-gray-700 dark:text-gray-300">
                                                <CheckCircle2 className="h-5 w-5 text-green-600 shrink-0" />
                                                <span><strong>Impact:</strong> Seberapa parah dampaknya terhadap keamanan user/sistem?</span>
                                            </li>
                                            <li className="flex gap-2 text-sm text-gray-700 dark:text-gray-300">
                                                <CheckCircle2 className="h-5 w-5 text-green-600 shrink-0" />
                                                <span><strong>Proof of Concept (PoC):</strong> Screenshot, video, atau script (jika aman).</span>
                                            </li>
                                        </ul>
                                    </div>

                                    <div>
                                        <h3 className="font-semibold mb-2">Step 2: Submit via Email</h3>
                                        <div className="bg-gray-100 dark:bg-gray-800 p-4 rounded-lg flex flex-col md:flex-row items-center justify-between gap-4">
                                            <div className="text-center md:text-left">
                                                <p className="text-sm font-medium text-gray-500 dark:text-gray-400">Security Team Contact</p>
                                                <p className="text-lg font-mono font-bold select-all">iwan@belajarcarabelajar.com</p>
                                            </div>
                                            <Button asChild className="w-full md:w-auto">
                                                <a href="mailto:iwan@belajarcarabelajar.com?subject=[SECURITY REPORT] Vulnerability in Satset Note-taking">
                                                    <Send className="mr-2 h-4 w-4" />
                                                    Kirim Laporan
                                                </a>
                                            </Button>
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>

                            {/* Timeline */}
                            <Card>
                                <CardHeader>
                                    <CardTitle className="flex items-center gap-2">
                                        <Clock className="h-5 w-5 text-blue-600" />
                                        Response Timeline
                                    </CardTitle>
                                </CardHeader>
                                <CardContent>
                                    <div className="space-y-4">
                                        <div className="flex gap-4">
                                            <div className="w-24 font-semibold text-sm shrink-0">24-48 Jam</div>
                                            <div className="text-sm text-gray-600 dark:text-gray-400">
                                                Konfirmasi penerimaan laporan (Acknowledgment).
                                            </div>
                                        </div>
                                        <div className="flex gap-4">
                                            <div className="w-24 font-semibold text-sm shrink-0">1 Minggu</div>
                                            <div className="text-sm text-gray-600 dark:text-gray-400">
                                                Validasi vulnerability dan estimasi waktu perbaikan (Triage).
                                            </div>
                                        </div>
                                        <div className="flex gap-4">
                                            <div className="w-24 font-semibold text-sm shrink-0">Selesai</div>
                                            <div className="text-sm text-gray-600 dark:text-gray-400">
                                                Deployment fix ke production dan konfirmasi kepada pelapor.
                                            </div>
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>

                            {/* Back Button */}
                            <div className="flex justify-center mt-4">
                                <Button variant="outline" onClick={() => navigate('/security')}>
                                    Kembali ke Security Deep Dive
                                </Button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </>
    );
};

export default ReportSecurity;
