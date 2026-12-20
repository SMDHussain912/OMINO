import { NativePushRegistration } from "@/components/NativePushRegistration";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import { OminoProvider } from "@/components/OminoProvider";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "OMINO",
  description: "OMINO",
  icons: { icon: "/omino-mark.svg", shortcut: "/omino-mark.svg", apple: "/omino-mark.svg" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#F6F8FA] text-[#14181F]">
        <OminoProvider><NativePushRegistration />{children}</OminoProvider>
      </body>
    </html>
  );
}
