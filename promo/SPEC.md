# SPEC: Batangas memory map promo, "A day in Batangas"

GOAL:    the viewer sees that people leave memories with songs all over Batangas, at every hour, and that anyone can add one; they open barako-trails.vercel.app/map.
OUTPUT:  HyperFrames, 1920 x 1080, 30 fps, MP4, for class and public posting (all sound original or free-licensed: CREDITS.md).
TIME:    30 s x 30 = 900 frames. Cut to 90 bpm: one bar = 2.67 s = 80 frames.
SOUND:   music = an original warm acoustic OPM-style instrumental (nylon guitar, shaker, piano, strings), generated on this machine with MusicGen (sound/musicgen.py, no account).
         four effect layers: ambience per place and hour (dawn birds, Anilao waves, a Taal Lake boat at noon, dusk cicadas, Lipa crickets, night frogs);
         UI foley in the app (clicks, typing, a tick per second of the slider drag); transitions (air on each flight, a deep whoosh into the app,
         a riser into the night, a soft hit on the end card); accents (a pop per pin rising, pitched up the scale; a chime when the memory posts).
LOOK:    world 1 = a 3D model of Batangas rendered in Blender from real elevation (AWS Terrain Tiles z11, ~76 m a pixel, 2.5x vertical, median despike + one 1-2-1 blur).
           land coloured by height (sand coast #E2D3B0, sage lowlands #A9B585, oat uplands #CDBF9A, pale peaks #E6DCC8), water #5E93A8.
           one time-lapse day: a real sky (multiple scattering) and sun keyed by the hour, warm low sun at dawn and dusk, deep blue night (#0B1834) with a cool moon.
           memory pins = 3D: an Ember-rimmed coin with the memory's photo on an Espresso post, turned to the camera; they rise out of the ground (scale 0 -> 1.14 -> 1).
           landmark miniatures: a tent and flag on Batulao, a bangka off Anilao, the Taal basilica, a Lipa house with lit windows and a coffee cup.
           at night every pin and window glows warm; nothing else glows.
         world 2 = the real app (map/, captured with sample memories, Supabase stubbed), full frame, never tilted.
         world 3 = end card on Crema #F5EDE3.
         ink Espresso #1E1512, accent Ember #A8501F. Display Fraunces 600 84 px, quotes Fraunces 500 34 px, UI Inter, wordmark Barabara 72 px.
OBJECTS: memory card = the app's panel at film size, fixed lower left (tracked cards moved too much to read): hour and place in Inter 600 28 px Ember
         ("5:40 AM · Mt. Batulao"), the quote, the song row on Crema (cover art, title, artist, pause button). Opens as its pin rises, gone as the camera reaches the next place.
TRACKING: Blender writes each pin's screen position and coin radius per frame (ray-cast occlusion) to assets/blender/{day,night}-coords.json;
         blender/tracks.py copies them into the scenes; overlays follow them with one linear keyframe per 2 frames.
MOTION:  arrivals expo.out; exits power3.in, shorter than the entry; title words blur 6 px -> 0, 0.067 s apart; motion blur on the root and in Blender.
SHOTS:   1  0-16 s       day     Blender, one continuous flight (480 frames), the sun moving with the hour.
                                 0-2.7 pre-dawn wide; "Every hour in Batangas," in Crema.
                                 then one bar per memory, the camera arrives on the bar (frames 85, 165, 245, 325, 405), the pin rises 10 frames later with its card:
                                 5:40 AM Mt. Batulao "Sunrise at the summit of Batulao" (Leaves, Ben&Ben), facing the sunrise;
                                 9:15 AM Anilao "Saw a sea turtle on our first dive" (Tadhana, Up Dharma Down);
                                 12:30 PM Taal Volcano "First time seeing the volcano up close" (Mundo, IV OF SPADES);
                                 5:50 PM Taal "Walked the old houses of Taal at dusk" (Buwan, juan karlos), sun behind the camera;
                                 9:00 PM Lipa: no pin yet, only the hour, the lit house and steam off Lola's cup.
         2  16-23 s      app     push through into the app opened on Lipa: Add your memory, Use this spot, type "ben&ben", choose Kathang Isip,
                                 drag Starts at 0:00 -> 0:12, Post memory; the pin lands on Lipa and its memory opens. No step labels.
                                 22.7-23.0 the app pulls away over the night.
         3  22.7-26.7 s  night   Blender (120 frames), the whole province nearly top-down like the app, lower 70% of the frame.
                                 Lipa's pin rises (frame 12), then the other eight (frames 34-69); the line completes: "someone leaves a song."
                                 a Crema flood opens from the Lipa pin at 26.15 s, leaving its photo.
         4  26.7-30 s    endcard Lipa's photo lands beside BARAKO TRAILS as it wipes in, then "Pin your Batangas memory" and the address hold 2 s.
BANNED:  dark void, glow outside night lights, particles, glass cards, gradients as decoration, everything fading and sliding up, titles moving after they land,
         docked logo, three cards in a row, title over a dimmed screenshot, product UI tilted in 3D, invented UI, step labels in the app.
QA:      frames 0, 1.2, 2.5, 3.6, 4.3, 6.3, 9.0, 11.6, 14.5, 15.9-16.3, 17.0, 18.0, 19.0, 19.9, 21.5, 22.6-22.9, 23.4, 25.5, 26.1-26.8, 28.5, 29.9.
