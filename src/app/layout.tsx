import type { Metadata } from "next";
import { Amiri_Quran, IBM_Plex_Sans_Arabic } from "next/font/google";
import "./globals.css";
import { LangProvider } from "@/lib/i18n";
import Nav from "@/components/Nav";

const amiri = Amiri_Quran({ weight: "400", subsets: ["arabic"], variable: "--font-amiri-quran" });
const plex = IBM_Plex_Sans_Arabic({ weight: ["400", "600", "700"], subsets: ["arabic", "latin"], variable: "--font-plex" });

export const metadata: Metadata = {
  title: "Jawd · جود: AI tajweed coach",
  description: "Gamified tajweed practice: the camera checks your mouth shapes, the mic checks your madd, ghunnah, qalqalah and waqf.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" dir="ltr">
      <body className={`${amiri.variable} ${plex.variable} antialiased min-h-screen`}>
        <LangProvider>
          <Nav />
          <main className="mx-auto max-w-3xl px-4 pb-16">{children}</main>
        </LangProvider>
      </body>
    </html>
  );
}
