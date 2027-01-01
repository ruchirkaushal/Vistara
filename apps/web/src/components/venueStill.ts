import type { Category } from "@vistara/shared";

// Each sport shows its own ground: football stadium, Narendra Modi cricket stadium, Buddh circuit.
export const STILLS: Record<string, { src: string; alt: string; place: string; cover: string }> = {
  football: { src: "/images/still-football.jpg", alt: "Football stadium seen from above", place: "Football stadium", cover: "/images/cover-football.jpg" },
  cricket: { src: "/images/still-cricket.jpg", alt: "Narendra Modi cricket stadium seen from above", place: "Narendra Modi Stadium", cover: "/images/cover-cricket.jpg" },
  motorsport: { src: "/images/still-racing.jpg", alt: "Buddh International Circuit seen from above", place: "Buddh International Circuit", cover: "/images/cover-racing.jpg" },
};
export const stillFor = (c: Category) => STILLS[c] ?? STILLS.football;

// Poster for a fixture when we have one (cricket), otherwise the sport's cover.
const POSTERS = new Set(["mohun-bagan-sg-vs-east-bengal-fc", "mumbai-city-fc-vs-kerala-blasters-fc", "bengaluru-fc-vs-fc-goa", "chennaiyin-fc-vs-northeast-united-fc", "odisha-fc-vs-jamshedpur-fc", "gujarat-titans-vs-mumbai-indians", "gujarat-titans-vs-chennai-super-kings", "royal-challengers-bengaluru-vs-gujarat-titans", "gujarat-titans-vs-sunrisers-hyderabad", "mumbai-indians-vs-chennai-super-kings", "indian-racing-league-round-2", "indian-racing-league-round-3-race-2"]);
export function coverFor(title: string, category: Category) {
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return POSTERS.has(slug) ? `/images/fixtures/${slug}.jpg` : stillFor(category).cover;
}
