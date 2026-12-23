# Design brief

## The feeling
One smooth camera move: start above the clouds at sunset, sink through them, and arrive in deep space. Calm, cinematic and expensive-looking.

## The journey
Controlled by scrolling, and it reverses when the visitor scrolls up.

1. **Clouds:** a full screen of soft, layered 3D clouds with a low, glowing sun in peach, cream and slate blue. Show the site name, one short line, and a small "scroll" hint.
2. **The dive:** the camera sinks. Clouds rush past on both sides at different speeds, close ones large and blurry, until they fill the screen.
3. **The change:** the clouds thin out and darken from slate blue to indigo to near black. The first stars show through the gaps. No hard cut.
4. **The galaxy:** a softly glowing spiral galaxy, faint nebula color and thousands of stars at different depths, turning very slowly. This stays as the background for the rest of the site.

Every visit and every refresh starts at the clouds, with no skip button. Keep the journey short, about 2 to 3 screens of scrolling. Making another summary stays in the galaxy and doesn't replay it.

## The stars
- Stars near the cursor glide away from it, then drift gently back. The closer the cursor, the stronger the push.
- Near stars move more than far ones, so it feels deep.
- Make it smooth and springy, never jumpy. On phones, stars move away from a finger without blocking scrolling.

## The tool
- The input box and the 30 bullets sit in the galaxy on a dark, frosted-glass panel. Text must always be easy to read.
- While a summary loads, stars stream gently toward the viewer. Calm them when the bullets appear.

## Style
Big, bold, clean headline font, small simple body text, off-white on near black, one warm gold accent from the sunset. Lots of empty space.

## How to build it
- Use three.js. Make the clouds, stars and galaxy in code, with no stock footage or copied artwork. Run the star movement on the graphics card.
- Aim for 60 frames a second on a laptop and 30 or more on a phone. Use fewer stars and simpler clouds on weaker devices.
- If someone has reduced motion on, or 3D isn't supported, show a still galaxy with the tool ready to use. The tool must work even if the background fails.

## Easy editing
Put everything the owner might want to change in one file called `settings.js`, with a plain-English note beside each one: site name, all the words on the page, colors, fonts, cloud speed, number of stars, how strongly stars move away from the cursor, and intro length. The site must read these from that file. Explain in the README how to edit it on GitHub.

The site has no final name yet. Use "30 Bullets" for now.

## Check it
Take screenshots of all four stages at laptop and phone size. Test that stars move away from the cursor and return. Fix anything that looks flat, blocky, fake or hard to read, and repeat until it looks polished.

## Changes from the owner
Where these differ from the text above, follow these.
- The scroll wheel controls the camera like a zoom. Scrolling in dives through the clouds into the galaxy, and keeps flying a little deeper past the stars. Scrolling out pulls back through the galaxy and clouds to the open sky. It must work from anywhere, any number of times, and feel smooth. On phones, use swiping.
- When the mouse is over a long list of bullets, scroll the list first. Zoom only when the list has reached its end.
- Stars must fill the whole background and move away from the cursor.
- I don't like the plain font and colors. Make it look bold and expensive, like a movie title over a real sky and galaxy. No plain white boxes or default buttons.
- I'm not using YouTube. Remove every mention of videos from the page.
- Save early versions of the design often, so I can watch it in Vercel.
