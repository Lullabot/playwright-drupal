#!/usr/bin/env bats

# settings.bats — Unit tests for settings/settings.playwright.php.
#
# Like mutex.bats, these need neither DDEV nor Docker: the file is included
# from plain PHP with the one Drupal function it calls stubbed out.

setup() {
  SETTINGS_FILE="$(cd "$(dirname "$BATS_TEST_FILENAME")/.." && pwd)/settings/settings.playwright.php"
  export SETTINGS_FILE
}

# Include the settings file as a test child site request for the given test
# ID, then print the requested $settings key as JSON.
child_site_setting() {
  php -r '
    define("DRUPAL_TEST_IN_CHILD_SITE", TRUE);
    function drupal_valid_test_ua() { return getenv("TEST_ID"); }
    $app_root = "/nonexistent";
    $settings = [];
    $databases = [];
    include getenv("SETTINGS_FILE");
    echo json_encode($settings[$argv[1]] ?? NULL);
  ' "$1"
}

@test "child site: memcache keys are prefixed with the test ID" {
  # Parallel workers share one memcached. Without a per-test prefix they read
  # each other's sessions and log each other in and out.
  TEST_ID=test12345 run child_site_setting memcache
  [ "$status" -eq 0 ]
  [ "$output" = '{"key_prefix":"test12345"}' ]
}

@test "child site: cache bins are prefixed with the test ID" {
  TEST_ID=test12345 run child_site_setting cache_prefix
  [ "$status" -eq 0 ]
  [ "$output" = '{"default":"test12345"}' ]
}

# Like child_site_setting, but with an app root, a container_yamls entry for
# the test site's services.yml, and optionally the PLAYWRIGHT_KEEP_CACHES
# marker that playwright:prepare writes, containing $MARKER.
keep_caches_setting() {
  local app_root="$BATS_TEST_TMPDIR/app"
  mkdir -p "$app_root/sites/simpletest/12345"
  if [ -n "${MARKER+set}" ]; then
    printf '%s' "$MARKER" >"$app_root/sites/simpletest/12345/.playwright-keep-caches"
  fi
  APP_ROOT="$app_root" php -r '
    define("DRUPAL_TEST_IN_CHILD_SITE", TRUE);
    function drupal_valid_test_ua() { return "test12345"; }
    $app_root = getenv("APP_ROOT");
    $site_path = "sites/simpletest/12345";
    $settings = ["container_yamls" => [
      $app_root . "/" . $site_path . "/services.yml",
      "modules/contrib/redis/redis.services.yml",
    ]];
    $databases = [];
    include getenv("SETTINGS_FILE");
    $out = $settings[$argv[1]] ?? NULL;
    echo json_encode(is_array($out) ? array_map(fn ($v) => str_replace($app_root, "APP", $v), $out) : $out);
  ' "$1"
}

@test "child site: aggregates and container are unchanged without the keep-caches marker" {
  run keep_caches_setting file_assets_path
  [ "$status" -eq 0 ]
  [ "$output" = 'null' ]

  run keep_caches_setting container_yamls
  [ "$output" = '["APP\/sites\/simpletest\/12345\/services.yml","modules\/contrib\/redis\/redis.services.yml"]' ]
}

@test "child site: the keep-caches marker shares aggregates between test sites" {
  MARKER=sites/default run keep_caches_setting file_assets_path
  [ "$status" -eq 0 ]
  [ "$output" = '"sites\/simpletest\/assets"' ]
}

@test "child site: the keep-caches marker points container_yamls at the base site" {
  # Otherwise the cached container's key differs for every test site, and
  # none reuses the container cached in the base database.
  MARKER=sites/example.com run keep_caches_setting container_yamls
  [ "$status" -eq 0 ]
  [ "$output" = '["APP\/sites\/example.com\/services.yml","modules\/contrib\/redis\/redis.services.yml"]' ]
}

@test "child site: a trailing slash in the keep-caches marker is ignored" {
  # A doubled slash would change the cached container's key.
  MARKER=sites/example.com/ run keep_caches_setting container_yamls
  [ "$status" -eq 0 ]
  [ "$output" = '["APP\/sites\/example.com\/services.yml","modules\/contrib\/redis\/redis.services.yml"]' ]
}
