# Marlowbell playbook

What we sell, how to show it, and what has to be built before a customer uses it for real.

## The offer in one line

We answer every enquiry a business gets, book the next step, and pass the hard ones to a person.

Start each customer with one job and one number to improve. "We solve all your problems" is hard to buy. "No missed enquiry after 6 PM, measured for two weeks" is easy.

## The toolkit

One engine runs every industry. Only the business details change.

| Tool | Clinic | Coaching institute | School or college | In the demo today |
|---|---|---|---|---|
| Voice agent | Books, moves and cancels visits | Answers courses and fees, books counselling | Answers admissions, books campus visits | Works in the browser, English and Hindi |
| WhatsApp agent | Same, by chat | Same, by chat | Same, by chat | Works in a simulated chat |
| Hand-over to a person | Pain and urgent cases first, with 112 advice | High-interest students, complaints | Complaints, safety concerns | Works |
| Follow-ups | Reminder the day before, message the day after | Days 1, 3, 7 and 14 | Days 1, 3, 7 and 14 | Messages are written and planned. Nothing is sent |
| Old enquiries | Patients due for a return visit | Enquired, met, or stopped replying | Same | Writes a message for each pasted name |
| Numbers | Enquiries to visits | Enquiries to admissions | Enquiries to admissions | Sample month |
| Value calculator | Yes | Yes | Yes | Works with the owner's figures |

The real versions are in `agent/` and `voice/`. They need a WhatsApp Business number and a phone provider before a customer can reach them. [agent/README.md](agent/README.md) lists what is tested and what isn't.

### Later tools, once a customer asks

- **Clinic:** no-show waiting list, report-ready messages, review requests, repeat-visit reminders.
- **Coaching:** absence messages to parents, fee reminders, test-result messages, doubt routing to the right teacher. A clickable demo of the student app, parent app and dashboard is in `demo/campus.html`, for coaching and schools. The real one needs a server, logins, payments and a parent's consent for students under 18.
- **Gym:** a member app with check-in, workout plans, progress and renewals. A clickable demo is in `demo/gym.html`. The real one needs a server, member logins and payments.
- **School:** document checklists, bus and event notices, fee reminders.

Don't sell these yet. They need the customer's own records, so each one is an integration.

## Running a 15-minute demo

**Before you go**

1. Open **Set up** and enter their name, hours, services and fees from their website.
2. Open the claude.ai page in Chrome on a laptop. Start one call so the microphone is already allowed. The page may reload once.
3. Make a test call in each language you plan to show.
4. Keep a downloaded copy of the `demo` folder on the laptop. It runs without internet in scripted mode.

**In the room**

| Minutes | Do this | Say this |
|---|---|---|
| 0 to 3 | Ask the five questions below | "Before I show anything, how does this work today?" |
| 3 to 7 | Hand them the laptop. Let them call as a patient or parent, in Hindi if they prefer | "Try to book something. Ask it something awkward." |
| 7 to 9 | Point at the booking in the diary and the to-do list | "This is what your front desk sees. Nobody typed it." |
| 9 to 10 | Run the urgent case or the complaint | "It knows when to stop and get a person." |
| 10 to 11 | Open **Follow-ups** | "These would go out without anyone remembering." |
| 11 to 14 | Open **Value** and type in their answers | "These are your figures, not mine." |
| 14 to 15 | Offer the pilot | "Two weeks, one job, and we compare it with a normal week." |

**Five questions to ask first**

1. How many calls and messages come in on a normal day?
2. What happens to the ones that come in while you're busy or closed?
3. Who replies, and what else is that person meant to be doing?
4. Of ten people who enquire, how many book? How many turn up or join?
5. What do you use now for the diary and the student or patient list?

**Say it plainly**

- The numbers page is a sample, and the demo isn't connected to a real phone or WhatsApp.
- We have no customers yet. The website says so, so the pitch must too.

## Questions they'll ask

- **"Will it say something wrong?"** It answers only from what you give it. If it doesn't know, it says so and tells your team. We read the pilot conversations with you.
- **"Patients want a person."** They can ask for one at any time, and it says it's automated.
- **"Our receptionist does this."** She keeps the job. It takes the calls she can't get to.
- **"We already use a CRM or clinic software."** Tell us which. We check the connection before promising it.
- **"What does it cost?"** Give the set-up fee and monthly price before the pilot starts.

## Setting a price

Work out your own cost for each customer first, then price against what they recover on the **Value** page.

- **Voice:** phone line, speech recognition, the AI model, and spoken replies. All grow with minutes.
- **WhatsApp:** Meta charges per message. Third-party price guides report about ₹0.115 for a utility message and ₹0.8631 for a marketing one in India. From 1 October 2026 they also report charges for service replies beyond 1,000 a month per number. Check [Meta's own rate card](https://developers.facebook.com/docs/whatsapp/pricing).
- **Speech recognition:** Sarvam's docs list about ₹0.49 to ₹0.50 a minute for Hindi and other Indian languages. Check the [current price](https://docs.sarvam.ai/api/getting-started/pricing).
- **Your time:** set-up and weekly review. In the first few pilots this will be the biggest cost.

Charge a set-up fee, a monthly price with a fixed allowance of minutes and messages, and a rate above that. An unlimited plan can lose money.

## Building the real one

| Step | What | Status |
|---|---|---|
| 1 | Server with saved bookings, private to each customer | Built and tested |
| 2 | WhatsApp agent: text, buttons, voice notes, reminders | Built, tested against a stand-in for Meta. Needs a real number |
| 3 | Diary | Its own diary works, with breaks, holidays and blocked time. Google Calendar is not connected |
| 4 | Staff desk | Built. It has no phone alert for urgent cases yet, so someone must keep it open |
| 5 | Phone agent | Built, tested with simulated calls. Needs a phone provider and a GPU |
| 6 | Real numbers page | Not started |

Do WhatsApp before voice. It costs less, mistakes are easier to spot, and the pilot can start sooner. Before the first clinic goes live, add the urgent-case alert.

## Our own model

We don't train a model from nothing: that takes a research team and a very large budget. We take an open model, teach it our work, and keep the result. The base model stays under its open licence. The training data, the tuned model and the checks around it are ours, and it runs on our server, so no AI company sees customers' messages.

| Part | Open model we use | Licence |
|---|---|---|
| Thinking | Qwen3.5 4B, then tuned by us | Apache 2.0 |
| Hearing | Whisper large-v3 turbo | MIT |
| Speaking | Kokoro 82M, English and Hindi | Apache 2.0 |

All three allow commercial use. Keep their licence notices with the product. **Don't swap in just any free voice.** The Hindi Piper voices "priyamvada" and "pratham" are marked non-commercial, so we can't sell with them.

**Stages**

1. **Now:** use the open model as it is, with our checks. `train/` already makes practice conversations from made-up businesses.
2. **First GPU:** run the tuning in `train/`, and use the tuned model only if it beats the original in `train/test_model.mjs`.
3. **After the first pilots:** add real conversations. Get written permission from the business and notice to its customers, remove names and numbers, and have a person correct each one. This data is what competitors can't copy.
4. **Later:** record a voice actor, with a contract that covers AI use, for a Marlowbell voice.

Don't train on another AI company's answers. Most of their terms forbid using them to build a competing model.

## Rules to check in India

This is a starting list, not legal advice. Have a lawyer review the first contract.

- **Privacy law (DPDP).** The Rules were notified in November 2025, and [most duties are reported to apply from May 2027](https://www.barandbench.com/law-firms/view-point/meity-notifies-final-digital-personal-data-protection-rules-2025). Anyone under 18 counts as a child, which covers most coaching students. Plan for a parent's consent. The exemptions for schools and clinics have conditions.
- **Outgoing calls.** Start with **incoming** calls only. Promotional calls must use 140-series numbers and respect the do-not-disturb list. [TRAI's direction of 27 November 2026](https://www.trai.gov.in/sites/default/files/2026-11/Direction_27112026.pdf) extends the 1601 series for service calls to hospitals, diagnostic labs and other listed sectors, but only for companies with a turnover of ₹500 crore or more. Small clinics don't qualify, and coaching institutes and schools aren't on the list. 1601 can't be used for promotion. Ask the phone provider in writing what a small business may use.
- **WhatsApp.** Meta [bars general-purpose chatbots](https://techcrunch.com/2025/10/18/whatssapp-changes-its-terms-to-bar-general-purpose-chatbots-from-its-platform) but reports say customer-service bots are still allowed. Keep the agent to the business's own topics. Message only people who agreed to it.
- **Medical limits.** No diagnosis and no medicine advice. Urgent cases go to a person.
- **Recording.** Tell callers at the start if calls are recorded, and agree how long recordings are kept.

## Fix in the two decks

- **Both:** put the Marlowbell name and one look on them. The coaching deck still has [Company Name], [Name], [Phone], [Email] and [Website] on slides 1 and 13.
- **Clinic, repeated slides:** 2 and 3, 6 and 7, and 8 and 9 show the same thing. Keep 3, 7 and 9. Remove the blank slide 13.
- **Clinic, typos:** "communicattion" on slide 4, "Patient try to reach the call" on slide 2.
- **Clinic, promise to soften:** slide 7 says it updates the EHR and CRM. Say "connects to your calendar first" until that exists.
- **Clinic, missing ending:** add the two-week pilot and a contact slide, as the coaching deck has.

## Next two weeks

1. Pick one industry and one city. Clinics are the better start: bookings show results within days, while admissions take months.
2. Show the demo to five owners you can reach through someone you know. Write down every question it couldn't answer.
3. Apply for a WhatsApp Business number now, because Meta checks the business first. Connect it for the first one who says yes.
4. Run the pilot and use its numbers, with permission, in the next pitch.
