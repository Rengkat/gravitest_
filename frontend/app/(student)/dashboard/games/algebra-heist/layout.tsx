import type { ReactNode } from "react";
import { Fredoka, Nunito } from "next/font/google";
import "./heist.css";

// The prototype's display + body faces (Fredoka One → Fredoka, Nunito), loaded properly.
const fredoka = Fredoka({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-fredoka", display: "swap" });
const nunito = Nunito({ subsets: ["latin"], weight: ["400", "700", "800", "900"], variable: "--font-nunito", display: "swap" });

export default function AlgebraHeistLayout({ children }: { children: ReactNode }) {
  return <div className={`${fredoka.variable} ${nunito.variable}`}>{children}</div>;
}
