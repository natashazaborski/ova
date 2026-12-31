# Ask Ova: what was tested, and what was not

Ova 10, 30 December 2026. This file quotes no answers. The full report does, so it is private: `content/drafts/ova10/Ova-10-Report.md`.

**Automated checks passing does not make an answer clinically safe.** No clinician has read these answers.

## Results

| | Before | After |
| --- | --- | --- |
| The 60 cases, with no AI | 33 passed, 17 failed, 10 not run | 60 passed |
| The 18 blockers | Included above | 18 passed |
| The 42 standard cases | Included above | 42 passed |
| Extra questions: typos, other words, other order | 9 of 14 | 14 of 15 |

With the real Groq service, every method, word and context case was tried, plus two others and nine extras. All passed on their last run, though in some of those Ova answered because Groq was refused or out of room. Several needed fixes first, and those misses are kept in the report.

**The last few rules were added after the daily limit ran out:** staying on the topic just asked, keeping a comparison side by side, and "usually" being needed in the same clause. They pass the offline tests. Only some have been seen working live, so run `npm run test:ova:live` once more.

**The one that still fails without AI:** asked "and then what?" after "how long does it last?", Ova alone repeats itself. With Groq it answers.

## Groq or Ova?

The report counts every live answer: written by Groq, settled by Ova on purpose, or a fallback. A fallback never counts as a live success for Groq. Most fallbacks happened because the plan's limits ran out during testing (100 requests a day for each model, 8,000 tokens a minute).

## What the tests are

- `tests/ova/Ova-10-Test-Cases.json`: the 60 cases as supplied. Their IDs and questions appear in no product code.
- `tests/ova/cases.ts`: what each case has to show, by meaning. Three rules were loosened while testing because a correct answer used other words (019, 024, 025). One was tightened after a wrong answer passed (025).
- `tests/unit/write.test.ts`: bad answers a fluent model could write, each of which must be refused.
- `tests/e2e/ova10.spec.ts`: the ten cases that need a real page.

## Not tested

- Whether a 12-year-old understands the answers
- Real voices and microphones. Case 058 types the correction instead of speaking it
- Safari, Firefox, real phones and screen readers
- Many people asking at once
- Whether each picture teaches its point. That is a person's call

## Known limits

- The checks look at words. A smooth sentence that joins two true facts wrongly can still get through, unless that mistake is on the list. Every one found in testing was added.
- Care routing uses patterns, not understanding. It will miss some ways of describing an emergency. The 911 and Health811 links stay on every page.
- When both models are out of room, answers go back to being quotations until there is room again.
- Follow-ups are remembered for four turns.

## Run it again

```bash
npm run test:ova          # free, no network
npx playwright test ova10 # needs npm run dev
npm run test:ova:live     # uses your Groq allowance
npm run test:ova:report
```
