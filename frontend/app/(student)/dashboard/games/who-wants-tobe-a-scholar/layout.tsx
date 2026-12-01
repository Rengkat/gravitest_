import type { ReactNode } from "react";
import { Barlow, Barlow_Condensed, Cinzel, Share_Tech_Mono } from "next/font/google";
import "./scholar.css";

// The prototype's four typefaces. The CSS references these as --font-cinzel,
// --font-barlow, etc. (with the plain family names as fallbacks); before this
// layout existed none of them were actually loaded, so the game silently
// rendered in Georgia / system-ui.
const cinzel = Cinzel({ subsets: ["latin"], weight: ["700", "900"], variable: "--font-cinzel", display: "swap" });
const barlow = Barlow({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-barlow", display: "swap" });
const barlowCondensed = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-barlow-condensed",
  display: "swap",
});
const shareTechMono = Share_Tech_Mono({ subsets: ["latin"], weight: "400", variable: "--font-share-tech-mono", display: "swap" });

export default function ScholarLayout({ children }: { children: ReactNode }) {
  return (
    <div className={`${cinzel.variable} ${barlow.variable} ${barlowCondensed.variable} ${shareTechMono.variable}`}>
      {children}
    </div>
  );
}
