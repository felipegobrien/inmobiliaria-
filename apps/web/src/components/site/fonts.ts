import {
  Archivo,
  Bricolage_Grotesque,
  Marcellus,
  Mulish,
  Outfit,
  Public_Sans,
  Sora,
} from "next/font/google";

// Letras de los temas. Sin precarga: el navegador baja solo la del tema en uso.
const publicSans = Public_Sans({ subsets: ["latin"], variable: "--f-public", preload: false });
const outfit = Outfit({ subsets: ["latin"], variable: "--f-outfit", preload: false });
const marcellus = Marcellus({ subsets: ["latin"], weight: "400", variable: "--f-marcellus", preload: false });
const mulish = Mulish({ subsets: ["latin"], variable: "--f-mulish", preload: false });
const sora = Sora({ subsets: ["latin"], variable: "--f-sora", preload: false });
const bricolage = Bricolage_Grotesque({ subsets: ["latin"], variable: "--f-bricolage", preload: false });
const archivo = Archivo({ subsets: ["latin"], variable: "--f-archivo", preload: false });

export const siteFonts = [
  publicSans, outfit, marcellus, mulish, sora, bricolage, archivo,
].map((f) => f.variable).join(" ");
