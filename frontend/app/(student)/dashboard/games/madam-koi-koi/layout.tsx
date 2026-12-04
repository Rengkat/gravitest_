import type { ReactNode } from "react";
import { Bebas_Neue, Poppins } from "next/font/google";
import "./koi.css";

// The prototype's two typefaces, loaded properly (the CSS reads --font-bebas / --font-poppins).
const bebas = Bebas_Neue({ subsets: ["latin"], weight: "400", variable: "--font-bebas", display: "swap" });
const poppins = Poppins({ subsets: ["latin"], weight: ["400", "600", "700", "800", "900"], variable: "--font-poppins", display: "swap" });

export default function MadamKoiKoiLayout({ children }: { children: ReactNode }) {
  return <div className={`${bebas.variable} ${poppins.variable}`}>{children}</div>;
}
