# Changelog

## [2.4.0](https://github.com/Lullabot/playwright-drupal/compare/playwright-drupal-2.3.0...playwright-drupal-2.4.0) (2026-12-22)


### Features

* **screenshot:** add name, beforeScreenshot, and test options ([#498](https://github.com/Lullabot/playwright-drupal/issues/498)) ([e83dfb0](https://github.com/Lullabot/playwright-drupal/commit/e83dfb0ba1c2cef3e8e3e1846885cdc412dfa1cb))


### Bug Fixes

* address review of the user agent script ([b30ea5f](https://github.com/Lullabot/playwright-drupal/commit/b30ea5fb87524a84df980afe9e2d68bb59c28e91))
* **playwright-testing:** restore the scroll position after waitForFrames() ([#497](https://github.com/Lullabot/playwright-drupal/issues/497)) ([c03e844](https://github.com/Lullabot/playwright-drupal/commit/c03e8443f52dfaac7e286688bcc0aad3b5ce28ea))


### Documentation

* fix and relocate the tab order example ([657344c](https://github.com/Lullabot/playwright-drupal/commit/657344c8fe425dd3f33e1601ed45e5fcb3b04a39))
* verify keyboard reachability after forcing focus styles ([f87b02b](https://github.com/Lullabot/playwright-drupal/commit/f87b02bb2acfe61491a2a8180cd963b699c51b72))
* verify keyboard reachability alongside forced focus styles ([#484](https://github.com/Lullabot/playwright-drupal/issues/484)) ([b4d5301](https://github.com/Lullabot/playwright-drupal/commit/b4d5301f9875aa7045e4e5981a4e063b7f5c14d6))


### Performance Improvements

* add PLAYWRIGHT_KEEP_CACHES to keep warm base caches ([#494](https://github.com/Lullabot/playwright-drupal/issues/494)) ([1ae5214](https://github.com/Lullabot/playwright-drupal/commit/1ae5214708b392a298d8581c94d755624e411c62))
* generate one user agent per test without drush ([de35d62](https://github.com/Lullabot/playwright-drupal/commit/de35d62a20757c9de0e93d402459b3bc7da6477b))
* generate one user agent per test without drush ([#493](https://github.com/Lullabot/playwright-drupal/issues/493)) ([ad7fea3](https://github.com/Lullabot/playwright-drupal/commit/ad7fea3e56f85f304aa6149218b60bc76bf983d4))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @lullabot/playwright-testing bumped from 2.0.1 to 2.1.0

## [2.3.0](https://github.com/Lullabot/playwright-drupal/compare/playwright-drupal-2.2.0...playwright-drupal-2.3.0) (2026-12-07)


### Features

* **tasks:** support custom site path in playwright:prepare ([#465](https://github.com/Lullabot/playwright-drupal/issues/465)) ([a0eb004](https://github.com/Lullabot/playwright-drupal/commit/a0eb00445d3d005fa1056a5a7587a188d769568e))

## [2.2.0](https://github.com/Lullabot/playwright-drupal/compare/playwright-drupal-2.1.1...playwright-drupal-2.2.0) (2026-11-30)


### Features

* locate the suite from the package's own location instead of test/playwright ([66494b1](https://github.com/Lullabot/playwright-drupal/commit/66494b165d387524d165e68bbc401ab23103c9ac)), closes [#456](https://github.com/Lullabot/playwright-drupal/issues/456)


### Bug Fixes

* **tasks:** follow redirects in the prepare health check ([#455](https://github.com/Lullabot/playwright-drupal/issues/455)) ([914707c](https://github.com/Lullabot/playwright-drupal/commit/914707c1d09748a087e7d5c0b3614bb661472c01))

## [2.1.1](https://github.com/Lullabot/playwright-drupal/compare/playwright-drupal-2.1.0...playwright-drupal-2.1.1) (2026-11-17)


### Bug Fixes

* **tasks:** only pass --quiet to mysql2sqlite when quiet=1 ([08b6ca7](https://github.com/Lullabot/playwright-drupal/commit/08b6ca79bb790ddd16eacab0e7c4e28914503284))

## [2.1.0](https://github.com/Lullabot/playwright-drupal/compare/playwright-drupal-2.0.1...playwright-drupal-2.1.0) (2026-11-17)


### Features

* **tasks:** add quiet option to mysql-to-sqlite task ([4d722db](https://github.com/Lullabot/playwright-drupal/commit/4d722db67cdf92367692e7f6d83eace37f334267))


### Bug Fixes

* isolate memcache keys per test to prevent parallel worker login collisions ([6fd7374](https://github.com/Lullabot/playwright-drupal/commit/6fd73744b8e968c51ae7c69019046a7b3038f30b))

## [2.0.1](https://github.com/Lullabot/playwright-drupal/compare/playwright-drupal-2.0.0...playwright-drupal-2.0.1) (2026-10-28)


### Bug Fixes

* **deps:** update dependency node to v26 ([#413](https://github.com/Lullabot/playwright-drupal/issues/413)) ([8168852](https://github.com/Lullabot/playwright-drupal/commit/816885215a1cdc02fcd23c45b07109eff8c5a852))


### Documentation

* add screenshots to home page feature cards ([0ca0f02](https://github.com/Lullabot/playwright-drupal/commit/0ca0f0236c6a06b0334a276c74dfdf1e3f80835f))
* regenerate a11y and visual diff screenshots ([d7f2df3](https://github.com/Lullabot/playwright-drupal/commit/d7f2df32eedf87c604198ce94d3e7488354edfc1))
* restore screenshot references on a11y and visual diff pages ([f4112a4](https://github.com/Lullabot/playwright-drupal/commit/f4112a492d2eecf58db60f21d02d4e84eab2e3f3))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @lullabot/playwright-testing bumped from 2.0.0 to 2.0.1

## [2.0.0](https://github.com/Lullabot/playwright-drupal/compare/playwright-drupal-1.17.0...playwright-drupal-2.0.0) (2026-10-20)


### ⚠ BREAKING CHANGES

* Both packages now require the consumer to provide @playwright/test ^1.50.0. Add it as a direct development dependency if it is not already declared. Playwright versions below 1.50.0 are unsupported.

### Bug Fixes

* preflight SQLite test installation prerequisites ([#377](https://github.com/Lullabot/playwright-drupal/issues/377)) ([5c04215](https://github.com/Lullabot/playwright-drupal/commit/5c0421598a906dddefc7fa1d2258e7b57352693d)), closes [#375](https://github.com/Lullabot/playwright-drupal/issues/375)
* share the consumer's Playwright runner ([2b9e574](https://github.com/Lullabot/playwright-drupal/commit/2b9e57416483bf32e460d47916906acbd598056d))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @lullabot/playwright-testing bumped from 1.3.0 to 2.0.0

## [1.17.0](https://github.com/Lullabot/playwright-drupal/compare/playwright-drupal-1.16.1...playwright-drupal-1.17.0) (2026-10-07)


### Features

* **playwright-testing:** expose openAllDetails helper ([aac99e5](https://github.com/Lullabot/playwright-drupal/commit/aac99e5640bd9b6b97fa725caa60bfc2215dfb44))
* **playwright-testing:** extract CKEditor 5 utilities ([64705bd](https://github.com/Lullabot/playwright-drupal/commit/64705bd28e344014150ff91839630f15e099036d))


### Documentation

* move page readiness reference to generic utilities ([ec2e875](https://github.com/Lullabot/playwright-drupal/commit/ec2e8758e33ed4eac7d5331f3647133dc3c2cbd1))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @lullabot/playwright-testing bumped from 1.2.1 to 1.3.0

## [1.16.1](https://github.com/Lullabot/playwright-drupal/compare/playwright-drupal-1.16.0...playwright-drupal-1.16.1) (2026-10-06)


### Bug Fixes

* **playwright-testing:** detect legacy anonymous accessibility snapshots ([5e7296a](https://github.com/Lullabot/playwright-drupal/commit/5e7296a8632c4f289549ea718c7f105d474e8781))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @lullabot/playwright-testing bumped from 1.2.0 to 1.2.1

## [1.16.0](https://github.com/Lullabot/playwright-drupal/compare/playwright-drupal-1.15.0...playwright-drupal-1.16.0) (2026-10-06)


### Features

* **playwright-testing:** expose WebKit autofocus workaround ([3771eee](https://github.com/Lullabot/playwright-drupal/commit/3771eeea41d26c107c45877c5989fb5794a791af))


### Bug Fixes

* suppress delayed native autofocus in WebKit ([36f29e3](https://github.com/Lullabot/playwright-drupal/commit/36f29e39611910b06d13081a3c62df71e8fdd3db))


### Documentation

* include generic testing guides in documentation site ([e1c77d2](https://github.com/Lullabot/playwright-drupal/commit/e1c77d2f5d95cdab5dd9f2466690ac0b2a4849c8))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @lullabot/playwright-testing bumped from 1.1.0 to 1.2.0

## [1.15.0](https://github.com/Lullabot/playwright-drupal/compare/playwright-drupal-1.14.1...playwright-drupal-1.15.0) (2026-10-02)


### Features

* show a red X for failing test results ([#354](https://github.com/Lullabot/playwright-drupal/issues/354)) ([b3ddcc5](https://github.com/Lullabot/playwright-drupal/commit/b3ddcc5082bab4af394b936fe1233c5d9bff39ff))


### Bug Fixes

* report shared a11y baseline entries stale after both scans ([9725419](https://github.com/Lullabot/playwright-drupal/commit/9725419c464c5b95559934ac78d1d768da20d503)), closes [#353](https://github.com/Lullabot/playwright-drupal/issues/353)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @lullabot/playwright-testing bumped from 1.0.1 to 1.1.0

## [1.14.1](https://github.com/Lullabot/playwright-drupal/compare/playwright-drupal-1.14.0...playwright-drupal-1.14.1) (2026-10-01)


### Bug Fixes

* normalize package binary paths ([fb0b5f6](https://github.com/Lullabot/playwright-drupal/commit/fb0b5f692320278684cd3326d3c0654e8e48a747))
* sync workspace dependency and release configuration ([#349](https://github.com/Lullabot/playwright-drupal/issues/349)) ([a387f32](https://github.com/Lullabot/playwright-drupal/commit/a387f329d54052bc4ad278ba96df6fb52d24af10))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @lullabot/playwright-testing bumped from 0.1.0 to 1.0.1

## [1.14.0](https://github.com/Lullabot/playwright-drupal/compare/playwright-drupal-1.13.0...playwright-drupal-1.14.0) (2026-10-01)


### Features

* add Drupal compatibility adapter ([13768b3](https://github.com/Lullabot/playwright-drupal/commit/13768b31963a2ada743506c00c975c8fad9433df))
* extract generic accessibility core ([f3cb708](https://github.com/Lullabot/playwright-drupal/commit/f3cb708ed5da4f3d6d8ac7e0cada69ca99704895))
* extract generic playwright foundations ([370fbf0](https://github.com/Lullabot/playwright-drupal/commit/370fbf0fce58420786248006e7130c15732884da))
* extract generic visual test definitions ([4613d1e](https://github.com/Lullabot/playwright-drupal/commit/4613d1e42d12dd129954788af8838680ce0fe7a1))
* release @lullabot/playwright-testing as 1.0.0 ([cf878e6](https://github.com/Lullabot/playwright-drupal/commit/cf878e6e8b692baaaf37304296238fef25bfec7e))


### Documentation

* document generic Playwright package ([31732bc](https://github.com/Lullabot/playwright-drupal/commit/31732bceed557bbcc5de549217b861a1a019ba49))

## [1.13.0](https://github.com/Lullabot/playwright-drupal/compare/playwright-drupal-1.12.1...playwright-drupal-1.13.0) (2026-10-01)


### Features

* add opt-in locator-derived screenshot clips ([27c3dbc](https://github.com/Lullabot/playwright-drupal/commit/27c3dbccdda6482b3d5b04e9615af38b49e53cd9))

## [1.12.1](https://github.com/Lullabot/playwright-drupal/compare/playwright-drupal-1.12.0...playwright-drupal-1.12.1) (2026-09-30)


### Bug Fixes

* **a11y:** match legacy snapshots case-sensitively in snapshotExists ([d3ea560](https://github.com/Lullabot/playwright-drupal/commit/d3ea5603882f6900ddd27c1fa6a73ed420b4d8bc))

## [1.12.0](https://github.com/Lullabot/playwright-drupal/compare/playwright-drupal-1.11.0...playwright-drupal-1.12.0) (2026-09-28)


### Features

* **forms:** add safe Drupal form save helper ([#325](https://github.com/Lullabot/playwright-drupal/issues/325)) ([89cf3ac](https://github.com/Lullabot/playwright-drupal/commit/89cf3acebe234fa53a42dd3e5100073c52f12b27))
* **github:** report flaky tests in comments ([5363979](https://github.com/Lullabot/playwright-drupal/commit/5363979e7307b82986f2e24909fdf195aa8ef54a)), closes [#330](https://github.com/Lullabot/playwright-drupal/issues/330)
* **screenshot:** add cross-browser interaction states ([af37a0e](https://github.com/Lullabot/playwright-drupal/commit/af37a0e48e706f8776e6b90be810839d7a5fd85e)), closes [#322](https://github.com/Lullabot/playwright-drupal/issues/322)
* **screenshot:** clear hover state before capture ([d658e55](https://github.com/Lullabot/playwright-drupal/commit/d658e55ece5330a55a91ae55e95f869c2fdb6eb4))
* **screenshot:** expose clip option ([40b8b64](https://github.com/Lullabot/playwright-drupal/commit/40b8b64c5d5dd7310a9466d6910df338ff0d6e8c))
* **screenshot:** expose stylePath option ([d859409](https://github.com/Lullabot/playwright-drupal/commit/d859409335ef87291829e7916287ad8c0d4b92a3))
* **visualdiff:** force CSS pseudo-states ([1974c41](https://github.com/Lullabot/playwright-drupal/commit/1974c41db3e5b167e1de89de6c5992c7b6270615)), closes [#322](https://github.com/Lullabot/playwright-drupal/issues/322)


### Bug Fixes

* **frames:** wait for iframe load state ([53091f5](https://github.com/Lullabot/playwright-drupal/commit/53091f5a0d6bebb8c3722271d848f0ef5e269e70))
* **screenshot:** load frames before images ([8a9dde9](https://github.com/Lullabot/playwright-drupal/commit/8a9dde9c10d91cccfa1bdd9a3a5c53b3d01519f1))


### Performance Improvements

* store browser profiles on ddev tmpfs ([55539b9](https://github.com/Lullabot/playwright-drupal/commit/55539b9f5a618143ebe9cde5828ec94266a6089c))

## [1.11.0](https://github.com/Lullabot/playwright-drupal/compare/playwright-drupal-1.10.0...playwright-drupal-1.11.0) (2026-09-08)


### Features

* **github:** send the last two media types GitHub renders ([ca6e7f7](https://github.com/Lullabot/playwright-drupal/commit/ca6e7f7ec5a13ec7e2274bdd94d2994aeb212ec4))


### Bug Fixes

* **github:** skip an oversized screenshot rather than stopping the run ([29209b2](https://github.com/Lullabot/playwright-drupal/commit/29209b25781fb46abe6461ec11c1c604a637e1e4))


### Documentation

* **github:** say why gh --attach does not replace the upload token ([445f7db](https://github.com/Lullabot/playwright-drupal/commit/445f7dbc69557efc05fd384cbe8551dc21d63cf6))
* remove gh cli docs ([3f9550a](https://github.com/Lullabot/playwright-drupal/commit/3f9550ac0e33900707e8f69560965dd51dd3c680))

## [1.10.0](https://github.com/Lullabot/playwright-drupal/compare/playwright-drupal-1.9.2...playwright-drupal-1.10.0) (2026-08-21)


### Features

* add an opt-in machine-wide mutex for Playwright runs ([33f8e59](https://github.com/Lullabot/playwright-drupal/commit/33f8e5980973eeae1a925fc590312fe77561211d))

## [1.9.2](https://github.com/Lullabot/playwright-drupal/compare/playwright-drupal-1.9.1...playwright-drupal-1.9.2) (2026-08-17)


### Bug Fixes

* **images:** settle the image wait on error as well as load ([ca49e0b](https://github.com/Lullabot/playwright-drupal/commit/ca49e0b34d66c266f33101452d8c2d2f910e9091))

## [1.9.1](https://github.com/Lullabot/playwright-drupal/compare/playwright-drupal-1.9.0...playwright-drupal-1.9.1) (2026-08-15)


### Bug Fixes

* **github:** read attachments written on the other side of a container ([#280](https://github.com/Lullabot/playwright-drupal/issues/280)) ([26015b8](https://github.com/Lullabot/playwright-drupal/commit/26015b8da1104139107940fc1b71343577577a3c))

## [1.9.0](https://github.com/Lullabot/playwright-drupal/compare/playwright-drupal-1.8.2...playwright-drupal-1.9.0) (2026-08-15)


### Features

* **github:** embed failure screenshots in a sticky comment ([d32ace1](https://github.com/Lullabot/playwright-drupal/commit/d32ace16e5533944df245a0aa4281dc3077b3ca8))


### Performance Improvements

* **test:** drop redundant ddev restart after add-on install ([8c8b370](https://github.com/Lullabot/playwright-drupal/commit/8c8b370ab2e944ae9a7a1e2e5881d5d4c3dcd88b))

## [1.8.2](https://github.com/Lullabot/playwright-drupal/compare/playwright-drupal-1.8.1...playwright-drupal-1.8.2) (2026-08-14)


### Bug Fixes

* **screenshot:** settle each video correctly and hand playback back ([8ce3398](https://github.com/Lullabot/playwright-drupal/commit/8ce3398f6ec8a13a47d6c4c9e62235b12e3b711c))
* **screenshot:** settle videos before capturing ([c6ba00b](https://github.com/Lullabot/playwright-drupal/commit/c6ba00be3f3c1b88a7589ba78ea48fb225dfe8d0))


### Documentation

* remove verbose docs ([ab3a591](https://github.com/Lullabot/playwright-drupal/commit/ab3a591f134ec87d4318c3667694d8a28fc39b3f))

## [1.8.1](https://github.com/Lullabot/playwright-drupal/compare/playwright-drupal-1.8.0...playwright-drupal-1.8.1) (2026-08-07)


### Bug Fixes

* **images:** report images that never decode instead of giving up silently ([360c084](https://github.com/Lullabot/playwright-drupal/commit/360c0844d0600d4d1963ce8a6745b899d02d5557))

## [1.8.0](https://github.com/Lullabot/playwright-drupal/compare/playwright-drupal-1.7.4...playwright-drupal-1.8.0) (2026-07-03)


### Features

* allow overriding hardcoded /var/www/html via PLAYWRIGHT_DRUPAL_ROOT ([45a0b1a](https://github.com/Lullabot/playwright-drupal/commit/45a0b1a84c9471424db6856653f0f5d82187dd82))
* **screenshot:** blur the active element before capturing ([4e2a377](https://github.com/Lullabot/playwright-drupal/commit/4e2a37723eac1dc3144225c50b02a6ecd4716dbe))


### Bug Fixes

* **images:** wait for images to decode and recover errored ones ([86f8b9e](https://github.com/Lullabot/playwright-drupal/commit/86f8b9ef96d85cad6d106aff2eeee17c62ae966e))
* **screenshot:** harden image-decode and blur waits ([df5c4ce](https://github.com/Lullabot/playwright-drupal/commit/df5c4cea12616c115220de5d4dabff20ee07ba07))
* **screenshot:** wait for web fonts before capturing ([01b0b02](https://github.com/Lullabot/playwright-drupal/commit/01b0b02a9584810c22397586cf234ecb815e8e3e))


### Documentation

* clarify ddev support ([b6c912b](https://github.com/Lullabot/playwright-drupal/commit/b6c912b5c819bb7e51acb7beaf7d33295c5fcb48))
* document DDEV-based CI support and non-DDEV won't-fix policy ([60b4647](https://github.com/Lullabot/playwright-drupal/commit/60b464788e3b2311912accb4c4e9fb48f0ca8832))
* document font/blur/image-decode screenshot behavior ([3c987ec](https://github.com/Lullabot/playwright-drupal/commit/3c987ece72b876fdfffbdc63c4a1e7cb9189d344))

## [1.7.4](https://github.com/Lullabot/playwright-drupal/compare/playwright-drupal-1.7.3...playwright-drupal-1.7.4) (2026-06-04)


### Bug Fixes

* **testcase:** handle spawn errors on prepare/cleanup child processes ([#194](https://github.com/Lullabot/playwright-drupal/issues/194)) ([ce6dc6f](https://github.com/Lullabot/playwright-drupal/commit/ce6dc6fd03aafe20f6885d42c83cb40d463f82ae))

## [1.7.3](https://github.com/Lullabot/playwright-drupal/compare/playwright-drupal-1.7.2...playwright-drupal-1.7.3) (2026-05-07)


### Documentation

* fix installation instructions ([#167](https://github.com/Lullabot/playwright-drupal/issues/167)) ([a1c11a3](https://github.com/Lullabot/playwright-drupal/commit/a1c11a365dacd552e90b6510465629fe7da8056f))

## [1.7.2](https://github.com/Lullabot/playwright-drupal/compare/playwright-drupal-1.7.1...playwright-drupal-1.7.2) (2026-05-01)


### Documentation

* show all published versions in tugboat previews ([#160](https://github.com/Lullabot/playwright-drupal/issues/160)) ([559cb9c](https://github.com/Lullabot/playwright-drupal/commit/559cb9c5f8cfd1026c60f20b1768e8c0b5b294f2))
* show latest alias in version menu ([#159](https://github.com/Lullabot/playwright-drupal/issues/159)) ([bfd0efa](https://github.com/Lullabot/playwright-drupal/commit/bfd0efadb82659c7388398101fb5012c48fd3598))

## [1.7.1](https://github.com/Lullabot/playwright-drupal/compare/playwright-drupal-1.7.0...playwright-drupal-1.7.1) (2026-04-30)


### Bug Fixes

* **entities:** resolve entity ID via drupalSettings on pathauto-aliased redirects ([c6fd358](https://github.com/Lullabot/playwright-drupal/commit/c6fd35892294065b18938094ca450466c624eec2))

## [1.7.0](https://github.com/Lullabot/playwright-drupal/compare/playwright-drupal-1.6.0...playwright-drupal-1.7.0) (2026-04-21)


### Features

* **login:** accept numeric user ID ([#151](https://github.com/Lullabot/playwright-drupal/issues/151)) ([0a86f89](https://github.com/Lullabot/playwright-drupal/commit/0a86f89f3d0647bd45433a38bb864d38cea0af06))

## [1.6.0](https://github.com/Lullabot/playwright-drupal/compare/playwright-drupal-1.5.1...playwright-drupal-1.6.0) (2026-04-21)


### Features

* **a11y:** default new tests to baseline mode, preserve snapshot mode for existing ([#120](https://github.com/Lullabot/playwright-drupal/issues/120)) ([eda6d43](https://github.com/Lullabot/playwright-drupal/commit/eda6d430d8d9e1f782d4e5784bd03825a0f2df23))
* add baseline allowlist and a11y fixture helper ([#105](https://github.com/Lullabot/playwright-drupal/issues/105)) ([37cd52e](https://github.com/Lullabot/playwright-drupal/commit/37cd52e397ae69ed2d41148857c423c739f78faa))
* add GitHub a11y annotations action and CLI ([4c90232](https://github.com/Lullabot/playwright-drupal/commit/4c902320b30ac6899a3eba86c260554d453328ad))
* add MkDocs documentation site with versioned GitHub Pages deployment ([#113](https://github.com/Lullabot/playwright-drupal/issues/113)) ([fd70861](https://github.com/Lullabot/playwright-drupal/commit/fd708614bbfad71fb85847371f18a5e894e3483e))
* add screenshotViolations option to highlight a11y errors ([e9e83cf](https://github.com/Lullabot/playwright-drupal/commit/e9e83cf5451bd3db559ad7f350bd88d23fdc023a))
* crop a11y screenshots to violation area and optimize with ImageMagick ([#112](https://github.com/Lullabot/playwright-drupal/issues/112)) ([fe0b2b5](https://github.com/Lullabot/playwright-drupal/commit/fe0b2b51b0060382bed2a13bf3b135b79098269f))
* extract checkAccessibility() with configurable options ([#104](https://github.com/Lullabot/playwright-drupal/issues/104)) ([03e4009](https://github.com/Lullabot/playwright-drupal/commit/03e4009de979a626c87bd96fc618a32f7b182a4e))
* **util:** add autosaveForm utilities ([#135](https://github.com/Lullabot/playwright-drupal/issues/135)) ([7cdd77c](https://github.com/Lullabot/playwright-drupal/commit/7cdd77cda47adb2e4c073dc96792258e1662e255))
* **util:** add Ckeditor5 class ([#128](https://github.com/Lullabot/playwright-drupal/issues/128)) ([0f0d939](https://github.com/Lullabot/playwright-drupal/commit/0f0d939186e2853d4f0f374e57fdda9626f084af))
* **util:** add dblog utilities ([#130](https://github.com/Lullabot/playwright-drupal/issues/130)) ([8276bea](https://github.com/Lullabot/playwright-drupal/commit/8276beacf9b3ae815a7a79b7eb7e841fb6635132))
* **util:** add entities.extractEntityIdFromPage ([#127](https://github.com/Lullabot/playwright-drupal/issues/127)) ([f278c93](https://github.com/Lullabot/playwright-drupal/commit/f278c938c4aee4fd298517aec4dd437c0c4776d7))
* **util:** add forms module for Drupal AJAX, gin, and submit plumbing ([#126](https://github.com/Lullabot/playwright-drupal/issues/126)) ([fdfcdb0](https://github.com/Lullabot/playwright-drupal/commit/fdfcdb00a4379337ccea2d6efb397017435c7174))
* **util:** add managedFile.uploadManagedFile ([#134](https://github.com/Lullabot/playwright-drupal/issues/134)) ([5a46ea0](https://github.com/Lullabot/playwright-drupal/commit/5a46ea0d9e38904f5f3b49e143620c32459c4729))
* **util:** add mediaLibrary.selectFirstMediaFromLibrary ([#133](https://github.com/Lullabot/playwright-drupal/issues/133)) ([ba81241](https://github.com/Lullabot/playwright-drupal/commit/ba812414487bb7d66a1bab3543c8c52f695285a0))
* **util:** add modules probe utilities ([#129](https://github.com/Lullabot/playwright-drupal/issues/129)) ([581940c](https://github.com/Lullabot/playwright-drupal/commit/581940c83ea301fa090898549b6920200c35ac9b))
* **util:** add oembed.fillOembedUrl ([#132](https://github.com/Lullabot/playwright-drupal/issues/132)) ([4d83fb8](https://github.com/Lullabot/playwright-drupal/commit/4d83fb82687074ae807dccc6e468b040f5bf8842))
* **util:** add statusReport parser ([#131](https://github.com/Lullabot/playwright-drupal/issues/131)) ([3df29a7](https://github.com/Lullabot/playwright-drupal/commit/3df29a73bf46d657773c9275b40b48c3f8a4c72c))


### Bug Fixes

* **a11y-annotations:** pipe summary stdout to $GITHUB_STEP_SUMMARY ([055acd5](https://github.com/Lullabot/playwright-drupal/commit/055acd5184c19bb9f78eb5e9a516843bf662e5b7))
* **a11y-annotations:** run npx inside the playwright install dir ([8976f99](https://github.com/Lullabot/playwright-drupal/commit/8976f99df9547755c2061250e5c5ac41a17faeab))
* **a11y:** treat 'missing' as baseline mode, not snapshot mode ([#124](https://github.com/Lullabot/playwright-drupal/issues/124)) ([41467c1](https://github.com/Lullabot/playwright-drupal/commit/41467c146b1e2a9b663910e9983a5037bcd1612f))

## [1.5.1](https://github.com/Lullabot/playwright-drupal/compare/playwright-drupal-1.5.0...playwright-drupal-1.5.1) (2026-04-02)


### Bug Fixes

* remove docroot prefix from DRUPAL_DEV_SITE_PATH ([#101](https://github.com/Lullabot/playwright-drupal/issues/101)) ([ee29770](https://github.com/Lullabot/playwright-drupal/commit/ee29770e6b3888899cb0662f8d1f18991e672844))

## [1.5.0](https://github.com/Lullabot/playwright-drupal/compare/playwright-drupal-1.4.1...playwright-drupal-1.5.0) (2026-04-02)


### Features

* capture CLI output as test attachments ([#97](https://github.com/Lullabot/playwright-drupal/issues/97)) ([96668e9](https://github.com/Lullabot/playwright-drupal/commit/96668e985f85e11cf916a570f93885fa3f2bfea0))


### Bug Fixes

* make login() theme-agnostic ([#98](https://github.com/Lullabot/playwright-drupal/issues/98)) ([79306e5](https://github.com/Lullabot/playwright-drupal/commit/79306e5bdf3f16b50693d586634382339b7d8d31))
* set DRUPAL_DEV_SITE_PATH so drush recipe works in test isolation ([#99](https://github.com/Lullabot/playwright-drupal/issues/99)) ([fa94748](https://github.com/Lullabot/playwright-drupal/commit/fa94748e0db6daec02e7b2e855efa928669e75f3))

## [1.4.1](https://github.com/Lullabot/playwright-drupal/compare/playwright-drupal-1.4.0...playwright-drupal-1.4.1) (2026-04-01)


### Bug Fixes

* pin mysql-to-sqlite3 to 2.5.5 due to regression in 2.5.6 ([6336542](https://github.com/Lullabot/playwright-drupal/commit/63365428393c3058256f6097c15d1568f5904448))

## [1.4.0](https://github.com/Lullabot/playwright-drupal/compare/playwright-drupal-1.3.0...playwright-drupal-1.4.0) (2026-03-27)


### Features

* detect incorrect import from packages/ in config ([#89](https://github.com/Lullabot/playwright-drupal/issues/89)) ([3b4e132](https://github.com/Lullabot/playwright-drupal/commit/3b4e132d515be2942780cd0bde5110095763dafa))
* support TypeScript 6 ([#87](https://github.com/Lullabot/playwright-drupal/issues/87)) ([987d6c3](https://github.com/Lullabot/playwright-drupal/commit/987d6c315c4ddf815c4a66caf75639778746dfe4))

## [1.3.0](https://github.com/Lullabot/playwright-drupal/compare/playwright-drupal-1.2.0...playwright-drupal-1.3.0) (2026-03-23)


### Features

* add definePlaywrightDrupalConfig() config helper ([#77](https://github.com/Lullabot/playwright-drupal/issues/77)) ([4475def](https://github.com/Lullabot/playwright-drupal/commit/4475def0563fbda0ac018571e14253fdaf932552))
* add global mask support for visual diff screenshots ([#73](https://github.com/Lullabot/playwright-drupal/issues/73)) ([ae4b495](https://github.com/Lullabot/playwright-drupal/commit/ae4b495c85fe076906cea5cb86c0b3b29d3c83eb))
* add login helper utility ([#78](https://github.com/Lullabot/playwright-drupal/issues/78)) ([67cf077](https://github.com/Lullabot/playwright-drupal/commit/67cf077ae19c74385385e25818112f6a195c00bc))
* add mysql-to-sqlite conversion task ([#75](https://github.com/Lullabot/playwright-drupal/issues/75)) ([d4c4d5e](https://github.com/Lullabot/playwright-drupal/commit/d4c4d5e6bfc393826f1c9ac5adc32cf0231bb02b))


### Bug Fixes

* apply deprecation suppression during setup and test execution ([ed794a2](https://github.com/Lullabot/playwright-drupal/commit/ed794a28ba2f87c6bfc43ab609e932aabc55d5c7))
* suppress deprecation headers in test child sites ([1cda7b3](https://github.com/Lullabot/playwright-drupal/commit/1cda7b3af8a2be1e3e2eb845852f433eb06a4899))

## [1.2.0](https://github.com/Lullabot/playwright-drupal/compare/playwright-drupal-1.1.0...playwright-drupal-1.2.0) (2026-03-16)


### Features

* add Mockable interface and mock integration to visualdiff ([7458990](https://github.com/Lullabot/playwright-drupal/commit/745899063da073deda6f01536516ece101a23701))
* add Vitest unit tests for YoutubeMock and iframe mock docs ([ac291f1](https://github.com/Lullabot/playwright-drupal/commit/ac291f15122fbbc852c5ec1e2442969fecc4c72e))
* add YoutubeMock class and package exports ([8819542](https://github.com/Lullabot/playwright-drupal/commit/88195423c055d4bcccd2247dc821a49b04c77636))
* detect docroot from composer.json instead of hardcoding web/ ([#59](https://github.com/Lullabot/playwright-drupal/issues/59)) ([9c5ba1b](https://github.com/Lullabot/playwright-drupal/commit/9c5ba1bca77d5923e4382726a511d1393fbe7552))

## [1.1.0](https://github.com/Lullabot/playwright-drupal/compare/playwright-drupal-1.0.7...playwright-drupal-1.1.0) (2026-03-11)


### Features

* add local commit message enforcement with commitlint and husky ([1809ea5](https://github.com/Lullabot/playwright-drupal/commit/1809ea5bebf472d39c5f568c8aa09fb6c665fdfb))
* disable ACID compliance for faster tests ([eabdc0a](https://github.com/Lullabot/playwright-drupal/commit/eabdc0a00ddef793064b42251fff259d20b5fe8a))
* gitignore lib/, add files allowlist, and fix npm packaging ([#61](https://github.com/Lullabot/playwright-drupal/issues/61)) ([35643c5](https://github.com/Lullabot/playwright-drupal/commit/35643c5c9d9c40c056292738bca3b870aff83d00))
* run pre-commit tests only when testable files are staged ([eb57ec0](https://github.com/Lullabot/playwright-drupal/commit/eb57ec0fb380654554e57843a06c4378b5059036))


### Bug Fixes

* add Playwright 1.56+ compatibility ([13e18ad](https://github.com/Lullabot/playwright-drupal/commit/13e18ad8aad7d086f881cd635d48fe6da771de2b))
* add repository URL for npm provenance ([#63](https://github.com/Lullabot/playwright-drupal/issues/63)) ([5db4fd6](https://github.com/Lullabot/playwright-drupal/commit/5db4fd6fe9e33bdea0103ed313d2d778d0f01ec4))
* corrupt cache tables when generating cookie strings ([cb7d1fa](https://github.com/Lullabot/playwright-drupal/commit/cb7d1fa4c601df3df21d81de7e7ee35ba19bcdd3))
* **deps:** update dependency @types/node to v24 ([#28](https://github.com/Lullabot/playwright-drupal/issues/28)) ([acc9a98](https://github.com/Lullabot/playwright-drupal/commit/acc9a98d0238652b0223ce596917e8e7c34b2412))
* use correct CLAUDECODE env var (no underscore) in pre-commit hook ([6437d8b](https://github.com/Lullabot/playwright-drupal/commit/6437d8ba280a44d4bcafe90b445fa54486bca5f7))

## [1.1.0](https://github.com/Lullabot/playwright-drupal/compare/playwright-drupal-1.0.7...playwright-drupal-1.1.0) (2026-03-10)


### Features

* add local commit message enforcement with commitlint and husky ([1809ea5](https://github.com/Lullabot/playwright-drupal/commit/1809ea5bebf472d39c5f568c8aa09fb6c665fdfb))
* disable ACID compliance for faster tests ([eabdc0a](https://github.com/Lullabot/playwright-drupal/commit/eabdc0a00ddef793064b42251fff259d20b5fe8a))
* gitignore lib/, add files allowlist, and fix npm packaging ([#61](https://github.com/Lullabot/playwright-drupal/issues/61)) ([35643c5](https://github.com/Lullabot/playwright-drupal/commit/35643c5c9d9c40c056292738bca3b870aff83d00))
* run pre-commit tests only when testable files are staged ([eb57ec0](https://github.com/Lullabot/playwright-drupal/commit/eb57ec0fb380654554e57843a06c4378b5059036))


### Bug Fixes

* add Playwright 1.56+ compatibility ([13e18ad](https://github.com/Lullabot/playwright-drupal/commit/13e18ad8aad7d086f881cd635d48fe6da771de2b))
* corrupt cache tables when generating cookie strings ([cb7d1fa](https://github.com/Lullabot/playwright-drupal/commit/cb7d1fa4c601df3df21d81de7e7ee35ba19bcdd3))
* **deps:** update dependency @types/node to v24 ([#28](https://github.com/Lullabot/playwright-drupal/issues/28)) ([acc9a98](https://github.com/Lullabot/playwright-drupal/commit/acc9a98d0238652b0223ce596917e8e7c34b2412))
* use correct CLAUDECODE env var (no underscore) in pre-commit hook ([6437d8b](https://github.com/Lullabot/playwright-drupal/commit/6437d8ba280a44d4bcafe90b445fa54486bca5f7))
