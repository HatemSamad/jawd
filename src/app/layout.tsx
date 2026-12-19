import type { Metadata } from "next";
import { Amiri_Quran, Baloo_Bhaijaan_2 } from "next/font/google";
import "./globals.css";
import { LangProvider } from "@/lib/i18n";
import Nav from "@/components/Nav";
import Sky from "@/components/Sky";

const amiri = Amiri_Quran({ weight: "400", subsets: ["arabic"], variable: "--font-amiri-quran" });
const baloo = Baloo_Bhaijaan_2({ weight: ["500", "600", "700", "800"], subsets: ["arabic", "latin"], variable: "--font-baloo" });

export const metadata: Metadata = {
  title: "Jawd · جود: AI tajweed coach",
  description: "A gamified tajweed coach: the camera checks your mouth shapes, the mic checks your madd, ghunnah, qalqalah and waqf, and AI corrects your Al-Fatiha.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" dir="ltr">
      <body className={`${amiri.variable} ${baloo.variable} antialiased min-h-screen`}>
        <Sky />
        <LangProvider>
          <Nav />
          <main className="mx-auto max-w-5xl px-4 pb-28">{children}</main>
        </LangProvider>
      </body>
    </html>
  );
}
