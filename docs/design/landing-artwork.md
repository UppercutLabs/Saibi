# Saibi landing scene

The revised direction uses independent industrial-design objects, a continuous ink/cobalt setting, and actual Saibi product captures. The original grouped workstation, passport and badge artwork was retired following design feedback; the original files and prompts remain archived in `landing-artwork-v1.md`.

## Assets

Generated using the built-in imagegen tool. Both original PNGs are 1254 × 1254 RGBA with a genuine alpha channel. WebP derivatives preserve that alpha channel; only format conversion/compression was applied.

| Object | Original | Web derivative |
| --- | --- | --- |
| Hover companion | `companion.png` | `/landing/companion.webp` |
| Red code key | `code-key.png` | `/landing/code-key.webp` |

### Generation brief summaries

These are summaries of the generation briefs, rather than verbatim prompts.

- **Companion:** A single compact hovering robot in white ceramic and graphite, with a horizontal dark visor, two slim blue LED eye lines, machined circular side modules, restrained crimson details and short lower stabilizers. Premium industrial design, believable satin materials, neutral studio lighting, isolated on a transparent background. No baby proportions, smile, scenery, lettering or additional objects.
- **Code key:** A single crimson red satin mechanical keyboard key with a charcoal base and inset white code brackets. Diagonal three-quarter view, clean bevels, refined product lighting, isolated on a transparent background. No scenery or extra objects.

The chat, repository and support images are compressed versions of existing captures from the fictional Hermes Labs example community in `docs/screenshots`. The passport uses Saibi’s actual Stamp component. No customer claims or generated application interfaces are used.

## Motion

`Scene.tsx` layers the companion, key, product window, cropped code window, far blue object and orbit outlines. Objects have separate float timings and depths. Pointer parallax updates CSS variables with requestAnimationFrame without React re-renders. A seven-second product tour advances only while visible, stops after manual selection, and supports keyboard tab navigation. Sections reveal once on entry.

The global pause control persists between landing and login. OS reduced-motion settings disable decorative motion, parallax, reveals and automatic tour advancement. Mobile keeps the layered scene but omits hover parallax. Authentication retains GitHub OAuth and the existing callback/scopes.
