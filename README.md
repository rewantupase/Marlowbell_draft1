# Marlowbell

- `demo/` is the sales demo: voice call, WhatsApp-style chat, team desk, follow-ups, numbers, value calculator and set-up page.
- `agent/` is the real agent: WhatsApp, saved bookings and the staff desk. Start with [agent/README.md](agent/README.md).
- `voice/` gives it ears, a voice and a phone line.
- `train/` turns an open model into our own. See [train/README.md](train/README.md).
- `site/` is the landing page for clinics.
- `PLAYBOOK.md` covers what we sell, the demo script, pricing, the build plan and the rules to check.

## Run the demo

Open `demo/index.html` in Chrome, or serve it so the browser remembers the microphone permission:

    python3 -m http.server 8000 --directory demo

There it uses the scripted version. The copy on claude.ai can also use Claude, and its "Live AI" button switches between the two.

## How it fits together

- `packs.js` holds each industry's sample business. Add an industry by adding an entry.
- `engine.js` holds the actions the agent can take, the scripted version, and the instructions Claude gets. Both versions use the same actions.
- `app.js` is the screen, voice and saved settings.
- `calendar.js` draws the diary and `style.css` is the look. The real staff desk uses both, so keep `demo/` beside `agent/` when you install it.

## Test

    node tests/engine.test.mjs
    node --no-warnings tests/agent.test.mjs

The website's enquiry form can't send yet. Fill in `CONTACT` near the bottom of `site/index.html` first.
