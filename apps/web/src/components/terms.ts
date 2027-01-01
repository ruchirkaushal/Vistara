import type { Category } from "@vistara/shared";

export type TermsGroup = { title: string; items: string[] };

const NAME: Record<string, string> = { football: "football matches", cricket: "cricket matches", motorsport: "race days", concert: "concerts" };
export const sportNoun = (c: Category | string) => NAME[c] ?? "events";

/** Conditions that apply to every event, whatever the sport. */
export const COMMON_TERMS: TermsGroup[] = [
  { title: "Your ticket", items: [
    "Every ticket admits one person to the seat shown on it. Children aged 3 and above need their own ticket.",
    "Tickets are shown on screen and emailed to you as a QR code. Each code scans once, so entry is refused on a second scan, and a copied or edited code is refused.",
    "Show the QR code from your phone at the gate, or a printout of it. Keep your screen brightness up and your phone charged.",
    "Your ticket lets you into the area of the venue where your seat is, and no other area.",
    "Tickets bought from anyone other than VISTARA may be invalid, and the holder may be refused entry.",
  ] },
  { title: "Booking on VISTARA", items: [
    "You can choose up to 10 seats in one booking. Seats are held for 10 minutes while you pay and are released when the time runs out.",
    "A booking fee of ₹150 per seat is added at checkout. Your total is shown before you pay.",
    "Coupon codes apply to the booking they are entered on and follow the conditions printed beside each code.",
    "Payments on this site are a demo. Nothing is charged to your card.",
  ] },
  { title: "Refunds and cancellation", items: [
    "Tickets cannot be exchanged or refunded once booked, except where an event is cancelled.",
    "If an event is cancelled, every booking for it is refunded in full, including the booking fee.",
    "If the organiser changes the date or time, your ticket stays valid for the new one.",
  ] },
  { title: "Conduct at the venue", items: [
    "Security may search bags and people at the gate. Entry can be refused to anyone who does not agree to a search.",
    "Weapons, sharp objects, flammable or hazardous items, fireworks and outside food and drink are not allowed inside.",
    "Abusive, discriminatory or threatening behaviour, throwing objects, and entering the playing area or track are not tolerated. Anyone doing so can be removed without a refund.",
    "Banners, flags and other items that carry commercial branding may be refused.",
    "You agree to be filmed or photographed as part of the crowd, and the organiser may use these recordings.",
  ] },
  { title: "Liability", items: [
    "The organiser and VISTARA are not responsible for loss or damage to your belongings, or for events outside their reasonable control.",
    "Venue rules shown at the ground are part of these conditions. Entering the venue means you agree to them.",
  ] },
];

const BY_SPORT: Record<string, TermsGroup> = {
  football: { title: "Football matches", items: [
    "Seats are in the block shown on your ticket. Supporters of both teams may sit in any block, so keep team colours and chants friendly.",
    "Flares, smoke, drums and large flags or banners are not allowed unless the organiser has said otherwise.",
    "If a match is abandoned after it has started, the organiser decides whether it is replayed. Tickets for a replay stay valid.",
    "Bag size is limited. Large bags can be turned away at the gate.",
  ] },
  cricket: { title: "Cricket matches", items: [
    "The ticket is valid for the match date printed on it. Rain delays do not make a ticket invalid.",
    "If a match is called off without a ball bowled, or is abandoned with no result, the organiser's refund rules for that fixture apply. Where a refund is made it is per ticket and comes back to the payment you used.",
    "Umbrellas, helmets, power banks and cameras with detachable lenses are usually not allowed inside. Check the list at the gate.",
    "Entering the field of play at any time, or throwing anything onto it, is not allowed.",
  ] },
  motorsport: { title: "Race days", items: [
    "Ear protection is strongly advised. Engines are loud, and children should wear it at all times.",
    "Stay behind the fences and in your own grandstand. Crossing onto the track, the pit lane or the paddock is not allowed.",
    "Drones, laser pointers and air horns are not allowed.",
    "Sessions can be delayed or shortened for safety or weather. Your ticket stays valid for the day it was bought for.",
  ] },
};

export function termsFor(category?: Category | string): TermsGroup[] {
  const sport = category ? BY_SPORT[category] : undefined;
  return sport ? [...COMMON_TERMS.slice(0, 2), sport, ...COMMON_TERMS.slice(2)] : COMMON_TERMS;
}

export const DURATION: Record<string, string> = { football: "About 2 hours", cricket: "About 4 hours", motorsport: "About 3 hours" };

// Map links per sport. Football has none because the Mumbai Football Arena is a fictional ground.
export const DIRECTIONS: Record<string, string> = {
  cricket: "https://maps.app.goo.gl/j4TtMmwBNzgsqwc46?g_st=ic",
  motorsport: "https://maps.app.goo.gl/soppYX9WZyhRRFgR8?g_st=ic",
};
