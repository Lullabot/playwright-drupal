#!/usr/bin/env bats

# health-check.bats — Unit tests for bin/playwright-health-check.
#
# Like mutex.bats, these need neither DDEV nor Docker. A small Python server
# (health-check-server.py) stands in for the test site, and logs every request
# so the tests can see which hosts were contacted and with which cookies.

setup_file() {
  TEST_DIR="$(cd "$(dirname "$BATS_TEST_FILENAME")" && pwd)"
  export HEALTH_CHECK="$TEST_DIR/../bin/playwright-health-check"

  export PORT_FILE="$BATS_FILE_TMPDIR/port"
  export REQUEST_LOG="$BATS_FILE_TMPDIR/requests.log"
  python3 "$TEST_DIR/health-check-server.py" "$PORT_FILE" "$REQUEST_LOG" 3>&- &
  echo $! >"$BATS_FILE_TMPDIR/server.pid"

  local waited=0
  while [ ! -s "$PORT_FILE" ]; do
    sleep 0.05
    waited=$((waited + 1))
    [ "$waited" -lt 200 ] || return 1
  done
}

teardown_file() {
  kill "$(cat "$BATS_FILE_TMPDIR/server.pid")" 2>/dev/null || true
}

setup() {
  PORT=$(cat "$PORT_FILE")
  BASE="http://127.0.0.1:$PORT"
  : >"$REQUEST_LOG"
}

@test "health check: passes silently when the home page returns 200" {
  run "$HEALTH_CHECK" "$BASE/ok" ua-value 123
  [ "$status" -eq 0 ]
  [ -z "$output" ]
}

@test "health check: sends the test site cookie" {
  run "$HEALTH_CHECK" "$BASE/ok" 'test123%3A1%3Ahash' 123
  [ "$status" -eq 0 ]
  grep -qF "SIMPLETEST_USER_AGENT=test123%3A1%3Ahash" "$REQUEST_LOG"
}

@test "health check: passes a cookie value with spaces and glob characters through intact" {
  run "$HEALTH_CHECK" "$BASE/ok" 'a b*' 123
  [ "$status" -eq 0 ]
  grep -qF "SIMPLETEST_USER_AGENT=a b*" "$REQUEST_LOG"
}

@test "health check: follows a relative redirect on the same host" {
  # Drupal sites with language negotiation redirect / to /en and so on.
  run "$HEALTH_CHECK" "$BASE/redirect" ua-value 123
  [ "$status" -eq 0 ]
  grep -q " /ok SIMPLETEST_USER_AGENT=ua-value$" "$REQUEST_LOG"
}

@test "health check: follows an absolute redirect on the same host" {
  run "$HEALTH_CHECK" "$BASE/redirect-absolute" ua-value 123
  [ "$status" -eq 0 ]
}

@test "health check: follows up to five redirects" {
  run "$HEALTH_CHECK" "$BASE/chain/5" ua-value 123
  [ "$status" -eq 0 ]
}

@test "health check: fails on more than five redirects and says so" {
  run "$HEALTH_CHECK" "$BASE/chain/6" ua-value 123
  [ "$status" -eq 1 ]
  [[ "$output" == *"redirected more than 5 times"* ]]
  [[ "$output" != *"exception"* ]]
}

@test "health check: reports a redirect loop as a redirect problem, not an exception" {
  run "$HEALTH_CHECK" "$BASE/loop" ua-value 456
  [ "$status" -eq 1 ]
  [[ "$output" == *"The test site 456"* ]]
  [[ "$output" == *"redirected more than 5 times"* ]]
  [[ "$output" == *"$BASE/loop"* ]]
  [[ "$output" != *"exception"* ]]
}

@test "health check: fails on a server error and names the URL" {
  run "$HEALTH_CHECK" "$BASE/error" ua-value 789
  [ "$status" -eq 1 ]
  [[ "$output" == *"The test site 789 is not working as it returned HTTP status 500 for $BASE/error."* ]]
  [[ "$output" == *"exception"* ]]
}

@test "health check: fails on a redirect with no Location header" {
  run "$HEALTH_CHECK" "$BASE/no-location" ua-value 123
  [ "$status" -eq 1 ]
  [[ "$output" == *"HTTP status 302"* ]]
}

@test "health check: fails when the site cannot be reached" {
  # Port 1 is privileged and nothing listens on it.
  run "$HEALTH_CHECK" "http://127.0.0.1:1/" ua-value 123
  [ "$status" -eq 1 ]
  [[ "$output" == *"could not connect"* ]]
}

@test "health check: fails on a redirect to another host, even if that host returns 200" {
  # A redirect module, a $base_url override or an SSO provider can send the
  # home page to a production or canonical domain. A 200 from there says
  # nothing about whether the test site works.
  run "$HEALTH_CHECK" "$BASE/offsite" ua-value 123
  [ "$status" -eq 1 ]
  [[ "$output" == *"http://localhost:$PORT/ok"* ]]
}

@test "health check: never contacts another host or sends it the test cookie" {
  run "$HEALTH_CHECK" "$BASE/offsite" ua-value 123
  [ "$status" -eq 1 ]
  grep -q "^127.0.0.1:$PORT /offsite " "$REQUEST_LOG"
  run grep -c "^localhost:" "$REQUEST_LOG"
  [ "$output" = "0" ]
}
