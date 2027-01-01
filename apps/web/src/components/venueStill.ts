import type { Category } from "@vistara/shared";

// Each sport shows its own ground: football stadium, Narendra Modi cricket stadium, Buddh circuit.
export const STILLS: Record<string, { src: string; alt: string; place: string; cover: string }> = {
  football: { src: "/images/still-football.jpg", alt: "Football stadium seen from above", place: "Football stadium", cover: "/images/cover-football.jpg" },
  cricket: { src: "/images/still-cricket.jpg", alt: "Narendra Modi cricket stadium seen from above", place: "Narendra Modi Stadium", cover: "/images/cover-cricket.jpg" },
  motorsport: { src: "/images/still-racing.jpg", alt: "Buddh International Circuit seen from above", place: "Buddh International Circuit", cover: "/images/cover-racing.jpg" },
};
export const stillFor = (c: Category) => STILLS[c] ?? STILLS.football;
