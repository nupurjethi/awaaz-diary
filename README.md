# Awaaz Diary · आवाज़ डायरी

**Speak the visit. It's saved.** A voice-first visit diary for India's ASHA workers.

An ASHA worker taps one big button and describes a home visit in her own words, in Hindi, Odia, English or a mix. Awaaz Diary turns that into a structured visit record. It reads the record back for her to confirm by voice, flags danger signs with a one-tap call to her ANM, and builds a weekly report she can share on WhatsApp.

**Live app:** https://nupurjethi.github.io/awaaz-diary/ (open in Chrome on Android, then ⋮ → Add to Home screen to install)

Built for **Build for Bharat: India Runs on Voice** (Scaler × Wispr Flow), Healthcare track, by Nupur Jethi and Vaibhav Tiwari.

> Hackathon prototype. Not an official Government of India app. It contains fake demo data only.

---

<p>
<img src="docs/screenshots/02_home.jpg" width="200" alt="Home screen">
<img src="docs/screenshots/04_confirm_clean.jpg" width="200" alt="Confirmation card">
<img src="docs/screenshots/05_confirm_danger.jpg" width="200" alt="Danger alert">
<img src="docs/screenshots/06_noisy_question.jpg" width="200" alt="Clarifying question">
</p>

## Works on every phone

- **Smartphone:** use the app, which is the live link above, installable on Android.
- **Keypad phone:** use the **call version**. She calls a free number, speaks the visit, hears it read back and presses **1** to confirm, or **2** to change it. Danger alerts still reach the ANM by SMS, and she gets an SMS confirmation. A voice call needs no internet and no screen reading.
- **Try the call simulator:** https://nupurjethi.github.io/awaaz-diary/call.html (`call.html` + `call.js`). It uses the same `parser.js` as the app. In production this runs on a toll-free phone line with Bhashini speech recognition.

## Run it with one command

```bash
docker compose up --build
```

Then open **http://localhost:8080** in Chrome. No secret keys, accounts or environment variables are needed, and no `.env` file (see `.env.example`). The keypad-phone call version is at **http://localhost:8080/call.html**.

You can also run it without Docker:

```bash
docker build -t awaaz-diary . && docker run -p 8080:8080 awaaz-diary
# or, with Node installed
npm start
```

Run the tests with `npm test`, which needs Node 18 or later.

## Try it in 60 seconds

1. On first launch, pick a language and tap **समझ गई, शुरू करें** ("Understood, start").
2. Tap one of the three **डेमो** ("Demo") buttons to try it without a microphone:
   - **Clean Hindi:** an antenatal visit. The app fills every field and asks "Is this correct?"
   - **Hindi-English mix:** a newborn that is not feeding and has a fever. A red danger alert appears with **Call ANM**.
   - **Noisy voice:** the name is uncertain, so the app asks "Was it Sunita or Sumita?" It also asks for the follow-up date. It never guesses silently.
3. Or tap the orange microphone and speak, for example: *"Aaj Sunita ke ghar gayi, 8 mahine ki garbhwati hai, BP 110 by 70, iron ki goli di, agle hafte phir jaana hai."*
4. Answer **हाँ** ("yes") or **नहीं** ("no") by voice, or tap. To fix a field, just say it, for example *"BP 120/80 hai"*. Only that field changes.
5. Open **विज़िट** (Visits) and **रिपोर्ट** (Report) at the bottom to see the visit list, follow-ups that are due, and the weekly report.

Voice input uses the browser's speech recognition, so it needs Chrome (Android or desktop) over `https` or `localhost`. In other browsers, the demo buttons and typing still work.

## What it does

| Step | The ASHA worker says or does | Awaaz Diary does |
|---|---|---|
| 1 | Opens the app | Greets her in her language. Shows visits today, follow-ups due this week and danger cases. |
| 2 | Taps the mic and speaks for 10–60 seconds | Shows a live transcript. Stops after 2 seconds of silence. Says "बोलिए, मैं सुन रही हूँ" ("Go ahead, I'm listening") if she is silent for 5 seconds. |
| 3 | — | Extracts the name, village or ward, visit type, months pregnant or newborn age, BP, weight, Hb, medicines, danger signs and follow-up date. Turns "अगले हफ्ते" ("next week") into a real date. |
| 4 | — | Shows a confirmation card and reads it aloud: "सुनीता, गर्भावस्था जाँच, 8 महीने, BP 110 बटा 70… सही है?" ("Sunita, pregnancy check, 8 months, BP 110 over 70… Is that correct?") |
| 5 | "हाँ" ("yes"), "नहीं" ("no"), or a correction | Saves the record with a chime and "सेव हो गया" ("Saved"), or updates only the corrected field and reads it back. |
| 6 | — | If there is a danger sign, it shows a red alert, says "ANM को तुरंत बताइए" ("Tell the ANM right away") and offers a one-tap call. |
| 7 | Opens the report | Shows weekly counts by visit type, danger cases and pending follow-ups. She can share them on WhatsApp or copy them. |

### When things go wrong

- **Noise:** a "शोर ज़्यादा है" ("Too much noise") badge appears. If almost nothing was heard, the app asks her to come closer and repeat, and keeps what it heard in the text box so nothing is lost.
- **Unclear names:** if the recogniser's alternatives disagree, the app asks "नाम Sunita था या Sumita?" ("Was the name Sunita or Sumita?") with two big buttons. Uncertain fields are highlighted in yellow.
- **Mixed languages:** Hindi in Devanagari or Roman script, English medical words and some Odia are handled in the same sentence. Devanagari and Odia digits are converted.
- **Numbers:** BP, weight and dates are always read aloud for confirmation. Implausible BP values are rejected.
- **Missing information:** the app asks one question at a time, never more than two.
- **No internet:** the app shell is cached, so it opens offline. Records are saved on the phone, marked "भेजना बाकी" ("Not sent yet"), and synced when the connection returns. You can test this with the "बिना इंटरनेट" ("No internet") switch in Settings.
- **No microphone or unsupported browser:** the app tells her in her language and offers typing and the demo.

## How it is built

```
index.html      screens: Home, Listening, Confirm, Visits, Report, Settings, Consent
styles.css      government-service palette (navy, saffron, green), 56px+ touch targets, works at 360px
i18n.js         all interface text in Hindi, Odia and English
parser.js       on-device extractor: speech text → visit record (no network, no keys)
app.js          voice loop, read-back, questions, corrections, danger alerts, storage, report
sw.js           offline cache (PWA)
tests/          11 automated tests for the extractor (npm test)
Dockerfile      nginx static server on port 8080
```

- **Speech to text:** the browser Web Speech API (`hi-IN`, `or-IN`, `en-IN`), with up to 3 alternatives per phrase so uncertain names can be detected.
- **Understanding:** a rule-based extractor in `parser.js`. It runs on the phone, works offline, costs nothing and needs no API key. It knows the vocabulary of home visits: antenatal, postnatal, newborn and immunisation visits, common medicines (IFA, calcium, Td, ORS, zinc) and danger signs (bleeding, severe headache, swelling, no foetal movement, newborn not feeding, fever, fits, breathing difficulty).
- **Text to speech:** the browser's speech synthesis, using the phone's Hindi or English voice.
- **Storage:** on the device (`localStorage`). There is no server, so no health data leaves the phone in this prototype.

## Path to production (government adoption)

1. **Speech recognition:** replace the browser API with **Bhashini**, India's national language platform. It supports speech recognition and text-to-speech across Indian languages and is built for government services to plug into.
2. **Records:** push confirmed visits into the state's existing maternal and child health systems (RCH / ANMOL) through state APIs, so ASHAs don't do double entry. Awaaz Diary becomes the voice front door, not another app.
3. **Privacy:** consent screen, minimum data, encryption at rest, and alignment with the Digital Personal Data Protection Act, 2023.
4. **Understanding:** keep the rule-based extractor as an offline fallback, and add a hosted Indic language model for free-form speech once it is validated on real field recordings.

## License

MIT. Open source, so any state health mission can adopt and adapt it.
