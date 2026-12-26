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

Open `site/index.html`. Put your WhatsApp number or email in `CONTACT` near the bottom of that file, or the contact form can't send. The pictures in `site/img` are 3D renders made by `site/render.py` with Blender's Python package: `pip install bpy==5.3.1`, then for example `python site/render.py hero out.png 1500 1500 110`. The scenes are hero, wide, wall, dark, clinic, study and gym. Gloock and Hanken Grotesk are in `site/fonts` under the SIL Open Font License.

## The look

`demo/style.css` styles every screen, the staff desk included: one frosted glass window over `demo/backdrop.webp`, in warm stone and black with a little brass (red is only for things that need action now), with black feature cards (add the class `dark` to a panel). `demo/glass.js` adds the pointer light, the opening motion and the initials badges. The Hanken Grotesk and Gloock fonts are in `demo/fonts` under the SIL Open Font License. Motion and see-through panels switch off for people whose device asks for that.

## Student app for coaching and schools

Open `demo/campus.html` and switch between Coaching and School at the top. Staff use the dashboard for attendance, tests, classwork, fees and admissions. The phone beside it shows the student's app or the parent's. `campus-core.js` holds the rules and `campus.js` draws the screens. Like the gym app it is a demo that keeps its data in the browser.

## Client deck

`decks/Marlowbell-for-clinics.pptx` has speaker notes. The PDF is the same deck for sending. Add your name and phone number to the last slide first.

## Test

    node tests/engine.test.mjs
    node --no-warnings tests/agent.test.mjs
    node tests/gym.test.mjs
    node tests/campus.test.mjs

The website's enquiry form can't send yet. Fill in `CONTACT` near the bottom of `site/index.html` first.
