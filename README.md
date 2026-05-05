# Initial Disclaimer

This is a project I made to get more used to agentic development, inspired by Sporcle puzzles but with a much larger scope of characters. I plan to return to it at a later point and turn this into a more thorough web-game with a leaderboard, but for now it's scoped for local play.

# One Piece Character Recognition Game

A browser-based character recognition game built from One Piece World Top 100 popularity poll data. Click the correct character image to match a given name — race the clock and see how many you can get right.

## Features

- **Character grid** sourced from the One Piece WT100-2026 popularity poll (1,500+ characters)
- **Timed gameplay** with pause support and `h:mm:ss` overflow formatting
- **Accuracy-based scoring** with correct/incorrect visual overlays
- **Affiliation-colored cards** using occupation/organization gradients
- **Collapsible filter panel** to narrow the grid by occupation and organization
- **Responsive layout** — playable on desktop and mobile

## Project Structure

```
onepiece-character-game/
├── index.html          # Game interface
├── style.css           # Styling and responsive layout
├── app.js              # Game logic and mechanics
├── package.json
├── data/
│   ├── characters.json # Character dataset (name, image, occupation, organization)
│   └── images/         # Locally cached character images
└── scripts/
    └── scraper.py      # One Piece WT100 data scraper
```

## Getting Started

### Prerequisites

- Python 3.8+ (for local data serving or re-scraping)

### Run the Game

The game fetches `data/characters.json` via the Fetch API, so it must be served over HTTP rather than opened as a local file.

```bash
# Python 3
python -m http.server 8000
```

Then open [http://localhost:8000](http://localhost:8000) in your browser.

### Re-scrape Character Data

To regenerate `data/characters.json` from the WT100 website:

```bash
cd scripts
pip install requests beautifulsoup4 lxml
python scraper.py
```

The scraper is rate-limited and outputs clean JSON with the following shape:

```json
[
  {
    "name": "Monkey D. Luffy",
    "image": "https://onepiecewt100-2026.com/assets/faces/0001.png",
    "occupation": "PIRATE",
    "organization": "STRAW HAT PIRATES"
  }
]
```

## How to Play

1. A character name appears in the header — find and click their image in the grid.
2. **Correct guess:** the card gets a green overlay and your score increments.
3. **Incorrect guess:** the correct character is highlighted in red and scrolled into view; a yellow border marks it until the next guess.
4. Use the **Previous / Next** arrows to cycle through remaining names, or use the **filter panel** to narrow the grid by occupation or organization.
5. Pause at any time with the pause button — the grid blurs until you resume.

## Troubleshooting

| Problem | Fix |
|---|---|
| Game won't load / CORS error | Serve via HTTP server, not `file://` |
| `characters.json` missing | Run `scripts/scraper.py` to generate it |
| Images not displaying | Check internet connection; images are served from the WT100 CDN |

## Tech Stack

- Vanilla JavaScript (ES Modules)
- CSS Grid & Flexbox
- Python 3 / BeautifulSoup4 (scraper)

## Disclaimer

This project is a fan-made game for personal and educational use. One Piece and all related characters are the property of Eiichiro Oda and Shueisha. Character images are sourced from the official One Piece World Top 100 website.
