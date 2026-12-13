# Design notes: what the galleries taught us

On 13 Dec 2026 we studied four curated galleries of award-level web design:
godly.website (now recent.design), awwwards.com (Sites of the Day), siteinspire.com
and land-book.com. These are the patterns that kept repeating, and how FairRide LK
applies each one.

## 1. Restraint wins
The best sites use one neutral background, one ink colour and **one** accent.
No textures, no hazard stripes, no rotated stickers, no floating phones.
Decoration is what made our first UI look "childish".

**FairRide:** plain warm off-white page, ink text, saffron only for the main action
and the meter digits. Removed the dotted/noise background, the black-and-yellow
stripe, tilted stickers and the floating phone animation.

## 2. Typography does the heavy lifting
Huge, tightly tracked headlines (often 5–8 rem on desktop), a calm body size,
and frequently one serif italic word for character.

**FairRide:** display type is Instrument Sans at semi-bold with tight tracking,
with Instrument Serif italic for the accent word. The wide "Unbounded" display
font is gone. Numbers stay in a monospace font so fares line up.

## 3. Show the real product, straight
Land-book and recent.design heroes show the actual interface, framed calmly
on a soft panel, not mock-ups at odd angles.

**FairRide:** the hero shows the real meter and the verified-driver card side by side,
level, on a soft panel, with the meter counting a real 4.3 km fare.

## 4. Structure with hairlines and numbers
Sections are separated by thin rules, small uppercase mono labels and numbered
steps (01, 02, 03), not boxes inside boxes.

**FairRide:** "How it works" and "Who it's for" are open columns divided by hairlines.
Cards are kept for things you interact with (forms, the meter, lists).

## 5. Generous space, few things per screen
Every viewport has one idea. Section padding is large; line length is short.

**FairRide:** sections use 96–160 px vertical rhythm on desktop. The hero is centred
with a single sentence of support copy and two actions.

## 6. Soft, consistent shapes
Pill buttons, large radii (24–32 px) on panels, hairline borders, almost no drop
shadow. No bevelled "toy" buttons.

**FairRide:** buttons are pills without the inset bevel; panels use one radius and a
1 px border; shadows only on floating things (modals, toasts).

## 7. Motion is quiet and meaningful
Short fades and rises on scroll, nothing that loops for decoration.

**FairRide:** the only looping motion is the demo meter, because it explains the product.
Everything respects `prefers-reduced-motion`.
