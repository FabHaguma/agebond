# AgeBond

In the project folder on your computer, run the following with Node.js 22.12 or later and npm.

```powershell
npm ci
npm run dev
```

Open the local address Vite prints. Choose **Try a sample family** and ask **How old was Mom when I was born?** Grace was 27 when Maya was born on April 15, 1994. If you already have profiles, open **How it works** to reach the sample.

## Your family

Create your profile, then choose **Add person**. Select a name to edit their details or manage events. Use **Add an event** to save a dated milestone such as a graduation.

AgeBond stores profiles and events under `agebond-family-storage` in this browser for this site. Different devices, browsers, domains and ports have separate storage. Clearing site data removes saved profiles. Sample edits use a separate in-memory store and disappear when you exit or refresh.

## Questions

**In English** recognizes one age question at a time. Names, relationships and first-person wording work together. If more than one person matches, use a unique name. **Guided** lets you select a calculation and fill in people, dates, ages or saved events.

| Explore | Try with the sample family |
| --- | --- |
| Birthdays | How many days until my next birthday? |
| Age gaps | How much older am I than my brother? |
| Past events | How old was Dad at my graduation? |
| Future milestones | How old will I be when Ella turns 18? |
| Same age | When will I be the age my mom is now? |
| Family ages | How old will everyone be next Christmas? |
| Totals and averages | What is the combined age of my parents? |
| Ratios | When will I be twice my daughter’s age? |

AgeBond uses your device’s calendar date and counts completed years. February 29 birthdays count on March 1 in other years. A year alone, such as “in 2030”, uses December 31. An ambiguous date such as 05/06/2030 needs a month name or an ISO date. For combined and double ages the calculator returns the current or next matching period, or the latest past one if none remain.

## Development

The React 19 frontend runs in Vite. Both question modes use local JavaScript, with no API key, model or question endpoint required. The existing site analytics script is independent of calculations.

- [English patterns](src/utils/ageQuestions.js) map recognized questions to calculations. [Text and dates](src/utils/ageQuestionText.js) and [people and events](src/utils/ageQuestionPeople.js) handle language variations.
- [Guided questions](src/utils/queryTemplates.js) use the same [calendar functions](src/utils/ageMath.js). The optional `today` argument accepts a fixed YYYY-MM-DD date for reproducible tests.
- When adding a phrasing, add examples to [the parser tests](test/ageQuestions.test.js). Include a case that should ask for clarification.

```powershell
npm test
npm run lint
npm run build
```

Vite writes the static app to `dist/`. See [compatibility notes](MIGRATION.md) for existing profiles and deployment boundaries.

Licensed under [Apache 2.0](LICENSE).
