# Self-hosting assessment

Scope: source review on 2026-12-25, commit `9d427e76a`. No build, installation, deployment or signed-in verification performed.

Build follow-up on 2026-12-25: installed dependencies with pnpm 12.30.1 and ran `pnpm build` successfully (10,916 tests passed, 63 skipped; 1,206 test files passed, 26 skipped; typecheck passed; 678 production chunks passed bundle checks). `pnpm lint` and `git diff --check` passed. The build includes local message-media TTL changes and the existing `.env.local` build configuration. No deployment or signed-in verification was performed.

Deployable artifacts: `tmp/selfhost-20261225-ttl/` and `tmp/tweb-selfhost-20261225-ttl.tar.gz`. The directory combines public directories and files selected by keepAsset.js with dist overlaid last. All 133 local index.html resource references resolve; environment files are absent. SHA-256 of the archive: `0cb0095fcd2d5b23f2af24ce880c0ec31a637155ea860910b240bfa9edcdbf3f`. Extract the archive into a dedicated HTTPS site's document root. Source maps are included, matching the standard production build.

## Tailscale deployment

Deployment update (2026-12-27, `4fd5200c4`). Both hosts now use `current -> releases/20261227-4fd5200c4`. Keep the link **relative** to `/srv/tgk`. An absolute link to the same release returned HTTP 500 through Serve, while a relative link restored access. Check with `readlink /srv/tgk/current` on each host and compare `curl -fsS https://tgk.taild3fd1.ts.net/ | sha256sum` with `sha256sum dist/index.html`. Both archives passed SHA-256 verification. The shared HTTPS homepage, entry JS/CSS and menu and video chunks matched dist. No signed-in browser check.

Deployed on 2026-12-25 to SSH hosts `qcloud-gz` and `aliyun-sz`, both running Tailscale 1.106.6. Both received the archive above and passed its SHA-256 verification. Each serves `/srv/tgk/current`, a symlink to `/srv/tgk/releases/20261225-ttl`, with:

```sh
sudo tailscale serve --service=svc:tgk --https=443 /srv/tgk/current
tailscale serve status
```

The user approved both service hosts in the admin console. The shared tailnet-only address is `https://tgk.taild3fd1.ts.net/`. Final service-host capability state includes svc:tgk on both nodes. Each node's preexisting Serve configuration was saved to `/srv/tgk/serve-before-20261225.json` (root-readable) and compared with the final config excluding the added svc:tgk; both comparisons passed.

Verification: the normal service DNS name returned HTTPS 200 with certificate validation. The homepage SHA-256 matches the local build (`2ab1ca26908b10919104bbc4141156647169b8c9eb7f3b386d40b0c9225af67c`). Downloads of index.html (following its directory redirect), embed.html, site.webmanifest, the entry JS/CSS and decoderWorker.min.wasm matched the local bytes. WASM is served as application/wasm. Each backend was separately exercised by temporarily draining the other host and restoring its advertisement in an EXIT trap; each returned the correct homepage. Final state has both advertisements restored. Initial DNS/route convergence and one 20-second CSS download timeout cleared on retry; this does not establish a performance baseline. Browser login and Telegram connectivity remain unverified.

Inspect with `ssh qcloud-gz 'tailscale serve status'` and `ssh aliyun-sz 'tailscale serve status'`. To withdraw only this deployment on a host, drain `svc:tgk`, then disable its HTTPS endpoint with `sudo tailscale serve --service=svc:tgk --https=443 off`; do not reset unrelated Serve configuration. Future releases should use a new release directory and switch the current symlink after verification.

The web client can be hosted on a separate HTTPS origin. It continues to use Telegram's servers; this is not a self-hosted messaging backend. `src/config/app.ts` reads the API application credentials from Vite environment variables on custom domains. `src/lib/mtproto/dcConfigurator.ts` selects Telegram WebSocket/HTTPS endpoints, so the user's browser needs connectivity to Telegram.

Current package requirements are Node `^22.18.0 || >=24.11.0` and pnpm `12.30.1` (`package.json`, updated locally on 2026-12-25 from 11.16.0). Set `VITE_API_ID` and `VITE_API_HASH` in a local environment override before building, using an application registered at https://my.telegram.org/apps. Telegram requires an application's own API ID: https://core.telegram.org/api/terms.

pnpm 12 compatibility: https://pnpm.io/blog/whats-different-in-pnpm-12 documents compatibility with pnpm 11 lockfiles and configuration, with specific differences. Local `pnpm install --frozen-lockfile --store-dir /home/ayanamist/.cache/tweb-pnpm-store` succeeded on Node 24.24.0. Application dependency resolutions were retained; pnpm prepended a separate YAML document recording its own package-manager dependency. Package and Docker pins are aligned at 12.30.1. The alternate store directory is a local sandbox constraint, not a deployment requirement.

`pnpm build` runs tests, type checking, changelog generation, Vite and bundle checks. Vite writes `dist/`, but `copyPublicDir: false` means this alone is not a complete standalone static site. Serve the build with the public resources as well: `server.js --dist` gives dist precedence over public. A separate static host must reproduce that overlay, including public/assets and public/embed.html (see scripts/start-preview.sh). Prefer a dedicated origin at its root; subpath hosting was not verified.

`node build` is a release workflow, not just a bundler: build.js formats/applies language data, changes version data and invokes the build, then handles release output and optional SSH deployment. Review it before use. On my, the production Dockerfile now builds with pnpm and copies public followed by dist from the builder stage. Use the repository root as the Docker context. The upstream recipe at 9d427e76a copied public directly from the context.


HTTPS is needed for normal deployed browser capabilities such as service workers and notifications. Custom domains disable the official-domain t.me web synchronization in src/lib/telegramMeWebManager.ts. Background push, login methods and calls need real-browser validation on the target origin; source review alone does not establish parity with the official host.

WebSocket cross-origin check on 2026-12-25: an HTTP/1.1 upgrade request to `https://kws1.web.telegram.org/apiws`, with `Origin: https://selfhost.example` and subprotocol `binary`, returned `101 Switching Protocols`. The connection then hit the probe's eight-second timeout without application data, as no MTProto messages were sent. This establishes acceptance of that non-Telegram origin at that endpoint at probe time, not a complete login or a guarantee for every endpoint. Browser WebSockets do not use the fetch/XHR CORS response-header checks; the server may still reject the Origin. Reference: https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API/Writing_WebSocket_servers.

Verification commands (read-only):

```sh
git rev-parse --short HEAD
cat package.json
rg -n 'copyPublicDir|base:|build:' vite.config.ts
cat server.js
cat .docker/Dockerfile_production
rg -n 'public|dist' scripts/start-preview.sh
```
