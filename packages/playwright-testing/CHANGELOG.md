# Changelog

## [2.1.0](https://github.com/Lullabot/playwright-drupal/compare/playwright-testing-2.0.1...playwright-testing-2.1.0) (2026-12-22)


### Features

* **screenshot:** add name, beforeScreenshot, and test options ([#498](https://github.com/Lullabot/playwright-drupal/issues/498)) ([e83dfb0](https://github.com/Lullabot/playwright-drupal/commit/e83dfb0ba1c2cef3e8e3e1846885cdc412dfa1cb))


### Bug Fixes

* **playwright-testing:** restore the scroll position after waitForFrames() ([#497](https://github.com/Lullabot/playwright-drupal/issues/497)) ([c03e844](https://github.com/Lullabot/playwright-drupal/commit/c03e8443f52dfaac7e286688bcc0aad3b5ce28ea))

## [2.0.1](https://github.com/Lullabot/playwright-drupal/compare/playwright-testing-2.0.0...playwright-testing-2.0.1) (2026-10-28)


### Bug Fixes

* **deps:** update dependency node to v26 ([#413](https://github.com/Lullabot/playwright-drupal/issues/413)) ([8168852](https://github.com/Lullabot/playwright-drupal/commit/816885215a1cdc02fcd23c45b07109eff8c5a852))

## [2.0.0](https://github.com/Lullabot/playwright-drupal/compare/playwright-testing-1.3.0...playwright-testing-2.0.0) (2026-10-20)


### ⚠ BREAKING CHANGES

* Both packages now require the consumer to provide @playwright/test ^1.50.0. Add it as a direct development dependency if it is not already declared. Playwright versions below 1.50.0 are unsupported.

### Bug Fixes

* share the consumer's Playwright runner ([2b9e574](https://github.com/Lullabot/playwright-drupal/commit/2b9e57416483bf32e460d47916906acbd598056d))

## [1.3.0](https://github.com/Lullabot/playwright-drupal/compare/playwright-testing-1.2.1...playwright-testing-1.3.0) (2026-10-07)


### Features

* **playwright-testing:** expose openAllDetails helper ([aac99e5](https://github.com/Lullabot/playwright-drupal/commit/aac99e5640bd9b6b97fa725caa60bfc2215dfb44))
* **playwright-testing:** extract CKEditor 5 utilities ([64705bd](https://github.com/Lullabot/playwright-drupal/commit/64705bd28e344014150ff91839630f15e099036d))

## [1.2.1](https://github.com/Lullabot/playwright-drupal/compare/playwright-testing-1.2.0...playwright-testing-1.2.1) (2026-10-06)


### Bug Fixes

* **playwright-testing:** detect legacy anonymous accessibility snapshots ([5e7296a](https://github.com/Lullabot/playwright-drupal/commit/5e7296a8632c4f289549ea718c7f105d474e8781))

## [1.2.0](https://github.com/Lullabot/playwright-drupal/compare/playwright-testing-1.1.0...playwright-testing-1.2.0) (2026-10-06)


### Features

* **playwright-testing:** expose WebKit autofocus workaround ([3771eee](https://github.com/Lullabot/playwright-drupal/commit/3771eeea41d26c107c45877c5989fb5794a791af))

## [1.1.0](https://github.com/Lullabot/playwright-drupal/compare/playwright-testing-1.0.1...playwright-testing-1.1.0) (2026-10-02)


### Features

* show a red X for failing test results ([#354](https://github.com/Lullabot/playwright-drupal/issues/354)) ([b3ddcc5](https://github.com/Lullabot/playwright-drupal/commit/b3ddcc5082bab4af394b936fe1233c5d9bff39ff))


### Bug Fixes

* report shared a11y baseline entries stale after both scans ([9725419](https://github.com/Lullabot/playwright-drupal/commit/9725419c464c5b95559934ac78d1d768da20d503)), closes [#353](https://github.com/Lullabot/playwright-drupal/issues/353)

## [1.0.1](https://github.com/Lullabot/playwright-drupal/compare/playwright-testing-1.0.0...playwright-testing-1.0.1) (2026-10-01)


### Bug Fixes

* normalize package binary paths ([fb0b5f6](https://github.com/Lullabot/playwright-drupal/commit/fb0b5f692320278684cd3326d3c0654e8e48a747))

## [1.0.0](https://github.com/Lullabot/playwright-drupal/compare/playwright-testing-0.1.0...playwright-testing-1.0.0) (2026-10-01)


### Features

* add Drupal compatibility adapter ([13768b3](https://github.com/Lullabot/playwright-drupal/commit/13768b31963a2ada743506c00c975c8fad9433df))
* extract generic accessibility core ([f3cb708](https://github.com/Lullabot/playwright-drupal/commit/f3cb708ed5da4f3d6d8ac7e0cada69ca99704895))
* extract generic playwright foundations ([370fbf0](https://github.com/Lullabot/playwright-drupal/commit/370fbf0fce58420786248006e7130c15732884da))
* extract generic visual test definitions ([4613d1e](https://github.com/Lullabot/playwright-drupal/commit/4613d1e42d12dd129954788af8838680ce0fe7a1))
