# Changelog

## 0.5.0

- Add compatibility with DSH `0.4.0-rc.1`. The plugin now declares
  `engines.dsh: "^0.3.0-rc.3 || ^0.4.0-rc.1"`, so DSH `0.4.0-rc.1` accepts and
  loads it while DSH `0.3.0-rc.3` and later `0.3.x` releases stay supported.
- Audited against the installed DSH `0.4.0-rc.1` upgrade guides and runtime:
  the `conversation.input.dock`, `settings.section` and `plugins.row.config`
  slots, the `api-session/status` and `connection/reset` events, the
  `modelSelection` projection, the `webServer`, `configEditor`, `credentials`
  and `llm` host services, the DSH theme tokens and the browser module-loader
  protocol used by the plugin are all unchanged. No source, configuration,
  credential, API route or stored-data migration was needed.
- Correct the README notes that still described custom relays (such as
  Sub2API) as unsupported, and document the `magpie:quotas` and `relay:auto`
  targets added in 0.4.0.
- Stop probing Magpie subscription/sign-in accounts (such as Qoder) through the
  API-key native passthrough. Magpie already polls those accounts into
  `/v1/magpie/quotas`; probing them returned HTTP 403 and briefly showed a false
  "Credential rejected" status until the next quota refresh. Only `kind: key`
  accounts (and legacy entries without `kind`) are probed now, with a
  regression test.
- Verified locally on DSH Desktop `0.4.0-rc.1` (Windows) and by the existing
  73 automated checks on Node 22 and Node 24.

## 0.4.0

- Fix Magpie upstream selection: when the active model carries an upstream
  prefix (for example `anyrouter/gemini-4-neon`), never fall back to another
  upstream account such as OpenCode Go.
- Automatically discover custom upstream accounts behind Magpie from
  `GET /v1/magpie/accounts` and probe them via Magpie's authenticated
  `/v1/magpie/native/{provider}/...` passthrough without touching Magpie's
  credential files on disk.
- Add automatic relay & compatible API probing (`relay:auto`) for both Magpie
  custom upstreams and direct DSH providers: supports One API / New API billing
  (`/v1/dashboard/billing/subscription` + `/v1/dashboard/billing/usage`),
  Sub2API `/v1/usage`, OpenRouter `/v1/credits`, DeepSeek `/user/balance`, and
  Moonshot `/v1/users/me/balance`.
- Recognize One API / New API's unlimited-key sentinel (`hard_limit_usd >=
  99,999,999`) so unlimited keys show real server-reported key spend with an
  Unlimited badge instead of a bogus $100M balance; finite-quota keys show
  remaining balance and usage ring.
- Auto-detect direct DSH providers from `llm-pi-ai`'s `baseURL` and reuse
  same-origin `apiKeyEnv` safely without leaking credentials across origins.
- Expand automated test suite to 72 checks (passing on Node 22 and Node 24).

## 0.3.0

- Rename the plugin, npm package and GitHub repository to
  `dsh-usage-query` (display name **Usage Query / 用量查询**).
- Rename the bundle/config row to `usage-query`, the API prefix to
  `/usage-query`, and the same-origin mutation header to `X-Usage-Query`.
- The renamed package keeps the Magpie gateway quota support added in 0.2.0.
  To upgrade, remove the old bundle and install `dsh-usage-query`; hand-edited
  config overrides belong under the new `usage-query` row. Stored DSH
  credentials keep their names.

## 0.2.0

- Add Magpie gateway support (`magpie:quotas`). `magpie`, `magpie-responses`
  and `magpie-anthropic` auto-detect behind the gateway.
- Read the gateway's collected quota/balance accounts from
  `GET /v1/magpie/quotas`, normalize 5-hour, 7-day and monthly windows, reset
  times and localized balances.
- Status strip and tooltip choose the upstream account named by the active
  model's provider prefix (e.g. `opencode-go/...`), with last-served fallback.
  Settings list every quota account Magpie reports for a route.
- Follow the DSH `llm-pi-ai` `baseURL` endpoint hint (default
  `http://127.0.0.1:3425`), forward an existing `MAGPIE_GATEWAY_KEY` when
  present, allow keyless loopback access, and require a dedicated credential
  name before sending Magpie credentials to a remote gateway.
- Add parser, service, status rendering and settings tests (64 checks total).

## 0.1.1

- Keep the HTTP timeout timer referenced until the request settles, fixing the
  Node 22 CI failure where an awaited timeout could be cancelled because the
  event loop had already drained. The timer is still cleared in `finally`.
- Regression test asserts a pending timeout is referenced and released after
  settlement.
- Update the CI actions to `actions/checkout@v7` and `actions/setup-node@v7`.
- Install documentation now points at the 0.1.1 tarball; no feature or
  configuration changes from 0.1.0.

## 0.1.0

- Initial release for DSH `0.3.0-rc.3`.
- Composer strip for provider balances, coding-plan windows and OpenAI
  organization month-to-date spend.
- Provider settings, credential management through DSH credentials, refresh
  policy, thresholds and bilingual English / Chinese UI.
- DeepSeek account and API-key balance, z.ai / GLM coding plan, Kimi Code and
  Moonshot API balance, OpenCode Zen Go, and OpenAI Admin costs adapters.
- Authenticated same-origin HTTP API with CSRF checks, stale fallback and tests.
