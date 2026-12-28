import type { Metadata } from "next";
import { Hind_Siliguri, Tiro_Bangla } from "next/font/google";
import "./globals.css";
import { ThemeScript } from "@/components/theme-script";

// Both families cover Bangla and English, so the two languages look like one site.
// Hind Siliguri for reading; Tiro Bangla, a traditional Bengali serif, for headings and the name.
const body = Hind_Siliguri({
  variable: "--font-body",
  subsets: ["bengali", "latin"],
  weight: ["400", "500", "600", "700"],
});

const heading = Tiro_Bangla({
  variable: "--font-heading",
  subsets: ["bengali", "latin"],
  weight: "400",
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  title: { default: "Shikorer Shondhane", template: "%s · Shikorer Shondhane" },
  description: "Our family tree, gatherings and memories.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme="light"
      suppressHydrationWarning
      className={`${body.variable} ${heading.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <ThemeScript />
        {children}
      </body>
    </html>
  );
}
