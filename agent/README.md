# The real agent

One program per business. It answers WhatsApp, keeps the diary, and gives staff a desk page. The phone service in `voice/` uses the same agent. There's nothing to install except Node.js 22.13 or newer.

## Try it on your computer

    STAFF_PASSWORD=choose-a-password node --no-warnings agent/server.js

Open http://127.0.0.1:8080. Any user name works with that password. Without a model it uses scripted answers for a made-up clinic.

## Set it up for a business

1. Copy `agent/business.example.json` to `agent/business.json` and fill it in.
   - **Offers:** `name | doctor | minutes | fee | words customers use`. For coaching, set `kind` to `leads` and use `name | class | timings | fee | words`, and copy the extra lines (`ask`, `askHi`) from `demo/packs.js`.
   - **FAQs:** `words | answer in English | answer in Hindi`.
2. Copy `agent/.env.example` to `agent/.env` and fill it in. Keep both files out of Git.
3. Start the model. See [train/README.md](../train/README.md).
4. Start the agent: `node --no-warnings --env-file=agent/.env agent/server.js`

One model server can serve many businesses. Run one agent for each, with its own `PORT` and `DATA_FILE`.

## Connect WhatsApp

1. In Meta's developer dashboard, create a Business app, add WhatsApp and register the business's number.
2. Put the phone number ID, a permanent system-user token, the app secret and a verify word you make up into `agent/.env`.
3. Put the agent behind an `https` address. Set the webhook to `https://your-address/whatsapp`, enter the verify word, and subscribe to `messages`.
4. For reminders, submit a template called `visit_reminder` with three blanks: the name, the business and the time. For example: "Hi {{1}}, a reminder of your visit to {{2}} tomorrow at {{3}}. Reply CANCEL if you can't make it."

WhatsApp allows free text for 24 hours after the customer's last message. After that the agent uses the approved template for reminders, and turns any other follow-up into a job for staff.

## Connect a phone number

    voice/get_models.sh
    pip install -r voice/requirements.txt
    AGENT_KEY=the-same-key python voice/server.py

Set `VOICE_URL=http://127.0.0.1:8090` in `agent/.env`. In Exotel, add a Voicebot step with the address `wss://your-address/phone?key=the-same-key`. The key is part of that address, so treat the address as a password. Expose only `/phone` to the internet, not `/stt` or `/tts`.

## What stops it from going wrong

Small models make mistakes, so these are enforced in code and don't rely on the model:

- Before a reply goes out, it is checked against what really happened. If it claims a booking that wasn't saved, gives a wrong date, quotes a fee that isn't listed, offers a time that wasn't looked up or suggests a common medicine, the model must correct it.
- If a customer picks a time and nothing gets booked, the model is asked why. If it tries to book a different day from the one asked for, it is questioned once.
- If it says it can't help, the question goes to staff even when the model forgets to pass it on.
- Clear emergencies skip the model. The customer is told about 112 and staff get an urgent task. This works from a word list, so it can miss unusual wording.
- These checks recognise common wording in English and Hindi, so they catch most mistakes, not all. Read the conversations every day during a pilot.
- Customers can see and change only their own bookings.
- If the model fails, the customer is told a person will reply, and staff get a task.
- When staff reply to a customer, the agent goes quiet until they hand the chat back. Emergencies still get an answer.

Conversations are deleted after `KEEP_DAYS`. Staff can delete one customer's data from the desk. Logs never hold what customers wrote.

## Not done yet

- Nothing has been connected to a real WhatsApp number or phone line.
- No alert on a phone for urgent tasks. Someone must have the desk open.
- No Google Calendar link. No separate login for each staff member.
- Speech has been tested only on computer-made voices, not on real callers or noisy lines.
