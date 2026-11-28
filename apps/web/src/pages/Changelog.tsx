/**
 * @file Changelog page displaying the project's release history.
 *
 * @route /changelog
 * @access Public
 * @exports Changelog — Default page component that parses and renders CHANGELOG.md.
 * @see src/lib/parseChangelog.ts for the Markdown parsing utility.
 * @see CHANGELOG.md for the raw release notes source.
 */
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowLeft, Sparkles, Bug, Zap, Shield, Plus, Settings, Rocket } from "lucide-react";
import { useNavigate } from "react-router";
import { Helmet } from "react-helmet-async";
import { Badge } from "@/components/ui/badge";
import { BackToTop } from "@/components/ui/back-to-top";
import changelogRaw from '../../../../CHANGELOG.md?raw';
import { parseChangelog } from '@/lib/parseChangelog';

const changelog = parseChangelog(changelogRaw);

/**
 * Changelog page component.
 *
 * Parses the root `CHANGELOG.md` file at build time via `parseChangelog` and
 * renders each release entry with categorised change lists (features, fixes,
 * improvements, security). Includes SEO metadata and a back-navigation button.
 *
 * @route /changelog
 * @returns The Changelog page UI.
 */
const Changelog = () => {
  const navigate = useNavigate();

  const siteUrl = "https://satset.belajarcarabelajar.com";
  const pageUrl = `${siteUrl}/changelog`;
  const title = "Changelog - Satset Note-taking";
  const description = "Release notes dan update history Satset Note-taking. Lihat fitur baru, improvements, dan bug fixes di setiap versi.";
  const imageUrl = "https://storage.googleapis.com/gpt-engineer-file-uploads/a0sdQp4s3gMMZYU4tiVFgibKXcv2/social-images/social-1763461850091-1f4dd.png";

  /** Convert **bold** and `code` markdown in a string to JSX elements */
  const renderFormattedText = (text: string) => {
    const parts = text.split(/(\*\*.*?\*\*|`[^`]+`)/g);
    return parts.map((part, index) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return <strong key={index} className="font-semibold">{part.slice(2, -2)}</strong>;
      }
      if (part.startsWith('`') && part.endsWith('`')) {
        return <code key={index} className="px-1 py-0.5 bg-gray-100 dark:bg-gray-800 rounded text-xs font-mono">{part.slice(1, -1)}</code>;
      }
      return part;
    });
  };

  /** Render a list of changelog items with sub-item visual hierarchy */
  const renderItems = (items: string[]) => (
    <ul className="space-y-1 ml-4 list-disc">
      {items.map((item, i) => {
        const isSubItem = item.startsWith('\t');
        const displayText = isSubItem ? item.slice(1) : item;
        return (
          <li
            key={i}
            className={`text-sm ${isSubItem
                ? 'ml-5 text-gray-500 dark:text-gray-400 list-[circle]'
                : 'text-gray-700 dark:text-gray-300'
              }`}
          >
            {renderFormattedText(displayText)}
          </li>
        );
      })}
    </ul>
  );

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case "feature":
        return <Plus className="h-4 w-4" />;
      case "improvement":
        return <Zap className="h-4 w-4" />;
      case "bugfix":
        return <Bug className="h-4 w-4" />;
      case "security":
        return <Shield className="h-4 w-4" />;
      default:
        return <Settings className="h-4 w-4" />;
    }
  };

  const getCategoryColor = (category: string) => {
    switch (category) {
      case "feature":
        return "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300";
      case "improvement":
        return "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300";
      case "bugfix":
        return "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300";
      case "security":
        return "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300";
      default:
        return "bg-gray-100 text-gray-800 dark:bg-gray-900/30 dark:text-gray-300";
    }
  };

  const getCategoryLabel = (category: string) => {
    switch (category) {
      case "feature":
        return "New Features";
      case "improvement":
        return "Improvements";
      case "bugfix":
        return "Bug Fixes";
      case "security":
        return "Security";
      default:
        return category;
    }
  };

  const getVersionBadgeColor = (type: string) => {
    switch (type) {
      case "major":
        return "bg-red-500 text-white";
      case "minor":
        return "bg-blue-500 text-white";
      case "patch":
        return "bg-green-500 text-white";
      default:
        return "bg-gray-500 text-white";
    }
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
                  <Sparkles className="h-8 w-8 text-blue-600" />
                  Changelog
                </h1>
                <p className="text-gray-600 dark:text-gray-400">
                  Track our progress and see what's new
                </p>
              </div>
            </div>

            {/* Latest Version Highlight */}
            <Card className="mb-8 border-2 border-blue-500">
              <CardHeader>
                <div className="flex items-center justify-between mb-2">
                  <Badge className="bg-blue-500 text-white">Latest Release</Badge>
                  <Badge variant="outline">{changelog[0].date}</Badge>
                </div>
                <CardTitle className="text-2xl">Version {changelog[0].version}</CardTitle>
                <CardDescription>The latest and greatest from Satset Note-taking</CardDescription>
              </CardHeader>
              <CardContent>
                {changelog[0].changes.map((change, idx) => (
                  <div key={idx} className="mb-4 last:mb-0">
                    <div className="flex items-center gap-2 mb-2">
                      <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-sm font-semibold ${getCategoryColor(change.category)}`}>
                        {getCategoryIcon(change.category)}
                        {getCategoryLabel(change.category)}
                      </span>
                    </div>
                    {renderItems(change.items)}
                  </div>
                ))}
              </CardContent>
            </Card>

            {/* Version History */}
            <div className="space-y-6">
              <h2 className="text-2xl font-bold">Version History</h2>

              {changelog.slice(1).map((entry, index) => (
                <Card key={index}>
                  <CardHeader>
                    <div className="flex items-center justify-between mb-2">
                      <Badge className={getVersionBadgeColor(entry.type)}>
                        v{entry.version}
                      </Badge>
                      <span className="text-sm text-gray-600 dark:text-gray-400">{entry.date}</span>
                    </div>
                  </CardHeader>
                  <CardContent>
                    {entry.changes.map((change, idx) => (
                      <div key={idx} className="mb-4 last:mb-0">
                        <div className="flex items-center gap-2 mb-2">
                          <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-semibold ${getCategoryColor(change.category)}`}>
                            {getCategoryIcon(change.category)}
                            {getCategoryLabel(change.category)}
                          </span>
                        </div>
                        {renderItems(change.items)}
                      </div>
                    ))}
                  </CardContent>
                </Card>
              ))}
            </div>

            {/* Roadmap Preview */}
            <Card className="mt-8 border-2 border-purple-200 dark:border-purple-800">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Rocket className="h-6 w-6 text-purple-600" />
                  What's Coming Next
                </CardTitle>
                <CardDescription>Sneak peek at upcoming features</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  <div className="flex items-start gap-3 p-3 bg-purple-50 dark:bg-purple-900/20 rounded-lg">
                    <Sparkles className="h-5 w-5 text-purple-600 mt-0.5 shrink-0" />
                    <div>
                      <p className="font-semibold">Advanced Search</p>
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        Search with operators, filters, and saved searches
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 p-3 bg-purple-50 dark:bg-purple-900/20 rounded-lg">
                    <Sparkles className="h-5 w-5 text-purple-600 mt-0.5 shrink-0" />
                    <div>
                      <p className="font-semibold">Collaboration Features</p>
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        Share notes with E2EE (end-to-end encrypted sharing)
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 p-3 bg-purple-50 dark:bg-purple-900/20 rounded-lg">
                    <Sparkles className="h-5 w-5 text-purple-600 mt-0.5 shrink-0" />
                    <div>
                      <p className="font-semibold">Rich Media Support</p>
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        Images, links preview, and embedded content
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 p-3 bg-purple-50 dark:bg-purple-900/20 rounded-lg">
                    <Sparkles className="h-5 w-5 text-purple-600 mt-0.5 shrink-0" />
                    <div>
                      <p className="font-semibold">Templates System</p>
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        Pre-made templates for common note types
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 p-3 bg-purple-50 dark:bg-purple-900/20 rounded-lg">
                    <Sparkles className="h-5 w-5 text-purple-600 mt-0.5 shrink-0" />
                    <div>
                      <p className="font-semibold">Browser Extensions</p>
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        Quick note capture from any webpage
                      </p>
                    </div>
                  </div>
                </div>
                <p className="text-sm text-gray-600 dark:text-gray-400 mt-4 text-center">
                  Have suggestions? Email us: <a href="mailto:iwan@belajarcarabelajar.com" className="text-blue-600 hover:underline">iwan@belajarcarabelajar.com</a>
                </p>
              </CardContent>
            </Card>

            {/* Legend */}
            <Card className="mt-6">
              <CardHeader>
                <CardTitle className="text-lg">Version Types</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid md:grid-cols-3 gap-3 text-sm">
                  <div className="flex items-center gap-2">
                    <Badge className="bg-red-500 text-white">Major</Badge>
                    <span className="text-gray-600 dark:text-gray-400">Breaking changes</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge className="bg-blue-500 text-white">Minor</Badge>
                    <span className="text-gray-600 dark:text-gray-400">New features</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge className="bg-green-500 text-white">Patch</Badge>
                    <span className="text-gray-600 dark:text-gray-400">Bug fixes</span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Subscribe CTA */}
            <Card className="mt-6 border-2 border-blue-200 dark:border-blue-800">
              <CardContent className="pt-6 text-center">
                <h3 className="text-xl font-semibold mb-2">Stay Updated</h3>
                <p className="text-gray-600 dark:text-gray-400 mb-4">
                  Get notified about new features and updates
                </p>
                <div className="flex flex-wrap justify-center gap-3">
                  <Button variant="outline" onClick={() => navigate('/status')}>
                    System Status
                  </Button>
                  <Button variant="outline" onClick={() => navigate('/help')}>
                    Help Center
                  </Button>
                  <Button onClick={() => navigate('/')}>
                    Try Satset Now
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Back Button */}
            <div className="flex justify-center mt-8">
              <Button onClick={() => navigate('/')} size="lg">
                Kembali ke Beranda
              </Button>
            </div>
          </div>
        </div>
      </div>
      <BackToTop />
    </>
  );
};

export default Changelog;
