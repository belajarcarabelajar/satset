/**
 * @file 404 Not Found fallback page.
 *
 * @route * (catch-all)
 * @access Public
 * @exports NotFound — Default page component shown when no matching route is found.
 */
import { useLocation } from "react-router";
import { useEffect } from "react";
import { Helmet } from "react-helmet-async";

/**
 * 404 Not Found page component.
 *
 * Renders a simple "page not found" message with a link back to the home
 * page. Logs the attempted path in development mode for debugging.
 *
 * @route * (catch-all — matched when no other route applies)
 * @returns The NotFound page UI.
 */
const NotFound = () => {
  const location = useLocation();

  const siteUrl = "https://satset.belajarcarabelajar.com";
  const title = "404 - Halaman Tidak Ditemukan | Satset Note-taking";
  const description = "Maaf, halaman yang Anda cari tidak ditemukan. Kembali ke halaman utama Satset Note-taking.";
  const imageUrl = "https://storage.googleapis.com/gpt-engineer-file-uploads/a0sdQp4s3gMMZYU4tiVFgibKXcv2/social-images/social-1763461850091-1f4dd.png";

  useEffect(() => {
    if (import.meta.env.DEV) {
       
      console.log("[ERROR]",
        '[NotFound] 404 Error: User attempted to access non-existent route:',
        location.pathname
      );
    }
  }, [location.pathname]);

  return (
    <>
      <Helmet>
        <title>{title}</title>
        <meta name="description" content={description} />
        <meta name="robots" content="noindex, nofollow" />

        {/* Open Graph */}
        <meta property="og:type" content="website" />
        <meta property="og:url" content={siteUrl} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <meta property="og:image" content={imageUrl} />
        <meta property="og:locale" content="id_ID" />

        {/* Twitter */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:url" content={siteUrl} />
        <meta name="twitter:title" content={title} />
        <meta name="twitter:description" content={description} />
        <meta name="twitter:image" content={imageUrl} />
        <meta name="twitter:creator" content="@belajarcarabelajar" />
      </Helmet>
      <div className="min-h-screen flex items-center justify-center bg-gray-100">
        <div className="text-center">
          <h1 className="text-4xl font-bold mb-4">404</h1>
          <p className="text-xl text-gray-600 mb-4">Oops! Page not found</p>
          <a href="/" className="text-blue-500 hover:text-blue-700 underline">
            Return to Home
          </a>
        </div>
      </div>
    </>
  );
};

export default NotFound;
