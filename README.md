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

## Gym member app

Open `demo/gym.html`. The owner's desk and a member's phone sit side by side and share the same sample data, kept in the browser. `gym-core.js` holds the rules and `gym.js` draws the screens. It is a demo: a real one needs a server, member logins and online payment.

## Website

Open `site/index.html`. Opened straight from disk the lake is a still picture; to see it move, run `python3 -m http.server -d site` and open the address it prints. Put your WhatsApp number or email in `CONTACT` at the top of `site/chat.js`, or the contact form can't send. `chat.js` is the sample chat and `air.js` is the live fog, water and floating lights in the first screen, and `motion.js` is everything else that moves: the lake, the river of stars, the bell coming apart, the rain, the sideways gallery, the pointer and the page changes. Motion switches off for people whose device asks for that.

The pictures in `site/img` are 3D renders made by `site/render.py` with Blender's Python package: `pip install bpy==5.3.1`, then for example `python site/render.py wide out.png 2000 1000 110`. Then `python site/grade.py renders site/img` does the colour grading and saves the web versions. The light comes from photographed skies in `site/sky`. The scenes are back, front and depth (the lake, the bell on its rock, and the distance map), wide (the rainy street), wall, clinic, study and gym. `python site/render.py parts outdir 760 950 60 0 39` makes the 40 frames of the bell coming apart. Pictures named `app-` and `phone-` are screenshots of the demos, so take new ones when a demo changes. Gloock and Hanken Grotesk are in `site/fonts` under the SIL Open Font License.

## The look

`demo/style.css` holds the layout of every screen, the staff desk included, and `demo/night.css` gives it the matte black colours over `demo/backdrop.webp`. Red is only for things that need action now. `demo/wa.css` makes chats look like WhatsApp on a phone in dark mode. The website has its own copy, `site/wa.css`, so change both. `demo/glass.js` adds the pointer light, the opening motion and the initials badges. The Hanken Grotesk and Gloock fonts are in `demo/fonts` under the SIL Open Font License. Motion and see-through panels switch off for people whose device asks for that.

## Student app for coaching and schools

Open `demo/campus.html` and switch between Coaching and School at the top. Staff use the dashboard for attendance, tests, classwork, fees and admissions. The phone beside it shows the student's app or the parent's. `campus-core.js` holds the rules and `campus.js` draws the screens. Like the gym app it is a demo that keeps its data in the browser.

## Client deck

`decks/Marlowbell-for-clinics.pptx` has speaker notes. The PDF is the same deck for sending. Add your name and phone number to the last slide first.

## Test

    node tests/engine.test.mjs
    node --no-warnings tests/agent.test.mjs
    node tests/gym.test.mjs
    node tests/campus.test.mjs

The website's enquiry form can't send yet. Fill in `CONTACT` at the top of `site/chat.js` first.
