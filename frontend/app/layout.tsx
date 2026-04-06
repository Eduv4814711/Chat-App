import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Friends Chat",
  description: "Simple private 1-on-1 chat",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
