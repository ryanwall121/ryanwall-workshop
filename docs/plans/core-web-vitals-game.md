# Plan: the Core Web Vitals Game

**Status:** first version built as **Just One More Script**, at `/playground/just-one-more-script/` (`apps/home/public/playground/just-one-more-script/`). The rules and math are in `model.js` with unit tests in `apps/home/test/game.test.js`; a solver in `apps/home/test/game-solver.mjs` proves every round has a passing answer, and the browser test plays a full game from the keyboard.

Defaults picked for the open questions below, all easy to change: the name above; a deadpan tone; its own page under `/playground/` so no other page loads any of it; and made-up requests only, from a made-up food pantry. The share card is a copy-the-result button for now, not a picture.

Changes from the plan: two fixes per request instead of open-ended, because three made it too easy; the 10 fixes are preload, lazy-load, reserve space, defer, compress, load after interaction, click to load, decide on the server, split the long task and push back.

## The pitch

You run the website for a mid-sized nonprofit. The page starts fast and green. Then the requests arrive, one at a time, each from someone with a good reason: Marketing wants a hero carousel, Legal needs a cookie banner, Fundraising wants a donation pop-up, someone added three tracking pixels, Content uploaded a 6 MB photo. Each request makes the page slower, jumpier or heavier. You fix it with the tools a front-end engineer actually has, or you push back and spend goodwill. The game ends when the page goes red or goodwill runs out.

Anyone who has done the job will recognize every round. Anyone who hasn't learns why "just add a script" is never just.

## Why it's worth building

- It's the most shareable idea on the list, the kind of thing people post on r/webdev's Showoff Saturday.
- It shows the parts of the Focus posting that are hard to show any other way: explaining technical tradeoffs to non-technical partners, raising effort and risk early, and holding a standard without making it a fight.
- Every number in it is real web performance math, so it doubles as a teaching tool for Marketing and Content teams.

## How a round works

1. A **request card** arrives: who's asking, what they want and why it matters to them.
2. The **page preview** updates to show it, and the **meters** move: LCP, CLS, INP, page weight and goodwill.
3. You pick **fixes** from your toolbox, or **push back**. Each fix has a cost and a catch.
4. The round passes if every meter is green (Google's "good" lines) and goodwill is above zero.

Requests stack, so earlier choices come back. Lazy-loading every image saves bytes until the hero becomes the LCP image, and then it hurts.

## First draft of the content

**Requests** (8 for the first version):

| Request | From | What it does to the page |
|---|---|---|
| Hero carousel with five slides | Marketing | Bigger LCP image, more script, possible layout shift |
| Cookie banner | Legal | Shifts content if it pushes the page down; blocks if loaded early |
| Donation pop-up after 3 seconds | Fundraising | Main-thread work, focus trap to get right |
| Three new tracking pixels | Analytics | Third-party script weight and long tasks |
| A 6 MB photo for the hero | Content | Page weight, LCP |
| Personalized headline swapped in after load | Personalization | Layout shift and a late LCP |
| A/B test that hides the page until it decides | Optimization | LCP waits on a third-party script |
| Embedded video above the fold | Communications | Heavy iframe, script |

**Fixes** (10 for the first version), each with a catch:

| Fix | Helps | Catch |
|---|---|---|
| Preload the hero image | LCP | Wasted if the LCP element changes |
| Lazy-load images | Weight | Hurts LCP if used on the hero |
| Reserve space (width, height, aspect-ratio) | CLS | None, which is the lesson |
| Defer or async a script | LCP, INP | Breaks anything that needed it early |
| Compress and resize the image | Weight, LCP | Content may object to quality |
| Load the tag after interaction | INP, weight | Analytics loses early data |
| Click-to-load facade for the video | Weight | One more click for visitors |
| Decide the variant at the edge | LCP, CLS | Costs engineering time (a goodwill cost) |
| Split a long task | INP | Takes time from the next round |
| Push back | Anything | Costs goodwill; too much and the game ends |

## How it's built

- **Same stack as the rest of the workshop:** plain HTML, CSS and JavaScript modules, no framework, on its own page or subdomain so it never slows the home page.
- **A simulation, not live measurement.** The page preview is drawn from a model: each request and fix changes bytes, render-blocking time, main-thread time and layout shift, and the meters come from those numbers with simplified versions of the real formulas. A model is repeatable and testable; measuring a real page every round would be noisy. The model's formulas get unit tests the same way `vitals.js` does.
- **An optional "prove it" mode, later:** one level loads the preview for real in a frame and measures it with the same code as the home page's vitals panel, to show the model isn't made up.
- **Accessible from the start:** fully keyboard playable, request and result announcements in a live region, no time pressure by default, reduced motion respected, and it has to pass the same axe and Lighthouse checks as every other page.
- **Share card:** a result image ("kept the page green through 7 requests, goodwill 40") for social posts, made with the existing share-image script.

## What's original about it

It's inspired by the format of neal.fun's Password Game, where rules pile up, but the mechanic here is different: a tradeoff puzzle with two resources (page health and goodwill), and the content is web performance. No names, art, text or look from that game. The organization and the people in it are fictional.

## First version scope

8 requests, 10 fixes, one ending screen, the share card, unit tests for the model and a browser test that plays one full game with the keyboard. About 3 to 4 days.

## Questions for Ryan

1. The name.
2. Tone: deadpan office humor ("Legal has entered the chat") or straight?
3. Where it lives: a Playground page on the home site, or its own subdomain like the other tools.
4. Any requests from real life you want in it. Keep them anonymous.
