import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Agilisium Video Evaluation",
  description: "AI-powered candidate video assessment using Qwen2.5VL:3B, Whisper, OpenCV, and MediaPipe",
  icons: {
    icon: "/favicon.ico",
    apple: "/favicon.ico",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body>{children}</body>
    </html>
  );
}
