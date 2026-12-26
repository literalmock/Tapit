# Chrome Web Store listing for Tapit

Copy each part into the matching box in the Developer Dashboard.

## Store listing tab

**Title** (comes from the extension): Tapit

**Summary** (comes from `description` in `package.json`, 132 characters at most):

> Fill forms in one tap with details saved in your browser. AI is optional and uses your own key.

**Category:** Workflow & Planning, or the closest option shown

**Language:** English

**Description:**

```
Tired of typing the same details into every job application? Save them once, click Tapit, and it fills the form. You check it and submit.

WHAT IT DOES
• Fills name, email, phone, address, links, notice period, salary and more
• Fills work experience, projects, skills, certifications and achievements
• Attaches your resume to upload fields
• Handles many custom dropdowns, including ones you type into
• Imports your details from a PDF or DOCX resume
• Lists the fields it couldn't fill, with the site's name, so you can answer them once
• Exports your details so you can move to another browser

YOU STAY IN CONTROL
• Green is filled, blue was matched by AI and needs a check, yellow is left for you
• Tapit never submits a form, overwrites what you typed, ticks consent boxes or fills passwords
• It reads a page only after you click it on that page

OPTIONAL AI, WITH YOUR OWN KEY
Add your own Groq API key to recognise unusual fields, import more from your resume, and draft answers to longer questions. Ask for changes in your own words, like "add my website". AI can get things wrong, so always read drafts before you submit.

PRIVACY
• No account, no ads, no tracking. The developer never receives your data
• Your details are saved in your browser, and nothing goes to AI unless you add a key
• With a key, some text is sent to Groq. Your name and contact details are swapped for placeholders first, except that resume import sends your name. This is automatic and can miss unusual details
• You can preview what drafts share from your saved details

GOOD TO KNOW
Tapit works on many forms, but not all. Some calendars and unusual dropdowns are left for you, and forms embedded from another website may not fill.

Tapit is free and open source: https://github.com/literalmock/tapit
```

**Images** (in this folder):

| Dashboard field | File |
|---|---|
| Store icon | `icon-128.png` |
| Screenshots, in order | `screenshot-1.png` to `screenshot-5.png` |
| Small promo tile | `promo-small.png` |
| Marquee promo tile | `promo-marquee.png` |

**Homepage URL:** https://github.com/literalmock/tapit

**Support URL:** https://github.com/literalmock/tapit/issues

**Mature content:** No

## Privacy practices tab

**Single purpose:**

> Tapit fills web forms with details the user has saved. Importing a resume, matching unusual fields and drafting answers all exist to help fill those forms.

**Permission justifications:**

| Permission | Justification |
|---|---|
| `activeTab` | Gives access to the current page only when the user clicks the Tapit icon or presses its shortcut, so Tapit can read the form's fields and fill them. |
| `scripting` | Runs Tapit's own bundled script in that page to find and fill the fields, and to show how many were filled. |
| `storage` | Saves the user's details, resume, saved answers, list of missed fields, settings and optional API key in their browser. |
| Host permission `https://api.groq.com/*` | Sends requests to the Groq AI service, using the user's own API key, to match unrecognised fields, import a resume and draft answers. It's only used if the user adds a key. |

**Remote code:** No, I am not using remote code. (All scripts are inside the package. Groq returns only data, which is never run as code.)

**Data usage.** Google counts data handled only on the user's device too, so tick:

| Type | Why |
|---|---|
| Personally identifiable information | Name, email, phone, address, date of birth |
| Health information | Optional blood group and disability status |
| Authentication information | The user's own Groq API key |
| Web history | The missed fields list keeps the site's name |
| Website content | Form labels and job details from the page |

Leave these unticked: Financial and payment information, Personal communications, Location, User activity. Tapit does
save salary figures, so if the dashboard's wording for financial information covers them, tick that too.

**Certifications:** tick all three. Tapit doesn't sell data, use it for unrelated purposes, or use it for lending.

**Privacy policy URL:** https://github.com/literalmock/tapit/blob/main/PRIVACY.md

## Distribution tab

Free, public, all regions.

## Notes for the reviewer (if the dashboard has a box for test instructions)

```
No login is needed.
1. Click the Tapit icon. The first click opens the details page. Fill in a name, email and phone number.
2. Open any page with a contact or job application form and click the icon again. The fields are filled and outlined in green.
The AI features are optional and need a free API key from console.groq.com/keys, added on the details page.
```
