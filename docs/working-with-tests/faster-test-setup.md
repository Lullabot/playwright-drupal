# Faster Test Setup

Each test runs against its own copy of the base site that `playwright:install` built. By default, `playwright:prepare` then clears every cache in that copy through `core/rebuild.php`, so each test site rebuilds its container, plugin definitions and theme registry from scratch on its first requests.

Set `PLAYWRIGHT_KEEP_CACHES=1` to keep the warm caches copied with the base database instead:

```bash
PLAYWRIGHT_KEEP_CACHES=1 npx playwright test
```

Or set it for every run in `.ddev/config.yaml`:

```yaml
web_environment:
  - PLAYWRIGHT_KEEP_CACHES=1
```

On a large multisite project, this cut the time of a 100-test suite by about a third.

## What changes

With `PLAYWRIGHT_KEEP_CACHES=1`, `playwright:prepare`:

- Skips `core/rebuild.php`.
- Rebuilds only the test site's router. The copied router has the base site's paths for files Drupal serves itself, such as image style derivatives, which would otherwise return 404.
- Runs your `playwright:prepare:hook` task before the test site's first request rather than after it, so anything the hook sets up, such as caches it copies in, is in place for that request.

The test site also:

- Shares CSS and JS aggregates with every other test site, in `sites/simpletest/assets`. Aggregates are named by a hash of their contents, so the first test to build one saves the rest the work. `playwright:install` deletes them.
- Reuses the service container cached in the base database. Drupal keys the cached container by the `container_yamls` setting, so this works when `PLAYWRIGHT_SITE_PATH` names the site the base was installed from (`sites/default` unless you set it). It also means the test site loads the base site's `services.yml`, not its own copy, so a `playwright:prepare:hook` that edits the test site's `services.yml` has no effect.

## Reinstall after changing code

The base database's caches reflect the code at the time you ran `playwright:install`. Without `rebuild.php`, a test site keeps using them. After changing code that Drupal caches, such as services, plugins, hooks or the theme registry, run `playwright:install` again. Otherwise tests may run against the old definitions.

Changes to configuration already require a new `playwright:install`, with or without this setting.
