import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Script from "next/script";
import { siteUrl } from "@/lib/site/url";
import { ErrorReporter } from "@/components/monitoring/ErrorReporter";

/** Privacy-friendly page analytics (no cookies), only when a Plausible site is configured. */
const PLAUSIBLE = process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN;
const PLAUSIBLE_HOST = process.env.NEXT_PUBLIC_PLAUSIBLE_HOST || "https://plausible.io";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: siteUrl(),
  applicationName: "DrillSim",
  title: {
    template: "%s · DrillSim",
    default: "DrillSim · Drilling Engineering Simulator",
  },
  description:
    "Interactive drilling engineering simulations and a full learning center: live rig simulator, scored kick drills and hazard hunts, well control kill sheets, hydraulics, trajectory, torque & drag, casing design, pore pressure, cementing and more.",
  openGraph: { type: "website", siteName: "DrillSim" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0b0c0e" },
    { media: "(prefers-color-scheme: light)", color: "#f4f4f1" },
  ],
};

const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem("theme");if(t!=="light"&&t!=="dark"){t="dark"}document.documentElement.setAttribute("data-theme",t)}catch(e){}})()`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme="dark"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-dvh">
        {children}
        <ErrorReporter />
        {PLAUSIBLE && <Script defer data-domain={PLAUSIBLE} src={`${PLAUSIBLE_HOST}/js/script.js`} strategy="afterInteractive" />}
      </body>
    </html>
  );
}
