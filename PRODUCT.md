# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Staff and guests at max+ company events. Guests open the upload page on their own phones over the venue Wi-Fi and add photos from their camera roll. The event crew opens the display page on a laptop driving a projector or TV.

## Product Purpose

A shared "disposable camera" for one event: a roll of 10 frames that guests fill together. Every uploaded photo appears on the big screen right away, and the screen periodically spotlights one photo picked at random. Success means guests upload without help, and the screen keeps the room watching.

## Positioning

A single finite roll (10 frames, shared by everyone) instead of an endless photo feed. Running out of frames is part of the game.

## Operating Context

- Upload page (`/`): mobile phones, one hand, often in dim event lighting. Choose or drag photos, see the 10-frame roll fill up, delete a frame to free a slot.
- Display page (`/screen`, also `/layar`): laptop to projector or TV, full screen, viewed from across a room. Photo wall in moving rows; a random-photo spotlight every 10 minutes; hidden controls at the bottom edge (spin now, fullscreen); keys `f` fullscreen, `r` spin, `Esc` close.
- Runs on a laptop on the local network with no internet. Every asset must be served locally.

## Capabilities and Constraints

- Max 10 photos in total; JPG, PNG, WEBP or GIF up to 8 MB each.
- Anyone on the network can delete any photo (no accounts).
- Stack: Express server, static HTML pages, Tailwind v3 built to `public/tailwind.css` with `npm run build:css`, fonts self-hosted in `public/fonts/`.

## Brand Commitments

- Product name: "Disposable Camera" (corrected spelling).
- UI copy in English.
- Binding assets: the max+ logo (`public/img/logo.png`, grey wordmark with a red plus, tagline "Monitored · Audited · Xecured") and the red pixel-art camera mascot (`public/img/mascot.gif`, 256px, 6 frames).

## Evidence on Hand

No real event photos are in the repo. Do not invent attendee names, event names or dates.

## Product Principles

1. Zero instructions needed: a guest understands the roll and uploads within seconds.
2. The shared, finite roll is the hook. Make the remaining frames feel precious.
3. The screen is for the room: readable and lively from across a venue.
4. Works offline on venue Wi-Fi.

## Accessibility & Inclusion

Respect reduced motion (the existing pages already do). Text readable in dim rooms and from a distance on the display.
