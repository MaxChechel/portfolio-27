import type { Metadata } from "next";
import { Geist_Mono, Inter } from "next/font/google";
import { MascotLoader } from "@/components/mascot/MascotLoader";
import { Floor } from "@/components/ui/Floor";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Max Chechel, design engineer",
  description: "I design interfaces and build them myself.",
};

// Applies a saved theme before first paint. Without one, light-dark() in the
// tokens follows the system setting.
const themeScript = `try{const t=localStorage.getItem("theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${geistMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh bg-ground font-sans text-body text-ink">
        {children}
        <Floor />
        <MascotLoader />
      </body>
    </html>
  );
}
