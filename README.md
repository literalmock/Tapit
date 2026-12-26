<div align="center">
  <img src="docs/icon.png" alt="" width="112" />
  <h1>Tapit</h1>
  <p><b>Fill any form in one tap.</b></p>
</div>

Tapit is a Chrome extension for people tired of typing the same details into every job application. Save them once,
click the icon, and it fills the form. You check it and submit; Tapit never submits for you.

> **Early version (0.1.0).** It works, but please read the [known limits](#known-limits) first, especially before using
> AI drafts.

| Before | After one tap |
|---|---|
| ![An empty job application form](docs/before.png) | ![The same form filled in, with a message saying how many fields were filled](docs/after.png) |

## What it does

- **Fills the usual fields:** name, email, phone, address, links, notice period, salary and more
- **Fills work experience and projects**, including repeated sections and dates
- **Attaches your resume** to upload fields
- **Handles custom dropdowns**, including ones you type into
- **Drafts answers with AI:** a button beside big text boxes writes from your saved experience. Ask for changes
  in your own words, like "add my website"
- **Learns what it missed:** fields it left blank are listed on the details page, so you answer them once
- **Fills skills, certifications and achievements**, one per box where the site asks for that. Skills boxes that
  want Enter after each one work too
- **Imports from your resume:** reads a PDF or DOCX to fill in your details for you
- **Shows what it did:** green is filled, blue was matched by AI and needs a check, yellow is left for you
- **Moves with you:** export your details and import them in another browser

It never overwrites what you've typed, ticks consent boxes, or fills passwords or hidden fields.

## Install

There's no ready-made download yet, so you'll need [Node.js](https://nodejs.org) to build it:

```sh
git clone https://github.com/literalmock/tapit.git
cd tapit
npm install
npm run build
```

1. This creates the folder `.output/chrome-mv3`. Keep it; Chrome runs Tapit from there.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose that folder. `.output` is hidden on Mac: press
   <kbd>Cmd</kbd>+<kbd>Shift</kbd>+<kbd>.</kbd> to show it.
4. Pin Tapit and click it. The first click opens the page for your details.

Then open any form and click the icon, or press <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>F</kbd>.

## Private by design

No account, no server, no tracking. Your details stay in your browser. AI is optional, uses your own
[Groq](https://console.groq.com/keys) key, and we tell you what's sent.

| | Sent to Groq | Never sent |
|---|---|---|
| **No key added** | Nothing | Everything |
| **Filling a form** | Labels and choices of fields Tapit doesn't recognise, and the wording of your saved questions | Your details, answers, experience, projects and resume |
| **Drafting an answer** (asks the first time, then only when you click, unless you turn on automatic drafts) | The question, job details on the page, and your saved summary, experience, projects, skills, certifications, achievements, activities, "About me" and any note you type | Your saved address, date of birth and salary. Your name and contact details are removed too, with the [exceptions below](#known-limits) |
| **Importing from a resume** (asks you each time) | The resume's text, including your name, jobs and projects | Email, phone number and links it finds in the text, which are removed first. Some website addresses can be missed |

- Requests go straight from your browser to Groq. See [how Groq handles data](https://console.groq.com/docs/your-data).
- Tapit can only read a page after you click it on that page.
- **Preview what drafts send** on the details page shows what a draft shares from your saved details. It doesn't include
  notes, text you refine, or the form's question.
- **Refine** and **Shorter** also send the text currently in that box, including your edits.
- If you ask a draft to include your website, email or similar, Groq sees only a placeholder such as `[website]`.
  Tapit puts the real one in on your device.
- Other personal things you write in your saved details, notes or drafts are sent.
- The missed fields list keeps each question, its choices and the site's name, only in your browser. You can clear it.
- Your details and key are stored unencrypted in your browser profile, and export files are unencrypted too. Export
  files don't include your key.
- Removing the extension deletes your details, so export them first.

## Known limits

AI drafts:

- Some personal details can still reach Groq: websites with less common endings (such as `.design`) typed into your
  saved details, two-letter names, a middle name in a note or a draft you refine, and your name if the form's own
  question includes it.
- If a box contains someone else's email or phone number, **Refine** and **Shorter** can replace it with yours.
- AI can get things wrong, so read every draft before you submit.

Filling forms:

- A country code can be entered twice when a form has a custom country code dropdown.
- When AI matches a list, such as certifications, only the first item may be filled.
- Saved answers to questions over 300 characters aren't filled again.
- Some date pickers only accept clicks on their calendar, so those dates are left for you.
- Dropdowns built without standard accessibility markup may be missed.
- If a form shows one work experience section, click the site's own "Add another" button, then click Tapit again.
- Forms embedded from another website may not fill.
- Scanned resumes have no text to import.

## Roadmap

- **v1.0:** fix the AI draft and form limits above, and offer a ready-made download
- **v1.1:** education details, calendar-only date pickers
- **Later:** more AI providers, multiple profiles, Firefox, Chrome Web Store

Ideas and bug reports are welcome in [Issues](https://github.com/literalmock/tapit/issues). Please leave personal
details out of screenshots.

## Develop

Built with [WXT](https://wxt.dev), React and TypeScript.

```sh
npm install
npm run dev      # live reload
npm test
npm run compile  # type check
npm run zip      # package a release
```

- `lib/match.ts`: rules deciding what each field is asking for
- `lib/fill.ts`: finds and fills the fields on a page
- `lib/dropdown.ts`: opens custom dropdowns and picks an option
- `lib/entries.ts`: pairs repeated job and project sections with saved ones
- `lib/resume.ts`, `lib/document.ts`: resume import
- `lib/draft.ts`, `lib/draft-buttons.ts`: AI drafts, and what they may share
- `lib/ai.ts`: the Groq requests
- `entrypoints/`: click handler, injected script and details page

## License

[MIT](LICENSE)
