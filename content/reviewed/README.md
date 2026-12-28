# Reviewed content

`library.json` goes here once a licensed clinician has approved it. It uses the
same shape as the draft, and the build fails unless:

- `publishable` is `true`, `status` is `approved` and `clinicalReview` is filled in
- every method has `status: "approved"`, a `reviewedBy` and a `reviewedAt`

Until this file exists, the public site shows a neutral "not published yet" page.
