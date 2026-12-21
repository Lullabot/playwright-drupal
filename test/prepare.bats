#!/usr/bin/env bats

# prepare.bats — Unit tests for the playwright:prepare task in
# tasks/playwright.yml, focused on which site directory settings.php and
# services.yml are copied from (PLAYWRIGHT_SITE_PATH).
#
# Like mutex.bats, these need neither DDEV nor Docker. The task runs for real
# against a throwaway project directory, with these substitutions:
#
# - The taskfile is copied and its hardcoded /tmp/sqlite paths are pointed at
#   a per-test directory, so tests never touch a real SQLite database.
# - drush and curl are stubbed on PATH. The health check script is not found
#   from the copied taskfile, so prepare skips it with a warning.
#
# Requires `task` (go-task) on PATH.

setup() {
  REPO_ROOT="$(cd "$(dirname "$BATS_TEST_FILENAME")/.." && pwd)"

  if ! command -v task >/dev/null 2>&1; then
    skip "task (go-task) is not installed"
  fi

  PROJECT="$BATS_TEST_TMPDIR/project"
  SQLITE_DIR="$BATS_TEST_TMPDIR/sqlite"
  STUBS="$BATS_TEST_TMPDIR/stubs"
  mkdir -p "$PROJECT/tasks" "$SQLITE_DIR" "$STUBS"

  sed "s#/tmp/sqlite#$SQLITE_DIR#g" "$REPO_ROOT/tasks/playwright.yml" >"$PROJECT/tasks/playwright.yml"
  # Guard against the substitution silently missing, which would make these
  # tests write to the real /tmp/sqlite.
  ! grep -q '/tmp/sqlite' "$PROJECT/tasks/playwright.yml"

  # Satisfies the "playwright:install needs to be run" precondition.
  : >"$SQLITE_DIR/.ht.sqlite"

  # Mirrors the Taskfile.yml the installation docs tell projects to create.
  cat >"$PROJECT/Taskfile.yml" <<'EOF'
version: '3'
silent: true
includes:
  playwright:
    taskfile: tasks/playwright.yml
EOF

  # Commands that record their calls, in order, to $CALLS.
  CALLS="$BATS_TEST_TMPDIR/calls"
  export CALLS
  : >"$CALLS"
  printf '#!/bin/sh\necho "simpletest:ua:test"\n' >"$STUBS/drush"
  printf '#!/bin/sh\necho "curl $*" >>"$CALLS"\n' >"$STUBS/curl"
  chmod +x "$STUBS/drush" "$STUBS/curl"
  export PATH="$STUBS:$PATH"
  export DDEV_PRIMARY_URL="https://example.ddev.site"

  # Inherited state would make results depend on the calling shell.
  unset PLAYWRIGHT_SITE_PATH PLAYWRIGHT_KEEP_CACHES
}

# Create a site directory with a settings.php and services.yml whose contents
# name the directory, so tests can tell which one was copied.
make_site() {
  local dir="$PROJECT/$1"
  mkdir -p "$dir"
  echo "<?php // from $1" >"$dir/settings.php"
  echo "# from $1" >"$dir/services.yml"
}

# Run playwright:prepare from the project root. Extra arguments are passed to
# task, e.g. CLI variables.
prepare() {
  cd "$PROJECT" && task playwright:prepare test_id=123 "$@"
}

@test "prepare: copies settings from sites/default by default" {
  make_site web/sites/default
  make_site web/sites/example.com

  run prepare
  [ "$status" -eq 0 ]

  [ "$(cat "$PROJECT/web/sites/simpletest/123/settings.php")" = "<?php // from web/sites/default" ]
  [ "$(cat "$PROJECT/web/sites/simpletest/123/services.yml")" = "# from web/sites/default" ]
  [ -f "$SQLITE_DIR/123/.ht.sqlite" ]
}

@test "prepare: PLAYWRIGHT_SITE_PATH environment variable selects the site directory" {
  # Typical multisite: sites/default has no settings.php at all.
  mkdir -p "$PROJECT/web/sites/default"
  make_site web/sites/example.com

  PLAYWRIGHT_SITE_PATH=sites/example.com run prepare
  [ "$status" -eq 0 ]

  [ "$(cat "$PROJECT/web/sites/simpletest/123/settings.php")" = "<?php // from web/sites/example.com" ]
  [ "$(cat "$PROJECT/web/sites/simpletest/123/services.yml")" = "# from web/sites/example.com" ]
}

@test "prepare: PLAYWRIGHT_SITE_PATH environment variable takes precedence over sites/default" {
  make_site web/sites/default
  make_site web/sites/example.com

  PLAYWRIGHT_SITE_PATH=sites/example.com run prepare
  [ "$status" -eq 0 ]

  [ "$(cat "$PROJECT/web/sites/simpletest/123/settings.php")" = "<?php // from web/sites/example.com" ]
  [ "$(cat "$PROJECT/web/sites/simpletest/123/services.yml")" = "# from web/sites/example.com" ]
}

@test "prepare: PLAYWRIGHT_SITE_PATH can be passed as a task variable" {
  make_site web/sites/default
  make_site web/sites/example.com

  run prepare PLAYWRIGHT_SITE_PATH=sites/example.com
  [ "$status" -eq 0 ]

  [ "$(cat "$PROJECT/web/sites/simpletest/123/settings.php")" = "<?php // from web/sites/example.com" ]
}

@test "prepare: PLAYWRIGHT_SITE_PATH is resolved relative to a custom docroot" {
  cat >"$PROJECT/composer.json" <<'EOF'
{"extra": {"drupal-scaffold": {"locations": {"web-root": "docroot/"}}}}
EOF
  make_site docroot/sites/default
  make_site docroot/sites/example.com

  PLAYWRIGHT_SITE_PATH=sites/example.com run prepare
  [ "$status" -eq 0 ]

  [ "$(cat "$PROJECT/docroot/sites/simpletest/123/settings.php")" = "<?php // from docroot/sites/example.com" ]
  [ ! -e "$PROJECT/web" ]
}

@test "prepare: copies every php and yml file from the site directory" {
  make_site web/sites/example.com
  echo "<?php // local" >"$PROJECT/web/sites/example.com/settings.local.php"
  echo "# dev" >"$PROJECT/web/sites/example.com/development.services.yml"

  PLAYWRIGHT_SITE_PATH=sites/example.com run prepare
  [ "$status" -eq 0 ]

  [ -f "$PROJECT/web/sites/simpletest/123/settings.local.php" ]
  [ -f "$PROJECT/web/sites/simpletest/123/development.services.yml" ]
}

@test "prepare: fails when PLAYWRIGHT_SITE_PATH has no settings files" {
  make_site web/sites/default

  PLAYWRIGHT_SITE_PATH=sites/missing.example.com run prepare
  [ "$status" -ne 0 ]
  [ ! -f "$PROJECT/web/sites/simpletest/123/settings.php" ]
}

@test "prepare: prints the user agent for the test fixture to read" {
  make_site web/sites/default

  run prepare
  [ "$status" -eq 0 ]
  # No bin/playwright-ua next to the copied taskfile, so this is the Drush
  # fallback, with colons escaped.
  [[ "$output" == *"PLAYWRIGHT_UA=simpletest%3Aua%3Atest"* ]]
}

@test "prepare: generates the user agent with bin/playwright-ua when it is found" {
  make_site web/sites/default
  mkdir -p "$PROJECT/bin"
  printf '<?php echo "script-ua-" . $argv[1] . "-" . $argv[2];\n' >"$PROJECT/bin/playwright-ua"
  # Drush must not be used.
  printf '#!/bin/sh\nexit 1\n' >"$STUBS/drush"

  run prepare
  [ "$status" -eq 0 ]
  [[ "$output" == *"PLAYWRIGHT_UA=script-ua-web-123"* ]]
}

# Give the project a playwright:prepare:hook task that records its call.
add_prepare_hook() {
  cat >>"$PROJECT/Taskfile.yml" <<'YAML'
tasks:
  playwright:prepare:hook:
    cmds:
      - echo "hook {{.test_id}}" >>"$CALLS"
YAML
}

# Stub bin/drush-playwright next to the copied taskfile, recording its
# arguments and whether PLAYWRIGHT_SETUP reached it.
add_drush_playwright() {
  mkdir -p "$PROJECT/bin"
  printf '#!/bin/sh\necho "drush-playwright $* setup=${PLAYWRIGHT_SETUP:-unset}" >>"$CALLS"\n' >"$PROJECT/bin/drush-playwright"
  chmod +x "$PROJECT/bin/drush-playwright"
}

@test "prepare: by default, rebuilds every cache, then runs the hook after the first request" {
  make_site web/sites/default
  add_prepare_hook
  add_drush_playwright

  run prepare
  [ "$status" -eq 0 ]

  [ ! -e "$PROJECT/web/sites/simpletest/123/.playwright-keep-caches" ]
  [ "$(sed -n 1p "$CALLS")" = "curl -s -k -b SIMPLETEST_USER_AGENT=simpletest%3Aua%3Atest https://example.ddev.site/core/rebuild.php" ]
  [ "$(sed -n 2p "$CALLS")" = "hook 123" ]
  ! grep -q drush-playwright "$CALLS"
}

@test "prepare: PLAYWRIGHT_KEEP_CACHES=1 runs the hook, then rebuilds only the router" {
  make_site web/sites/default
  add_prepare_hook
  add_drush_playwright

  PLAYWRIGHT_KEEP_CACHES=1 run prepare
  [ "$status" -eq 0 ]

  [ "$(cat "$PROJECT/web/sites/simpletest/123/.playwright-keep-caches")" = "sites/default" ]
  [ "$(sed -n 1p "$CALLS")" = "hook 123" ]
  # PLAYWRIGHT_SETUP would point Drush at the base database.
  [[ "$(sed -n 2p "$CALLS")" == 'drush-playwright 123 ev \Drupal::service("router.builder")->rebuild(); setup=unset' ]]
  ! grep -q rebuild.php "$CALLS"
}

@test "prepare: the keep-caches marker records PLAYWRIGHT_SITE_PATH" {
  make_site web/sites/example.com
  add_drush_playwright

  PLAYWRIGHT_KEEP_CACHES=1 PLAYWRIGHT_SITE_PATH=sites/example.com run prepare
  [ "$status" -eq 0 ]
  [ "$(cat "$PROJECT/web/sites/simpletest/123/.playwright-keep-caches")" = "sites/example.com" ]
}

@test "prepare: PLAYWRIGHT_KEEP_CACHES=1 fails when drush-playwright is not found" {
  make_site web/sites/default

  PLAYWRIGHT_KEEP_CACHES=1 run prepare
  [ "$status" -ne 0 ]
  [[ "$output" == *"needs bin/drush-playwright"* ]]
}

@test "prepare: PLAYWRIGHT_KEEP_CACHES with a value other than 1 is off" {
  make_site web/sites/default
  add_drush_playwright

  PLAYWRIGHT_KEEP_CACHES=0 run prepare
  [ "$status" -eq 0 ]
  [ ! -e "$PROJECT/web/sites/simpletest/123/.playwright-keep-caches" ]
  grep -q rebuild.php "$CALLS"
}
