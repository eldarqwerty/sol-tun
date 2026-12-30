# Sol tün

**Sol tün shows the real sky over a place at a given minute, and you turn it by hand:** https://eldarqwerty.github.io/sol-tun/

![The hand turns the sky, the Sun is removed, the chase, the poster](docs/sol-tun.webp)

[Русская версия](README.ru.md)

Enter a date, a time and a city. Drag the sky and it turns around Polaris while the clock follows. Drag the steppe and you turn yourself while time stands still: in winter Orion's Belt and Sirius are in the south. If it was daytime, remove the Sun and see the stars that were there. The sky carries its Kazakh names: Temirqazyq, the iron stake; two horses tied to it, Aqbozat and Kökbozat; and Jetiqaraqshy, seven robbers who chase them all night. You can find a star whose light left it when you were born, and save the sky as a poster. Turn the sound on and you hear a cold, wide night or a living steppe by day, a dombra tune, and one note for each name.

You can give a sky as a gift. Pick a night, write a few words and send the link: your friend's sky turns to that night by itself, then a star and your words appear. The names and words live inside the link, after `#`, and never reach a server.

Everything runs in the browser. There is no server and no analytics, and the site never asks for your location.

## How it works

```mermaid
flowchart LR
  A[Local date, time, city] --> B[Time zone from coordinates]
  B --> C[UTC]
  C --> D["Matrix M: J2000 to horizon"]
  D --> E[Stereographic projection]
  E --> F[WebGL2]
  F -- drag --> G[Change of hour angle]
  G --> C
```

1. **Local time to UTC.** Coordinates give an IANA zone, and `Intl.DateTimeFormat` gives that zone's offset on that date. If the clocks jumped over the chosen hour, the site says so and moves forward. If the hour happened twice, it takes the first.
2. **One matrix for the whole sky.** Every star is a fixed unit vector `v` in J2000. `astronomy-engine` gives the rotation to the horizon, with x north, y west and z up:

   `h = M(utc, lat, lon) · v`, `altitude = asin(h.z)`, `azimuth = atan2(−h.y, h.x)`

3. **Projection.** The camera has a forward `F`, right `R` and up `U` vector:

   `k = 2 / (1 + h·F)`, `x = cx + S·k·(h·R)`, `y = cy − S·k·(h·U)`

   It is stereographic, so constellations keep their shape near the edge. The GPU runs steps 2 and 3 for all stars.
4. **Drag.** The finger's previous and current positions are unprojected to directions on the sky. The difference in their hour angles `H` gives the change of time:

   `Δt = (H₂ − H₁) / 15.041° × 1 hour`

   The star you took stays under your finger. Within 3° of the pole the grip weakens, because the hour angle jumps there.
5. **The steppe.** If the hand takes hold below the ground line, the azimuth of the view changes and time stands still. The horizon stays level at every angle. A link keeps the turned view in `az`.
6. **The Sun's altitude sets the colour of the sky** and the faintest visible magnitude. Colours are mixed in OKLab. "Remove the Sun" animates only this altitude, and the stars don't move.
7. **Sound** follows the sky. Two recordings made for this site, night and day, cross-fade with the Sun's altitude at equal power. Under snow the birds fall silent and only the wind is left. The dombra string is synthesised with Web Audio. Until you press "Sound", the site is silent and loads nothing for it.

## Accuracy

Zhezkazgan, 47.783° N, 67.767° E. Values are altitude / azimuth in degrees. The tests allow 0.1°.

| 23 December 2026, 00:00 | Control | Computed |
| --- | --- | --- |
| Polaris | 48.28 / 359.44 | 48.28 / 359.43 |
| Sirius | 23.60 / 161.71 | 23.60 / 161.71 |
| Capella | 86.50 / 241.55 | 86.50 / 241.59 |
| Dubhe | 44.00 / 40.93 | 44.00 / 40.92 |
| Moon, 97.4% lit | 66.40 / 211.53 | 66.40 / 211.53 |
| Jupiter | 26.42 / 99.36 | 26.42 / 99.36 |
| Mars | 16.95 / 91.97 | 16.95 / 91.97 |
| Saturn | 10.21 / 259.94 | 10.21 / 259.94 |

| 21 June 2010, 23:30 | Control | Computed |
| --- | --- | --- |
| Vega | 60.40 / 93.01 | 60.41 / 93.02 |
| Polaris | 47.13 / 0.34 | 47.13 / 0.33 |
| Moon | 18.48 / 211.51 | 18.48 / 211.51 |
| Saturn | 21.39 / 249.38 | 21.39 / 249.38 |
| Venus | 3.03 / 296.86 | 3.03 / 296.86 |

Not included:

- **Refraction.** At the horizon the air lifts a star by about half a degree.
- **Proper motion of stars.** Over a century it is too small to see for almost all of them.
- **Terrain.** The hills on the horizon are drawn.
- **Weather and city lights.** The clouds by day are drawn, they are not a forecast.

Star distances have measurement errors, so "your star" is right to within the catalogue.

## Data and licences

| What | Source | Licence |
| --- | --- | --- |
| Stars, names, lines, Milky Way | [d3-celestial](https://github.com/ofrohn/d3-celestial), Olaf Frohn | BSD-3-Clause |
| Star distances | [Hipparcos, the new reduction](https://www.cosmos.esa.int/web/hipparcos), van Leeuwen 2007, ESA | Cite the source |
| Cities | [GeoNames](https://www.geonames.org) via all-the-cities | CC BY 4.0 |
| Time zones | [@photostructure/tz-lookup](https://github.com/photostructure/tz-lookup) | CC0 |
| Sun, Moon, planets | [astronomy-engine](https://github.com/cosinekitty/astronomy), Don Cross | MIT |
| Typeface | [Ysabeau Office](https://github.com/CatharsisFonts/Ysabeau), Christian Thalmann | SIL OFL 1.1 |
| Clock digits | [React Bits](https://reactbits.dev), Counter | See the project |
| Motion | [GSAP](https://gsap.com), Lenis | GSAP standard licence, MIT |

The code is under the [MIT licence](LICENSE).

**Kazakh names** come from articles on el.kz, inform.kz, kazpravda.kz and e-history.kz. Different regions had different names for these stars, and the sources disagree in places. For example, they differ on which of the two horses is Aqbozat, so the site names them together. A native speaker has not yet checked the names and the Kazakh interface.

## Run it

```bash
npm install
npm run dev
```

`npm test` checks the astronomy, turning, links, snow and the change of sound between night and day. `npm run build` builds the site into `dist`. `npm run data` rebuilds the star and city files. `npm run e2e` checks the built site in a browser and needs a globally installed Playwright.

## What was done with AI

The idea, the texts of the plot, the colours, the control values and the requirements were written by a person. The code, the drawings of horses and riders, the tests and this README were written by Claude, working from that brief. The positions were checked against the control values above, and the screens by looking at screenshots.
