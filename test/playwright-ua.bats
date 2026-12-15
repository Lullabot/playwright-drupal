#!/usr/bin/env bats

# playwright-ua.bats — Unit tests for bin/playwright-ua.
#
# Needs PHP but not Drupal, DDEV or Docker: each test builds a throwaway
# project whose bootstrap.inc defines a fake drupal_generate_test_ua().

setup() {
  REPO_ROOT="$(cd "$(dirname "$BATS_TEST_FILENAME")/.." && pwd)"

  if ! command -v php >/dev/null 2>&1; then
    skip "php is not installed"
  fi

  PROJECT="$BATS_TEST_TMPDIR/project"
  mkdir -p "$PROJECT/web/core/includes" "$PROJECT/web/sites/simpletest/123"
  echo '<?php' >"$PROJECT/web/autoload.php"

  # Records that it was called with the right prefix and that the script
  # defined DRUPAL_TEST_IN_CHILD_SITE as FALSE, as the real function reads it.
  cat >"$PROJECT/web/core/includes/bootstrap.inc" <<'EOF'
<?php
define('DRUPAL_ROOT', dirname(__DIR__, 2));
function drupal_generate_test_ua($prefix) {
  if (getenv('FAKE_UA_FAIL')) {
    return NULL;
  }
  $child = var_export(DRUPAL_TEST_IN_CHILD_SITE, TRUE);
  return "simple$prefix:1700000000:salt:$child";
}
EOF

  unset FAKE_UA_FAIL
}

@test "playwright-ua: prints the user agent with colons escaped" {
  run php "$REPO_ROOT/bin/playwright-ua" "$PROJECT/web" 123
  [ "$status" -eq 0 ]
  [ "$output" = "simpletest123%3A1700000000%3Asalt%3Afalse" ]
}

@test "playwright-ua: accepts a relative Drupal root with a trailing slash" {
  cd "$PROJECT"

  run php "$REPO_ROOT/bin/playwright-ua" web/ 123
  [ "$status" -eq 0 ]
  [ "$output" = "simpletest123%3A1700000000%3Asalt%3Afalse" ]
}

@test "playwright-ua: loads the autoloader from the Drupal root" {
  # A missing autoload.php is fatal, so this would fail if the script used
  # vendor/autoload.php instead.
  rm "$PROJECT/web/autoload.php"

  run php "$REPO_ROOT/bin/playwright-ua" "$PROJECT/web" 123
  [ "$status" -ne 0 ]
  [[ "$output" == *"autoload.php"* ]]
}

@test "playwright-ua: fails when the Drupal root has no bootstrap.inc" {
  run php "$REPO_ROOT/bin/playwright-ua" "$PROJECT" 123
  [ "$status" -ne 0 ]
  [[ "$output" == *"bootstrap.inc not found"* ]]
}

@test "playwright-ua: rejects a missing or non-numeric test ID" {
  run php "$REPO_ROOT/bin/playwright-ua"
  [ "$status" -ne 0 ]
  [[ "$output" == *"Usage"* ]]

  run php "$REPO_ROOT/bin/playwright-ua" "$PROJECT/web"
  [ "$status" -ne 0 ]
  [[ "$output" == *"Usage"* ]]

  run php "$REPO_ROOT/bin/playwright-ua" "$PROJECT/web" '123; rm -rf /'
  [ "$status" -ne 0 ]
  [[ "$output" == *"Usage"* ]]
}

@test "playwright-ua: fails when the test site directory does not exist" {
  run php "$REPO_ROOT/bin/playwright-ua" "$PROJECT/web" 456
  [ "$status" -ne 0 ]
  [[ "$output" == *"sites/simpletest/456 does not exist"* ]]
}

@test "playwright-ua: fails when Drupal cannot write the private key" {
  FAKE_UA_FAIL=1 run php "$REPO_ROOT/bin/playwright-ua" "$PROJECT/web" 123
  [ "$status" -ne 0 ]
  [[ "$output" == *"Could not write the private key"* ]]
}
