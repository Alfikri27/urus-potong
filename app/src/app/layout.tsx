import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Urus Potong — Potong Video YouTube & Lokal Full Otomatis",
  description:
    "Urus Potong membantu memotong video YouTube dan video lokal menjadi beberapa part secara penuh sampai detik terakhir dengan cepat dan rapi.",
  applicationName: "Urus Potong",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon-32.png", type: "image/png", sizes: "32x32" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    title: "Urus Potong",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#3E2723" },
    { media: "(prefers-color-scheme: dark)", color: "#180F0C" },
  ],
};

const themeInitScript = `
(function() {
  try {
    var stored = localStorage.getItem('urus-potong-theme');
    var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    if (stored === 'dark' || (!stored && prefersDark)) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-screen bg-[#FBF8F4] text-[#3E2723] antialiased transition-colors duration-200 dark:bg-[#180F0C] dark:text-[#FBF8F4]">
        {children}
      </body>
    </html>
  );
}
