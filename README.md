# Star Rail Team Builder

A team builder for Honkai: Star Rail, by Gabe Goldsteen. Pick four characters, see what the team covers, total up everything the team needs to ascend, and save or share the lineup. Plain HTML, CSS and JavaScript, no build step.

A remake of my Genshin Impact Team and Info Builder (RIT IGME 330, fall 2022), rebuilt for Star Rail in 2026 for my portfolio.

- Live: https://kotenpan94.github.io/star-rail-team-builder/
- Case study: https://claude.ai/artifact/UEGUV7zA68dWEZdo5ERLGi

![Building a team of Robin, Kafka, Fu Xuan and Blade, showing the team's materials, saving it, and opening Kafka's details](media/demo.gif)

## Features
- **Team**: four slots. Drag characters from the picker onto a slot (press and hold first on a phone), drag between slots to swap, or drag a member out to remove them. Tapping still works too: tap a character to add or remove them, or tap an empty slot first to choose where they go. Only one Trailblazer or March 7th fits per team, as in the game.
- **Team check**: damage, support and sustain by Path, which of the seven elements the team covers, and short tips ("No sustain", "Balanced lineup").
- **Team materials**: every Credit and ascension material all four characters need from level 20 to 80, added up.
- **Save and share**: name and save teams on your device, or copy a link (`#/team/1309,1005,1208,1205`) that rebuilds the team for anyone.
- **Characters**: all 94 characters, searchable by name, Path or element, with filters. Each opens a detail view with level 80 base stats, ascension materials and their kit.
- **Favorites**: saved on your device.
- Night-sky design that matches my portfolio. The page never scrolls: lists scroll inside it. On phones the detail view goes full screen.

## What changed from the 2022 version
- Favorites only ever kept the last one saved. It wrote `[item]` over the list every time. Favorites are now a real list.
- The Favorites page crashed on a first visit (`for...of null`), and "Clear all" left a blank broken card behind.
- A misspelled name crashed the search, and you had to type exact API slugs like `hu-tao`. Now you browse, filter and search as you type.
- The enemy search never worked: it fetched the character URL again. (Star Rail's dataset has no enemy data, so it's gone.)
- The Community page added duplicate cards on every Firebase update. The remake drops the shared like counter so it needs no server.
- The App tab never highlighted (`"appliaction"` typo) and the loading spinner never showed.
- It never actually built teams. Now it does.

## Data
Character data and images come from [StarRailRes](https://github.com/Mar-7th/StarRailRes), a community dataset, read straight from GitHub. The small index files load first; skills, ascension data and items load the first time you open a character or the team's materials.

## Run it
Serve the folder with any static server, for example:
```sh
python3 -m http.server 8000
```
Pushing to `main` deploys to GitHub Pages (`.github/workflows/pages.yml`).

## Code
- `index.html`: the page, tabs and the character detail dialog
- `src/api.js`: loads and caches StarRailRes data, Trailblazer naming, level 80 stats, ascension totals and kit
- `src/drag.js`: drag and drop for mouse and touch
- `src/team.js`: team slots, saved teams, share links and the team check
- `src/store.js`: favorites
- `src/main.js`: rendering, routing (`#/team`, `#/characters`, `#/favorites`, `#/about`, `#/c/<id>`) and events
- `styles/main.css`: the portfolio theme and layout

## Disclaimer
Unofficial fan project, not affiliated with or endorsed by HoYoverse. Honkai: Star Rail and all related names and art belong to HoYoverse.

Fonts: Inter, Libre Baskerville and Silkscreen from Google Fonts (SIL Open Font License).
