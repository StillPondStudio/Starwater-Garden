# Starwater Garden

A night garden you can walk around, under the Milky Way. Pet and feed the animals, follow the paths, and turn night into day.

Live at **https://stillpondstudio.github.io/Starwater-Garden/**

## What is there

- **Seven places joined by paths:** a koi pond, a lake with a long pier, a waterfall and stream, a wood with glowing mushrooms, a bamboo grove, a star meadow with standing stones, and a tea pavilion. The map button takes you to any of them.
- **Animals:** deer, foxes, rabbits, ducks and koi. They keep still if you walk slowly, run if you rush at them, and remember a little of the trust you earn.
- **In your hand:** pet with the open hand, or toss apple slices, berries, fish food and pebbles.
- **Night and day:** presets for the Milky Way, a full moon, golden hour and the current time in Los Angeles, plus a slider for any hour.
- **Sound:** garden sounds and music each have their own volume.

## How to move

- **Computer:** arrow keys walk and turn, Shift jogs, dragging looks around, and clicking the ground strolls there. M opens the map.
- **Phone:** drag on the left to walk and on the right to look.

## How it works

- Everything is drawn live with WebGL 2. There is no library, no build step and nothing to install.
- The sun, moon and stars stand where they would over Los Angeles (latitude 34.05 north). The garden opens on a summer night, when the Milky Way is high.
- The pond and lake carry real wave equations. Fish are drawn where light bending through the water would show them.
- Four-legged animals plant each foot and keep it there. Stride length and the change from walk to trot to gallop follow measurements of real animals.
- Each frame is drawn smaller than the screen and very slightly shifted, and a dozen or two of them settle into one full-size picture (`js/post.js`, "Settling"). That is how the view stays sharp on a modest computer. The stars are laid in separately at full size.
- The page times its own frames and adjusts how much it draws afresh each time. Detail can also be set by hand.
- While the garden loads, a still of the opening view stands in front of it (`still*.avif`, with `.webp` for older browsers). The living view takes its place without a seam, so if the opening view ever changes, these need to be made again.

## How it is served

GitHub Pages serves the `main` branch from `/ (root)`. A push to `main` goes live after about a minute.

When anything in `js/` changes, raise the `v=` number in `index.html` (search and replace all of them). Browsers keep files for a while, and the number makes sure a returning visitor gets one complete version instead of a mixture.

## Notes

- `index.html` carries the search description, the link preview (`share.jpg`) and a cookie-free visit count (GoatCounter). Keep all three when the page is replaced by a newer version.
- The clips in `sfx/` were made with [elevenlabs.io](https://elevenlabs.io) sound effects on its free plan, which asks for the credit and does not cover commercial use. Wind, footsteps, the waterfall and the music are made live in the browser.
- The page keeps a few settings (volumes, walking speed, detail) and the animals' trust in the visitor's own browser. Nothing is sent anywhere except the anonymous visit count.
