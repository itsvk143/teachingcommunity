import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import AuthProvider from "@/components/AuthProvider";
import Header from "@/components/Header";
import { getSiteUrl } from "@/lib/siteUrl";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const siteUrl = getSiteUrl();

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Teaching Community | India's Education Network",
    template: "%s | Teaching Community",
  },
  description:
    "Connect with verified Teachers, Non-Teaching Staff, Coaching Institutes, Schools, Job Consultants, and Home Tutors across India.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "Teaching Community | India's Education Network",
    description:
      "Connect with verified Teachers, Non-Teaching Staff, Coaching Institutes, Schools, Job Consultants, and Home Tutors across India.",
    type: "website",
    siteName: "Teaching Community",
  },
  twitter: {
    card: "summary_large_image",
    title: "Teaching Community",
    description:
      "Connect with verified Teachers, Coaching Institutes, Schools, and Home Tutors.",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <AuthProvider>
          <Header />
          {children}
        </AuthProvider>
      </body>
    </html>
  );
}
