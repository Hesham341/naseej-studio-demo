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

## GitHub and Cloudflare connection reliability

- Use the direct GitHub integration first; if it fails, discover GitHub through Composio and test the actual repository.
- For Cloudflare Pages, explicitly discover `cloudflare_mcp` (Cloudflare MCP) and `cloudflare_api_key` (working legacy connector) through Composio. Prefer Cloudflare MCP for account/project discovery and use the API Key connector as a fallback or when its project-specific operation is appropriate. If initial discovery misses them, repeat targeted tool search by exact toolkit name.
- The standard `cloudflare` toolkit requires a broad Global API Key and is intentionally not connected. Do not reconnect it, request a Global API Key, revoke credentials, or create additional connections merely because a search fails.
- An ACTIVE connection alone is not proof of API access; a failed account-list request or empty account list is not proof of service unavailability. Resolve the account and exact Pages project through the working MCP or Browser Rendering connection; test project-specific read access and use the appropriate authorized fallback. Do not guess account identifiers, project names, repository mappings or deployment branches.
- Use the dedicated `cloudflare_browser_rendering` connection for authorized public-site screenshots/DOM inspection. Use Playwright for interactive QA; a screenshot alone is not functional verification. Conserve quotas and avoid exposing credentials.
- Inspect the actual Pages source, production branch, build settings and latest production deployment. For Git-integrated projects, use the existing GitHub deployment path; for Direct Upload, use the established authorized deployment method or an explicitly configured GitHub Actions/Wrangler workflow with restricted credentials stored in GitHub Actions secrets. Never recreate projects, change URLs or switch deployment modes just to work around a connector error.
- Confirm GitHub Actions results and verify the intended production deployment against the expected commit or built artifact, then check the live site. Distinguish verified read access, write capability, deployment success and live-site verification. If a connector fails, try all relevant authorized alternatives before declaring a blocker; report the exact failing operation and what was actually verified.
