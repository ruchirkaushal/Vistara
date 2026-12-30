// Types and rules used by both the API and the website.
export type Category = "football" | "cricket" | "motorsport" | "concert";

export const CATEGORIES: { id: Category; label: string; soon?: boolean }[] = [
  { id: "football", label: "Football" },
  { id: "cricket", label: "Cricket" },
  { id: "motorsport", label: "F4 racing" },
  { id: "concert", label: "Concerts", soon: true },
];

export type EventSummary = {
  id: string;
  category: Category;
  competition: string;
  title: string;
  subtitle: string | null;
  venueId: string;
  venue: string;
  city: string;
  entrance: string;
  viewer: string;
  startsAt: string;
  when: string;
  status: "on_sale" | "cancelled" | "completed";
  onSale: boolean;
  fromPrice: number;
};

export type SectionSummary = { code: string; name: string; group: string; minPrice: number; maxPrice: number; seats: number; free: number };
export type Seat = { label: string; row: string; number: number; price: number; status: "free" | "sold" | "held" | "yours" };
export type SeatMap = { section: SectionSummary; rows: { label: string; price: number; seats: Seat[] }[] };

export type Quote = { subtotal: number; bookingFee: number; discount: number; total: number; coupon: string | null };

export type Hold = Quote & {
  id: string;
  status: "active" | "expired" | "converted" | "released";
  expiresAt: string;
  secondsLeft: number;
  event: EventSummary;
  section: { code: string; name: string };
  seats: { label: string; price: number }[];
};

export type Order = Quote & {
  orderNo: string;
  status: "paid" | "refunded";
  name: string;
  email: string;
  event: EventSummary;
  section: { code: string; name: string };
  tickets: { seat: string; price: number; code: string; status: "valid" | "used" | "refunded" }[];
  cardLast4: string;
  createdAt: string;
};

export type User = { id: string; email: string | null; firstName: string; lastName: string; phone: string | null; role: "customer" | "admin"; emailVerified: boolean };

export const COUPONS: Record<string, { percent: number; maxOff: number; minSeats: number; text: string }> = {
  WELCOME10: { percent: 10, maxOff: 500, minSeats: 1, text: "10% off, up to ₹500" },
  SQUAD4: { percent: 15, maxOff: 1500, minSeats: 4, text: "15% off 4 or more seats, up to ₹1,500" },
};

export const rupees = (n: number) => "₹" + n.toLocaleString("en-IN");
export const seatText = (label: string) => `Row ${label.split("-")[0]} seat ${label.split("-")[1]}`;
