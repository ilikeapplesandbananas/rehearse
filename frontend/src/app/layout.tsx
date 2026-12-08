import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "rehearse. | AI Tech Interview Coach",
  description:
    "Turn your CV, target role, and real company interview research into focused voice mock interviews with verbatim speech telemetry and structured coaching.",
};

function buildContentSecurityPolicy(): string {
  const extraApi = (() => {
    const raw = process.env.NEXT_PUBLIC_API_URL?.trim();
    if (!raw) return "";
    try {
      return ` ${new URL(raw).origin}`;
    } catch {
      return "";
    }
  })();

  return [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "worker-src 'self' blob:",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob:",
    "media-src 'self' blob:",
    `connect-src 'self' http://localhost:8008 http://127.0.0.1:8008 https://generativelanguage.googleapis.com https://*.supabase.co wss://*.supabase.co${extraApi}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const csp = buildContentSecurityPolicy();
  return (
    <html lang="en" data-theme="dark">
      <head>
        <meta name="referrer" content="strict-origin-when-cross-origin" />
        <meta httpEquiv="Content-Security-Policy" content={csp} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="antialiased min-h-screen">{children}</body>
    </html>
  );
}
