# Static demo review and Vercel handoff

## What visitors can do

Switch among the three synthetic datasets, inspect columns and histograms, review the sample recipes and compare distributions. **ML workflow** shows the split, preparation checks and model results. The fold selector reads stored values. No model runs in the browser. The static site has no API, sign-in, upload field, tracking integration or connection to the local workspace.

## Where the results come from

`scripts/demo_data.py` constructs samples using `src/ml_data_doctor/samples.py`. Each exploration recipe starts from a new in-memory workspace. A separate supervised analysis starts from the original rows. The engine reserves 20% for testing and compares a linear or logistic model, decision tree and reference predictor on the same three training folds. The comparison refits the selected steps and automatic encoding within each fold. No final test scores are computed.

| Sample | Target | Training / reserved | What to check |
| --- | --- | --- | --- |
| Employees | Experience in years | 78 / 20 | Two exact duplicate extras are removed before splitting. The salary extreme is preserved. Using salary as the target on this sample triggers the overlapping-input safeguard. |
| Commerce | Sales channel | 64 / 16 | Stratified classification. Artificial category patterns make the two models tie. The demo preserves the absence of a recommendation. |
| Students | Score | 72 / 18 | Missing attendance is filled using each training fold’s median. Inspect errors against the reference mean. |

All examples are small and synthetic. Results illustrate the workflow only. In particular the employee predictors are illustrative. Confirm availability at prediction time before using comparable features in a real project.

## Local verification

Follow the [PowerShell build and preview](../README.md#static-sample-demonstration). The script refuses an existing output path. It runs Vite with the demo as its root and both public-directory copying and environment-file loading disabled. It then generates the samples and copies the hosting configuration. With `-Verify`, Playwright uses a temporary loopback server and closes it on completion.

The verifier checks an exact file list, common private data markers, approved URL hosts, the content security policy, navigation, refresh, chart controls, fold means, console errors and downloaded bytes. Browser screenshots go to a separate temporary directory. The scan complements review of the sources and generated content. Recheck the bundle whenever either changes.

## Public deployment

The [live demo](https://ml-data-doctor.vercel.app/) uses the isolated static build from `4d06076`. On 27 December 2026, anonymous HTTPS checks matched all 21 public files to the reviewed build. Desktop and mobile Chromium passed all five views, both themes and all 15 downloads.

Use a personal, non-commercial portfolio project on [Vercel Hobby](https://vercel.com/docs/plans/hobby) under the [applicable terms](https://vercel.com/legal/terms). Use the included Vercel domain. Stay within free usage limits and pause if the free plan is unavailable. No billing setup, add-ons, custom domain, Pro trial or external data store is needed for this design.

| Setting | Value |
| --- | --- |
| Project root | The new output folder containing exactly `public/` and `vercel.json` |
| Framework | Other (`framework: null`) |
| Install and build commands | Empty. The local script prepares the files. |
| Output directory | `public` |
| Environment variables and functions | None |
| Access | Public read-only demo |
| Entry point | `/` with relative hashed assets and same-origin `samples/` files |
| Routing | Query parameters, for example `/?sample=commerce&view=ml`. No rewrite needed. |

The [configuration template](../frontend/demo/vercel.json) uses [Vercel project settings](https://vercel.com/docs/project-configuration/vercel-json) and sends a restrictive content security policy. Inline styles are used for chart dimensions. Sample responses request revalidation.

Only the generated project folder is intended for deployment. Keep the repository, local configuration, credentials, backend, volumes and developer files outside that folder. GitHub synchronization is separate from hosting. Updating the repository alone will not refresh this static deployment.

For future updates, verify the approved artifact and publish only the generated folder. Check anonymous access in a private browser, HTTPS, response headers, refresh on the query URL, theme switching, the three samples and the downloads. Keep the last verified static bundle for rollback.
