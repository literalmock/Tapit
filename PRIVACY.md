# Tapit privacy policy

Last updated: 26 December 2026

Tapit is a browser extension that fills forms with details you save. There is no Tapit account or server, and the
developer never receives your data. Tapit has no analytics, ads or tracking.

## What Tapit stores

Tapit stores these in your browser, on your device:

- **Details you enter or import**, such as your name, contact details, address, date of birth, salary, work experience,
  projects, skills, saved answers and "About me" text. Some fields are sensitive, such as gender, marital status, blood
  group and disability status. Every field is optional.
- **Your resume file**, if you add one.
- **Your Groq API key**, if you add one.
- **Fields it couldn't fill:** the question, its choices and the name of the website, so you can answer them once.
- **Settings, earlier AI matches and the result of the last AI request.**

This data isn't encrypted by Tapit, so anyone who can use your browser profile could read it. Files you export aren't
encrypted either. They contain your details, but not your API key.

## What Tapit reads on websites

Tapit reads a page only after you click its icon or press its shortcut on that page. It looks at the form's fields to
fill them. If you use AI drafts, it also reads job details on the page, such as the title, company and description.

It fills fields with your saved details, and attaches your resume to resume upload fields. From then on, the website you
are using can see them, just as if you had typed them. Tapit never submits a form for you.

## What is shared, and with whom

Without a Groq API key, Tapit doesn't send your data to any AI service.

If you add a key, Tapit can send the data below to [Groq](https://groq.com), an AI provider. It goes straight from your
browser over an encrypted connection, using your own key. Groq is the only third party Tapit sends data to, apart from
the websites whose forms you choose to fill.

| When | What is sent |
|---|---|
| You fill a form that has fields Tapit doesn't recognise | Those fields' labels, types and choices, and the wording of your saved questions. Not your answers or details |
| You ask for an AI draft, or turn on automatic drafts | The question and its hint, job details from the page, and your saved summary, total years of experience, work experience, projects, skills, certifications, achievements, awards, activities and "About me" text. Also any note you type and, when you change a draft, the text in that box |
| You import details from your resume and agree to use AI | The resume's text, including your name |
| You save or test your key | The key. A test also sends a made-up question |

Before sending, Tapit replaces email addresses, phone numbers and links it finds with placeholders. It does the same with
your saved name, except when importing a resume. This is automatic and can miss things, such as unusual website addresses
or usernames. Other personal details you write in the text above are sent as written.

Groq handles what it receives under its own terms. See
[how Groq handles data](https://console.groq.com/docs/your-data) and
[Groq's privacy policy](https://groq.com/privacy-policy).

## How data is used

Data is used only to fill forms, match fields to your details, import your resume and draft answers. It is never sold,
used for advertising, or used to decide creditworthiness or for lending. The developer can't read it.

The use of information received from Google APIs will adhere to the Chrome Web Store User Data Policy, including the
Limited Use requirements.

## Your choices

- **AI is optional.** Remove your key to stop all AI requests. Drafts and resume import ask before they first send
  anything, and resume import asks every time.
- **See, change or delete** your details, resume, saved answers and list of missed fields on Tapit's details page.
- **Delete everything** by removing the extension. Data stays until you delete it or remove Tapit. Files you exported
  stay wherever you saved them.

## Changes

If this policy changes, the new version will be posted here with a new date. Earlier versions stay visible in this
project's history on GitHub.

## Contact

Questions can be asked at [github.com/literalmock/tapit/issues](https://github.com/literalmock/tapit/issues). Issues are
public, so please leave out personal details.
