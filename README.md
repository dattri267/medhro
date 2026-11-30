# Medhro

A voice-first business companion for kirana and neighbourhood shops in India.
The shopkeeper speaks in Hindi, English or Hinglish. Medhro works out what happened, asks him to confirm, updates the records, and then tells him what needs his attention. It is not a chatbot and not a digital khata: the point is the **Needs Attention** list and the **cash-gap warning**, which links what he owes suppliers to what customers owe him.

## Run it (one command)

```bash
docker compose up --build
# open http://localhost:3000
```

No keys, no `.env` file and no other setup are needed. Without `docker`: `node server.js` (Node 20+, no npm packages to install).

Run the tests: `npm test` (starts its own server and checks the whole voice-to-record flow: 16 end-to-end tests).

## What you can try

The demo shop is Bansal General Store. Tap the mic, or type / tap a sample line in the sheet:

| Say | What happens |
|---|---|
| `Sunita Devi ko 2 Aashirvaad atta aur ek Tata namak udhaar diya` | Udhaar card → confirm → her balance rises, stock drops |
| `Irfan bhai ne 800 rupaye diye, UPI se` | Payment card → balance falls, shows in payment history |
| `Sharma Distributors se Parle-G ke 3 dabbe aaye, 1300 ka bill, payment Friday ko` | Purchase → stock rises by 300, a bill due Friday is added |
| `Aaj 12 Maggi aur 5 Amul butter cash mein bik gaye` | Sale → stock drops, today's sales rise |
| `Kal mujhe kis cheez ka dhyan rakhna hai?` | Spoken + written briefing of tomorrow |
| `Ramesh ko 500 ka udhaar diya` | Two Rameshes exist, so it asks which one |
| `Anil ko ek tel udhaar diya aur Pooja ne 300 diye` | One sentence, two cards |
| `Gupta Oil se tel ke 3 carton aaye, 9000 ka bill, payment parso ko` | Purchase that triggers the **cash-gap warning** naming who to collect from |

Devanagari input (what Hindi speech recognition returns) also works, e.g. `इरफान भाई ने आठ सौ रुपये दिए यूपीआई से`. Hindi number words work too: `paanch sau`, `dedh sau`, `sawa do hazaar`. If something is missing, the card asks. Saying `nahi, 600 tha` while a card is open corrects it. Every save has a 10 second Undo.

## What is real and what is simulated

**Real:** parsing, confirmation, updates to balances, stock, supplier bills and expenses, the Needs Attention rules, the cash projection, undo, per-visitor data that persists, reset.
**Simulated:** "Yaad dilao" and "Order" prepare a message to copy or open pre-filled in WhatsApp (`wa.me`). Nothing is sent automatically by Medhro. UPI is only recorded, no money moves. No billing, GST or bank connection. The shop data is made up.

## How it works

- `lib/parser.js` is a rule-based Hinglish/Hindi/English parser (no AI key needed). It handles spelling variations, Devanagari, Hindi number words, weekdays and relative dates, carton-to-piece conversion (`3 dabbe`), several actions in one sentence and spoken corrections.
- `lib/engine.js` holds the business logic: balances (oldest udhaar cleared first), the Needs Attention rules, the briefing, and the cash-gap projection (cash in drawer + 60% of recent average takings − average daily expenses − supplier bills due).
- `server.js` is plain Node with no dependencies. Each visitor gets their own copy of the demo shop (cookie), saved to a JSON file.
- `public/` is the installable web app (PWA): add it to the phone home screen and it opens full screen.

## Voice

1. **Cloud speech-to-text** (optional): records audio in the browser and sends it to Sarvam (`saaras:v4`). Only active when `SARVAM_API_KEY` is set. Without it the app says "key not set" and moves on.
2. **Browser speech recognition** (`hi-IN`): free, no key. Works in Chrome and Android; Safari and Firefox are unreliable.
3. **Typing and tappable sample lines**: always available.

## Configuration (all optional)

See `.env.example`. `SARVAM_API_KEY` turns on cloud voice. The voice endpoint is rate limited per visitor and IP.

## Known limits

- The parser is rule-based. It covers the shop vocabulary in the seed data and similar phrasing, not any sentence. Unknown products are not created from speech.
- Cash-gap numbers are estimates from the records entered; they are not accounting.
- Demo data is single-shop and has no login.
