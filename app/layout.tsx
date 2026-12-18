import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ASIL AL TAWOOK | أصيل الطاووق",
  description: "Order your favourite tawook from ASIL AL TAWOOK.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
