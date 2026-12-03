# Agent instructions: website development and QA

Apply these instructions to website fixes, enhancements, redesigns and new projects. Respect more specific repository instructions and the user's requested scope.

## Workflow

1. Inspect the current branch, working tree, site structure, existing tests and deployment configuration before editing. Preserve unrelated changes, designs, content, URLs, language behavior and working functionality. Prefer small, reliable changes. Use Context7 or official documentation when APIs or dependencies are uncertain.
2. Test affected functionality locally or in an isolated preview. Cover mobile and desktop, Arabic/English and RTL/LTR when supported, and relevant menus, filters, forms, cart, modals, navigation and keyboard behavior. Never send real enquiries, submit real bookings, or use production credentials/data for tests.
3. Run applicable Playwright, axe-core, visual regression, Gitleaks and Lychee checks. Inspect GitHub Actions jobs, logs and artifacts after pushing. A successful commit is not proof of a successful test or deployment. Review visual diffs against the intended change; do not blindly approve or suppress failures. Existing unrelated findings should be reported, not silently fixed. Lychee's offline check does not verify external URLs.
4. Verify the deployed Cloudflare Pages URL when deployment is requested or expected. Use Geekflare for meaningful performance/accessibility audits when appropriate; conserve credits. Use Browserbase or TinyFish for public browsing when needed; use the user's approved authenticated-browser workflow for signed-in accounts. Do not persist browser profiles unnecessarily or expose secrets. Use Sentry and Clarity when available and relevant; distinguish configured monitoring from unverified integration.
5. Report what changed, tests actually run, results, pre-existing issues, deployment status and any blockers. Never claim a check passed or deployment succeeded without evidence. Do not block a deployment or enable automatic dependency merging without authorization.

## New repositories

Start new websites from the private GitHub template `Hesham341/website-qa-template` when appropriate, or copy/adapt its QA configuration to the actual stack. Keep the repository private unless the user requests otherwise. Verify Dependabot alerts and security updates on each new repository (settings are not inherited). Configure applicable Playwright, axe-core, visual comparison, Gitleaks and Lychee checks; add tests for real interactions, not only the homepage. Preserve the project's own build and package-manager conventions. Verify CI and any requested deployment before reporting completion. Do not create paid services, subscriptions or additional accounts without approval.

## Security and cost

Never commit secrets or expose secret values in logs, reports or screenshots. Use read-only CI permissions where possible, isolate test dependencies, and avoid unnecessary CI runs, paid proxies and credit-heavy audits. Keep automated checks advisory unless the user explicitly requests a release gate. Respect project-specific privacy and analytics exclusions.
