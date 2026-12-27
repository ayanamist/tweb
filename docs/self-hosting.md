# Self-hosting Telegram Web K

Serve the client at the root of a dedicated HTTPS origin. The browser connects
directly to [Telegram's servers](../src/lib/mtproto/dcConfigurator.ts), so it
needs access to Telegram as well as the site. Custom domains lack the official
host's [t.me web synchronization](../src/lib/telegramMeWebManager.ts).
Subpath hosting is unverified.

## Build the static site

Use the Node and pnpm versions in [package.json](../package.json). Register
[an application](https://my.telegram.org/apps) and set `VITE_API_ID` and
`VITE_API_HASH` in an untracked `.env.local` before building. Vite embeds
[these values](../src/config/app.ts) in the client bundle. Keep the site private.

Run from the repository root on `my`. Use `pnpm build` for self-hosting.
Commit changes before building. The client checks `version` every 30 minutes
and offers to reload when the upstream version or Git commit changes.

The upstream `build.js` release workflow can change version data and write
bundles into `public/`.

```bash
set -euo pipefail
pnpm install --frozen-lockfile
pnpm build
release="$(date +%Y%m%d)-$(git rev-parse --short HEAD)"
work=$(mktemp -d)
mkdir "$work/site"
cp -a public/. "$work/site/"
cp -a dist/. "$work/site/"
tar -C "$work/site" -czf "$work/$release.tar.gz" .
sha256sum "$work/$release.tar.gz"
```

**Copy `public/` first and overlay `dist/` last.** [Vite](../vite.config.ts)
disables `copyPublicDir`, so `dist/` alone lacks assets such as `embed.html`
and the codec workers. [The production Dockerfile](../.docker/Dockerfile_production)
uses the same order with the repository root as its build context.
For local serving, `node server.js --dist` gives generated files precedence.

## Tailscale deployment

Both SSH hosts, `aliyun-sz` and `qcloud-gz`, serve [the tailnet site](https://tgk.taild3fd1.ts.net/)
through `svc:tgk`. On each host, `/srv/tgk/current` points to a directory
under `/srv/tgk/releases/`.

1. Transfer the same archive to both hosts. Compare its SHA-256 on each host
   with the local digest before extracting it into a **new** release directory.
   Use a fresh name if the directory already exists.
2. On each host, record `readlink /srv/tgk/current` for rollback. Confirm
   both releases are ready before switching either host.
3. On each host, set `release` to the directory name and run the following
   commands. Keep the link **relative**. An absolute target under the same
   directory caused Tailscale Serve to return HTTP 500.

```bash
cd /srv/tgk &&
test -s "releases/${release:?}/index.html" &&
sudo ln -s "releases/$release" ".current-$release" &&
sudo mv -Tf ".current-$release" current
```

The rename switches each host atomically. To roll back, repeat the switch
with the previous release name on each host. Keep the previous directory
until verification is complete.

### Verify a release

Run from the build checkout. Each host should report the intended relative
target and the same homepage digest as the local build.

```bash
for host in aliyun-sz qcloud-gz; do
  ssh "$host" 'cd /srv/tgk && readlink current && sha256sum current/index.html'
done
sha256sum dist/index.html
curl -fsS https://tgk.taild3fd1.ts.net/ | cmp - dist/index.html
curl -fsS https://tgk.taild3fd1.ts.net/version | cmp - dist/version
```

The shared URL may reach either backend. Compare the entry JS and CSS named
in the built HTML against their local copies as well. Check login, chat
connectivity, push and calls in a browser on the target origin when relevant.
A successful static download or WebSocket upgrade alone cannot verify them.

### Configure or withdraw a host

For initial setup, create the release link first, then run
`sudo tailscale serve --service=svc:tgk --https=443 /srv/tgk/current`.
Approve the service host in the Tailscale admin console if required and
check `tailscale serve status`. Routine releases only switch the link.

To withdraw a host, drain `svc:tgk` on that host, then run
`sudo tailscale serve --service=svc:tgk --https=443 off`.
Do not reset Serve configuration shared with other services.
