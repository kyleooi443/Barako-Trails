# REVIEW: "A day in Batangas" promo

## What was built

"A day in Batangas": 30 s, 1920 x 1080, 30 fps, with sound. The render is `renders/a-day-in-batangas.mp4` (28.6 MB).
It replaces the 22 s "Every place has a song" cut. The rejected storylines are in STORYLINES.md: kinetic type cut to a licensed track, and a live-action day.

Creative calls:

**The day shot**
- **One flight:** a single continuous Blender flight from 5 AM to 9 PM, with the sun keyed to the hour. Each memory gets one 90 bpm bar (80 frames). The camera arrives on the bar, the pin rises 10 frames later and the card opens with it.
- **Card position:** the cards sit in a fixed spot at the lower left instead of being tracked beside each pin. Tracked cards moved too much to be read in their 2.4 s on screen.
- **Card timing:** each card opens as its pin rises (arrival + 12 frames). It is gone as the camera reaches the next place (arrival + 80). The first cut overlapped the next place by 0.4 s and showed the wrong hour over it.
- **Lipa at 9 PM:** the day shot has no pin there, only the hour label and steam rising off Lola's cup. Its memory is posted in the real app next.
- **Steam:** three soft wisps (13 px wide, 2.5 px blur) that fade in and out as they rise, tracked to the cup. The label and steam fade out on the whoosh (15.6 s), before the cut into the app.

**The 3D model**
- **Porch light:** the Lipa porch light casts no shadows. At ground level it threw long shadows of the saucer and house across the land (frames 450-479, re-rendered).

**The night and the end card**
- **Lipa's pin at night:** the pin rises first, at 9 PM. The 3D pin's photo reads at that size, so it stays 3D.
- **Into the end card:** an HTML copy of the photo replaces the pin only when the Crema background spreads from it (26.15 s). That copy carries on into the end card.
- **End card wordmark:** the wipe's clip reaches 40 px past the wordmark's box. Barabara's capitals rise above the 88 px line box, and the earlier render cut off the tops of B, K and S.
- **End card layout:** one centred stack, positioned on the measured ink rather than the text boxes:
  - the wordmark's capitals sit on the avatar's centre line (they were 21 px high);
  - the lockup is centred at x = 960 (it was 3.5 px left, from a Studio nudge);
  - 56 px from the lockup to the line, 32 px from the line to the address (it was 82 px and 38 px);
  - the whole group is centred top to bottom (y 396-683).

**Sound**
- **Music:** an original instrumental made on this machine. It ends at about 24 s, so it is spliced on a downbeat at 16 s and a later section plays to the end.

## Sound

- **Music:** `assets/music/a-day-in-batangas.wav` was made with MusicGen small, run locally on the CPU, at 90 bpm. MusicGen's model weights are CC BY-NC 4.0: fine for class and non-commercial posts, not for paid ads.
- **Effects in four layers:**
  - ambience per place and hour;
  - UI foley in the app: clicks, typing, a tick per second of slider drag;
  - transitions: air on each flight, a whoosh into the app, a riser into the night, a soft hit on the end card;
  - pins: one pop per pin, pitched up the scale.

  The sources and the four CC BY credits to put in the post description are in CREDITS.md.
- **Click timing:** the click sample starts with 44.6 ms of silence, so the five clicks start 0.045 s early. They now hit on the frame of each visual click (measured offset 0.000 s).

## Measured

- **Check:** `check` gives 0 errors. Lint, runtime, layout, motion, contrast, craft and audio all pass.
- **Cuts:** the cuts at 16.0, 22.7, 23.0 and 26.7 s were checked frame by frame (-0.2 to +0.2 s). Nothing jumps.
- **Loudness of the rendered mix:** -16.7 LUFS integrated, -2.3 dBFS peak, LRA 8.0 LU.
  - An ffmpeg mock-up of the mix read 2.9 dB quieter than the real render. Raising every volume by 1.4x pushed the real render to -13.8 LUFS with the peaks held at -1.0 dBFS, so that boost was undone.
- **Effect timing:** in the rendered file, every pop, click, the chime and the end hit sit within 60 ms of the frame they belong to.
- **Lipa photo on its pin:** at 26.15 s the HTML photo sits on the 3D pin's tracked position (1235.9, 493.7, radius 29.6 px).

## Looked at, not measured

- **QA frames:** 0, 1.2, 2.5, 3.6, 4.3, 6.3, 7.6, 8.3, 9.0, 10.3-11.6, 12.4-16.3, 17.0, 18.0, 19.0, 19.9, 21.5, 22.6-22.9, 23.4, 24.3, 25.5, 26.1-26.8, 28.5 and 29.9 s.
- **Phone sheet (360 px):** the cards, title lines and end card read. The app's own 14-16 px UI text does not; it is the product shown at real size.
- **Not heard:** nobody has listened to the sound, only measured it. The generated music may have artefacts a listener would notice.

## Weakest shot, and what I would change with more time

- **Noon at Taal Volcano (8.2-10.8 s):** the light is flat and pale, and the low flight from Anilao (7.3-7.9 s) is a blur of terrain. A higher flight path and a slightly lower noon sun would give it shape.
- **The landmarks:** they are simple blocks. The tent reads as a box, and the basilica and house read as toys. A modelling pass on the tent and basilica would lift the day shot most.
- **Start of the end card (26.6-27.0 s):** for 0.4 s the frame holds only the small photo before it moves.

## Warnings kept on purpose

- `canvas_covered` (info): the cream background spreading from Lipa, and the end card, cover the whole frame on purpose.
