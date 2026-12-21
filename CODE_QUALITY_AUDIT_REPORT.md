# Code Quality, Security & Audit Report

**Project:** Video Streaming & E-Learning Platform (`videoStreeming`)  
**Scope:** `backend-mock/`, `user-web-app/`, `admin-web-app/`, `mobile_app/`  
**Audit Date:** 2026-12-16  

---

## 1. Executive Summary

A phase-by-phase codebase audit, security remediation, bug/reliability fix pass, lint cleanup, safe dependency update pass, and regression test expansion were completed across the backend services, both React web portals, and the React Native mobile application, preserving the existing UI/UX, styling, workflows, and API contracts.

Key outcomes verified locally after final edits:
- **ESLint (`user-web-app/src`):** Reduced from `100` problems (`40` errors, `60` warnings) to **`0` errors, `0` warnings**.
- **ESLint (`admin-web-app/src`):** Reduced from `130` problems (`20` errors, `110` warnings) to **`0` errors, `0` warnings**.
- **ESLint (`mobile_app`, non-formatting rules):** Resolved the crashing `ScrollView` undefined JSX reference in `mobile_app/src/screens/PlayerScreen.js` and missing hook dependencies in `DashboardScreen.js` / `PlayerScreen.js` (`0` errors, `15` minor style/inline-style warnings remaining; `prettier`/formatting rules reported `382` formatting items in baseline `npm run lint`).
- **Backend Security (`backend-mock`):** Fixed Python `-c` code injection in subtitle generation, blocked path traversal on static uploads/chunk merge/subtitle routes, validated HTTP `Range` headers (`416`), enforced fail-closed production `JWT_SECRET`/`JWT_REFRESH_SECRET` loading via `backend-mock/securityUtils.js`, eliminated an authentication bypass and password-hash leak on `/VdUser`, gated admin category/draft/bulk mutations behind verified admin JWTs, enforced password policy on user/admin creation, restricted CORS to trusted origins, added security headers and auth/upload rate limiting, and made `db.json` writes atomic.
- **Production Builds:** Both `user-web-app` (`main.d74d59c3.js`, `276.26 kB` gzip) and `admin-web-app` (clean build after clearing stale `.cache`, `main.2984045d.js`, `404.1 kB` gzip) compiled with **`0` warnings and `0` errors**.
- **Automated Tests:**
  - `user-web-app`: **`30/30` suites, `281/281` tests passed** (up from `27/27` suites, `268/268` tests).
  - `admin-web-app`: **`24/24` suites, `187/187` tests passed** (up from `22/22` suites, `178/178` tests).
  - `backend-mock`: **`11/11` `node --test` unit tests passed** (up from `0` tests).
  - `mobile_app`: Existing `__tests__/App-test.js` fails due to a pre-existing Jest asset transformation configuration issue when importing `.png` icons from `@react-navigation/elements`.

---

## 2. Initial & Final SonarQube Analysis Status

### Initial SonarQube Analysis Results
- **Scanner / Server Availability:** Not available in this environment.
- **Verification Performed:** Checked `Get-Command sonar`, `%USERPROFILE%\.local\bin\sonar.exe`, `%LOCALAPPDATA%\Programs\sonarqube-cli\sonar.exe`, `sonar-project.properties`, and MCP SonarQube tools. None are currently installed, configured, or authenticated.

### Final SonarQube Analysis Results
- **Status:** **Not independently executed (Pending CLI setup & authentication).**
- **Note:** No SonarQube scores, ratings (`A`–`E`), or SonarQube Quality Gate metrics are fabricated here. Rule IDs mapped in Section 6 below represent standard SonarJS/SonarQube rule classifications matched against verified findings from local static analysis, ESLint, `npm audit`, and manual security review.

---

## 3. Issues Resolved by Severity

| Severity Classification | Category | Key Remediations Implemented | Verification Status |
| :--- | :--- | :--- | :--- |
| **Blocker / Critical** | Command Injection & Path Traversal | Parameterized Python `sys.argv[1]` invocation in `backend-mock/upload-service.js`; enforced `resolveSafePath()` and `sanitizeIdentifier()` across upload, download, chunk merge, and subtitle endpoints in `server.js` & `upload-service.js`. | Verified (`node --check` + `securityUtils.test.js`) |
| **Blocker / Critical** | Auth Bypass & Data Exposure | Removed unauthenticated fallback to `db.users[0]` / unverified email in `handleVdUser` and stripped sensitive fields (`password`, `resetToken`, `reset_token`) via `sanitizeUserRecord()`; gated category/draft/bulk mutations in `server.js` to verified admin JWTs. | Verified (`node --check` + `securityUtils.test.js`) |
| **Critical** | Hardcoded JWT Fallback & Missing Fail-Closed Check | Replaced hardcoded JWT secret usage with centralized `getJwtSecrets()` in `backend-mock/securityUtils.js` (requires `JWT_SECRET`/`JWT_REFRESH_SECRET` in `NODE_ENV === 'production'`). | Verified (`securityUtils.test.js`) |
| **Critical / High** | DOM / CSS Injection Risk | Replaced `styleTag.innerHTML` with `styleTag.textContent` and enforced `sanitizeHexColor()` in both `user-web-app` and `admin-web-app` `ThemeCustomizerContext.js`; replaced `<style dangerouslySetInnerHTML=...>` in `user-web-app/src/pages/VideoWatch.js`. | Verified (New `ThemeCustomizerContext.test.js` suites + ESLint) |
| **Critical / High** | Runtime Crash / Undefined References | Fixed missing `useRef` imports (`Certificates.js`, `user-web-app` & `admin-web-app` `Login.js`), missing `logger` import and non-existent `setIsSubscribed(false)` call in `VideoWatch.js`, `genders` TDZ (`no-use-before-define`) in `SuperAdminDashboard.js`, and missing `ScrollView` import in `mobile_app/src/screens/PlayerScreen.js`. | Verified (ESLint `0` errors + CRA builds + `mobile_app` lint) |
| **High / Major** | Upload Abuse, Permissive CORS & HTTP Range DoS | Enforced `100MB` Multer limit, blocked executable extensions, added `parseByteRange()` returning HTTP `416`, restricted credentialed CORS to `isTrustedOrigin()`, added security headers + rate limiting (`createRateLimiter`). | Verified (`securityUtils.test.js`) |
| **Major / Minor** | React Hooks, Stale Closures, Leaks & Lint Hygiene | Fixed missing hook deps and stale closures in `App.js`, `PremiumDatePicker.js`, `LiveClassroom.js`, `LiveWebcasts.js`, `useVideoQuiz.js`, `DashboardScreen.js`, `PlayerScreen.js`; fixed Blob URL cleanup in `VideoWatch.js` and `CONNECTING` WebSocket cleanup; removed empty catch blocks and dead state/imports across portals & `mobile_app/src/services/api.js`. | Verified (ESLint `0/0` + all Jest tests passing) |

---

## 4. Security Vulnerabilities Corrected & Security Hotspots Reviewed

### Vulnerabilities Corrected
1. **OS Command / Code Injection (`backend-mock/upload-service.js`):** Replaced string-interpolated `python -c` path execution with argument-passed `sys.argv[1]` so attacker-controlled filenames cannot break out of quotes.
2. **Path Traversal (`backend-mock/server.js`, `backend-mock/upload-service.js`):** Added `resolveSafePath()` and `sanitizeIdentifier()` to prevent `../` escape on `/uploads/:filename(*)`, Multer storage paths, `/api/upload/complete`, and `/api/upload/generate-subtitles`.
3. **Authentication Bypass & Excessive Data Exposure (`backend-mock/server.js`):** Fixed `handleVdUser` falling back to `db.users[0]` or trusting unverified emails; applied `sanitizeUserRecord()` across user records so password hashes and reset tokens are stripped before serialization.
4. **Missing Function-Level Authorization (`backend-mock/server.js`):** Required verified admin JWTs on `handleVdCategories` mutations, `handleVdDrafts`, and `handleVdBulkUpload`, and enforced `validatePasswordPolicy` on `POST /api/users` and `POST /api/admins`.
5. **CSS / DOM Injection (`user-web-app` & `admin-web-app` `ThemeCustomizerContext.js`, `user-web-app/src/pages/VideoWatch.js`):** Replaced `innerHTML` / `dangerouslySetInnerHTML` stylesheet injection with `textContent` / JSX text children and strict hex validation (`/^#[0-9a-fA-F]{3,8}$/`).
6. **Unvalidated Dynamic Base URL & JSON Body Crashes (`mobile_app/src/services/api.js`):** Restricted `setBaseUrl()` to `http:` / `https:` schemes and wrapped `JSON.parse(config.body)` / storage error paths with structured error handling and logging.
7. **HTTP Range Validation & Upload Limits (`backend-mock/server.js`, `backend-mock/upload-service.js`):** Validated byte ranges with `parseByteRange()` (`416` on malformed/out-of-bounds ranges) and capped Multer uploads (`100MB`, blocking executable extensions).

### Security Hotspots Reviewed
- **CORS (`createCorsOptions` / `isTrustedOrigin`):** Reviewed origin checks across `server.js` and `upload-service.js`. Replaced wildcard credentialed origins with an explicit localhost + allowlist domain check; verified via `securityUtils.test.js`.
- **JWT Verification (`getJwtSecrets` / `verifyTokenPayload`):** Reviewed token signing/verification; fails closed if production secrets are missing. **Action Required:** Production deployments must define strong `JWT_SECRET` and `JWT_REFRESH_SECRET` environment variables.
- **Cryptography / Correlation IDs (`formErrorHandler.js`):** `Math.random()` fallback is used only as a non-security client log correlation ID when `crypto.randomUUID` is unavailable. Verified safe.
- **Test-Only `javascript:` URL Vectors (`apiUrl.test.js`, `assetUrl.test.js`):** Verified these are negative security regression assertions verifying rejection of `javascript:` schemes; updated string construction in tests to avoid `no-script-url` warnings without modifying runtime validation.
- **Environment Files & Git History:** Checked `git ls-files "*env*"` and `git log --stat -- "*.env" "*secret*" "*credential*"`. All `.env` files (including `backend-mock/.env` containing local MinIO dev credentials) are excluded by `**/.env` in `.gitignore` and have never been committed. Tracked `.env.development`, `.env.production`, and `.env.uat` files contain only `PORT`, `BROWSER`, and public `*_BASE_URL` endpoints.

---

## 5. Bugs, Code Smells, Complexity & Maintainability Improvements

- **Bugs Fixed:**
  - `user-web-app/src/pages/VideoWatch.js`: Added missing `import logger from '../utils/logger'`, removed undefined `setIsSubscribed(false)` call (prevents `ReferenceError`), separated `audioRef` volume/rate sync effect, and removed stale `previewBlobUrl` access inside the document-preview loader effect (preventing Blob URL leaks and hook loop hazards).
  - `user-web-app/src/pages/Certificates.js`, `user-web-app/src/pages/Login.js`, `admin-web-app/src/pages/Login.js`: Added missing `useRef` imports caught by ESLint (`no-undef`).
  - `admin-web-app/src/pages/SuperAdminDashboard.js`: Fixed Temporal Dead Zone / `no-use-before-define` by relocating `adminModalStatesCount`, `adminModalGendersCount`, and their `useEffect` below the `genders` state declaration.
  - `mobile_app/src/screens/PlayerScreen.js`: Replaced unused `Platform` import with `ScrollView` (fixing runtime `ReferenceError`), stabilized `loadVideoDetails` and `saveProgressOnExit` with `useCallback` to fix hook dependencies.
  - `user-web-app/src/pages/LiveClassroom.js` & `admin-web-app/src/pages/LiveWebcasts.js`: Eliminated stale closures inside `BroadcastChannel`/`WebSocket` `onmessage` handlers via `handleIncomingMessageRef` and closed `CONNECTING` WebSockets on unmount.
  - `user-web-app/src/App.js`, `admin-web-app/src/App.js`, `PremiumDatePicker.js`, `hooks/useVideoQuiz.js`: Fixed hook dependency arrays (`hasActiveUser`, `activeUserKey`, `onChangeRef`, `onNavigateToNextLessonRef`).
- **Maintainability, Duplication & Data Integrity:**
  - Extracted shared backend security primitives (`getJwtSecrets`, `resolveSafePath`, `sanitizeIdentifier`, `parseByteRange`, `isTrustedOrigin`, `createCorsOptions`, `securityHeadersMiddleware`, `sanitizeUserRecord`, `extractTokenFromRequest`, `verifyTokenPayload`, `createRateLimiter`) into `backend-mock/securityUtils.js`, eliminating duplicated token/origin/path checks between `server.js` and `upload-service.js`.
  - Replaced `15` empty catch blocks in `backend-mock/upload-service.js` and confirmed `0` empty catch blocks remain across `backend-mock/*.js`, `user-web-app/src/**/*.js`, `admin-web-app/src/**/*.js`, and `mobile_app/src/**/*.js`.
  - Made `writeDB()` in `backend-mock/server.js` atomic via temporary file write + `fs.renameSync`.
  - Removed unused state variables/setters/imports across `AdminDashboard.js`, `SuperAdminDashboard.js`, `UserDashboard.js`, `Certificates.js`, `Navigation.js`, `LanguageContext.js`, `Profile.js`, `LiveClasses.js`, `hooks/useStudyRoom.js`, and test suites.
  - Updated semantic accessibility hooks (`aria-label="Sign up form"` in `Signup.js`, `data-testid="lesson-video-player"` in `Player.js`) and converted React Testing Library tests away from direct DOM node access / unnecessary `act()` wrappers.

---

## 6. Detailed Remediation Log (Significant Corrections)

| Mapped Sonar Rule ID | File Path | Original Issue | Root Cause | Implemented Solution | Verification Result |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **javascript:S2076** / **S4721** | `backend-mock/upload-service.js` | OS command/Python code injection via interpolated path | `tempLocalFile` concatenated inside `python -c "..."` string | Passed file path via `sys.argv[1]` instead of string interpolation | `node --check` passed |
| **javascript:S2083** | `backend-mock/server.js`, `backend-mock/upload-service.js` | Path traversal on file serving, chunk upload/merge, subtitles | Unvalidated user path parameters passed to `path.join` / `fs` | Enforced `resolveSafePath()` and `sanitizeIdentifier()` from `securityUtils.js` | Verified by `securityUtils.test.js` (`7` tests in module) |
| **javascript:S5659** / **S6418** | `backend-mock/securityUtils.js`, `backend-mock/server.js` | Hardcoded fallback JWT secrets accepted across environments | Inline default secret literals used when env vars unset | Added `getJwtSecrets()` failing closed when `NODE_ENV === 'production'` and env secrets are missing | Verified by `securityUtils.test.js` |
| **javascript:S2871** / **S5122** | `backend-mock/server.js`, `backend-mock/upload-service.js` | Permissive CORS & missing security headers / auth bypass in `handleVdUser` | Permissive origin handling and `db.users[0]` fallback exposing password hashes | Applied `createCorsOptions()`, `securityHeadersMiddleware`, `sanitizeUserRecord()`, and strict token verification | Verified by `securityUtils.test.js` & `node --check` |
| **javascript:S5148** / XSS | `user-web-app/src/context/ThemeCustomizerContext.js`, `admin-web-app/.../ThemeCustomizerContext.js`, `user-web-app/src/pages/VideoWatch.js` | Unsafe `innerHTML` / `dangerouslySetInnerHTML` stylesheet writes | Raw settings interpolated into HTML/style injection sinks | Switched to `styleTag.textContent` / JSX `<style>{...}</style>` and added `sanitizeHexColor()` | Verified by `ThemeCustomizerContext.test.js` in both portals |
| **javascript:S3827** / **S1226** | `user-web-app/src/pages/VideoWatch.js`, `Certificates.js`, `Login.js`, `admin-web-app/src/pages/Login.js`, `mobile_app/src/screens/PlayerScreen.js` | `no-undef` runtime errors (`logger`, `setIsSubscribed`, `useRef`, `ScrollView`) | Missing imports and stale setter reference | Restored missing imports (`logger`, `useRef`, `ScrollView`), removed dead `setIsSubscribed(false)` call | Verified (`USER_ESLINT=0`, `ADMIN_ESLINT=0`, `MOBILE_REAL_EXIT=0`) |
| **javascript:S1526** | `admin-web-app/src/pages/SuperAdminDashboard.js` | `genders` referenced before `useState` declaration | Derived count placed above hook initialization | Moved `adminModalStatesCount`, `adminModalGendersCount`, and effect below `genders` declaration | Verified (`ADMIN_ESLINT=0`, `ADMIN_CLEAN_BUILD=0`) |
| **javascript:S6440** / Hook Deps | `App.js`, `PremiumDatePicker.js`, `LiveClassroom.js`, `LiveWebcasts.js`, `useVideoQuiz.js`, `DashboardScreen.js`, `PlayerScreen.js` | Missing `useEffect` / `useCallback` dependencies & stale socket closures | Omitted reactive values and handlers in dependency arrays | Added stable `useRef` bridges (`onChangeRef`, `handleIncomingMessageRef`, `onNavigateToNextLessonRef`) & `useCallback` | Verified (`USER_ESLINT=0`, `ADMIN_ESLINT=0`, `MOBILE_REAL_EXIT=0`) |
| **javascript:S2486** | `backend-mock/upload-service.js` | `15` empty `catch` blocks silently swallowing errors | Unhandled/ignored exceptions during storage, unlink, and cleanup | Replaced all empty catches with explicit error logging and safe helpers | Confirmed `0` empty catch blocks across all workspaces |
| **javascript:S1481** / **S1128** | `AdminDashboard.js`, `SuperAdminDashboard.js`, `UserDashboard.js`, `Certificates.js`, `Navigation.js`, test files | Unused imports, state setters, and variables | Legacy code left behind after prior refactors | Removed confirmed unused variables/setters/imports without disabling rules | Verified (`USER_ESLINT=0`, `ADMIN_ESLINT=0`) |

---

## 7. Dependency & Configuration Changes

- **Non-Breaking Security Updates Applied (`npm audit fix`, NO `--force`):**
  - **`backend-mock`:** Patched `9` packages (`ws 8.22.0 -> 8.23.2`, `proxy-addr 2.0.7 -> 2.0.8` [Critical fixed], `axios 1.18.1 -> 1.22.0`, `body-parser 1.20.5 -> 1.20.9`, `brace-expansion 1.1.15 -> 1.1.22`, `follow-redirects 1.16.0 -> 1.16.3`, `qs 6.15.2 -> 6.15.5`, `semver 7.8.3 -> 7.8.6`).
    - Vulnerabilities reduced from **`14` (`1` critical, `11` high, `2` moderate)** to **`9` (`0` critical, `6` high, `3` moderate)**.
    - Remaining in `backend-mock`: `minio` transitive (`decode-uri-component`, `fast-xml-parser` -> requires `minio@8.0.7` breaking upgrade), `nodemon` dev-only (`semver` -> requires `nodemon@3.1.14`), and `express@4` transitive (`qs`).
  - **`user-web-app`:** Updated `user-web-app/package-lock.json` via non-breaking `npm audit fix` (process was terminated cleanly once lockfile updated; verified final audit + Jest + build pass afterwards).
    - Vulnerabilities reduced from **`80` (`5` critical, `33` high, `38` moderate, `4` low)** to **`69` (`2` critical, `15` high, `48` moderate, `4` low)**.
    - Remaining advisories require breaking major upgrades outside `react-scripts@5.0.1` / `@capacitor/cli@4.8.2` (e.g., `webpack-dev-middleware`, `websocket-driver`, `@tootallnate/once`, `tar`).
  - **`admin-web-app`:** Inspected via `npm audit` (`81` vulnerabilities: `5` critical, `34` high, `38` moderate, `4` low — mostly CRA `react-scripts@5.0.1`, `@capacitor/cli@4.8.2`, plus `xlsx@0.18.5` high advisories with no npm patch). Lockfile left unchanged after `user-web-app` reification hung on Windows.
  - **`mobile_app`:** Baseline `npm audit`: `68` vulnerabilities (`2` critical, `20` high, `43` moderate, `3` low) tied to `react-native@0.68.2`; left lockfile untouched to avoid breaking native Android/iOS build compatibility without native device rebuilds.

---

## 8. Files Modified & Created Summary

- **`backend-mock/`:**
  - Created: `securityUtils.js`, `securityUtils.test.js`, `searchHelper.test.js`
  - Modified: `server.js`, `upload-service.js`, `package-lock.json`
- **`user-web-app/`:**
  - Created: `src/context/ThemeCustomizerContext.test.js`, `src/utils/formErrorHandler.test.js`, `src/utils/passwordPolicy.test.js`
  - Modified: `src/App.js`, `src/context/ThemeCustomizerContext.js`, `src/context/LanguageContext.js`, `src/components/Navigation.js`, `src/components/PremiumDatePicker.js`, `src/components/video/Player.js`, `src/hooks/useStudyRoom.js`, `src/hooks/useVideoQuiz.js`, `src/pages/Certificates.js`, `src/pages/LiveClasses.js`, `src/pages/LiveClassroom.js`, `src/pages/Login.js`, `src/pages/Profile.js`, `src/pages/Signup.js`, `src/pages/UserDashboard.js`, `src/pages/VideoWatch.js`, `src/App.test.js`, `src/AppActivityThrottle.test.js`, `src/components/ConfirmDialog.test.js`, `src/components/video/VideoComponents.test.js`, `src/pages/LoginOtpInput.test.js`, `src/pages/SignupConsent.test.js`, `src/pages/VideoWatchLessonFallback.test.js`, `src/services/authRouteProtection.test.js`, `src/utils/apiUrl.test.js`, `src/utils/assetUrl.test.js`, `src/utils/logger.test.js`, `package-lock.json` (in addition to prior working-tree fixes preserved)
- **`admin-web-app/`:**
  - Created: `src/context/ThemeCustomizerContext.test.js`, `src/utils/formErrorHandler.test.js`
  - Modified: `src/App.js`, `src/context/ThemeCustomizerContext.js`, `src/context/LanguageContext.js`, `src/components/Navigation.js`, `src/components/PremiumDatePicker.js`, `src/pages/AdminDashboard.js`, `src/pages/LiveWebcasts.js`, `src/pages/Login.js`, `src/pages/SuperAdminDashboard.js`, `src/App.test.js`, `src/AppActivityThrottle.test.js`, `src/components/ConfirmDialog.test.js`, `src/pages/LoginOtpInput.test.js`, `src/pages/liveWebcastAudio.test.js`, `src/utils/apiUrl.test.js`, `src/utils/assetUrl.test.js`, `src/utils/countryValidation.test.js`, `src/utils/logger.test.js` (in addition to prior working-tree fixes preserved)
- **`mobile_app/`:**
  - Modified: `src/services/api.js`, `src/screens/DashboardScreen.js`, `src/screens/PlayerScreen.js`

---

## 9. Tests, Coverage & Build/Lint Verification

### Before vs. After Test Suites & Coverage

| Workspace | Baseline Tests | Final Tests | Baseline Coverage (Stmt / Branch / Func / Line) | Final Coverage (Stmt / Branch / Func / Line) |
| :--- | :--- | :--- | :--- | :--- |
| **`user-web-app`** | `27/27` suites, `268/268` passed | **`30/30` suites, `281/281` passed** | `26.07%` / `17.09%` / `19.95%` / `27.04%` | **`26.70%` / `17.47%` / `20.92%` / `27.63%`** |
| **`admin-web-app`** | `22/22` suites, `178/178` passed | **`24/24` suites, `187/187` passed** | `14.05%` / `8.47%` / `11.79%` / `14.40%` | **`15.11%` / `9.14%` / `12.81%` / `15.51%`** |
| **`backend-mock`** | `0` tests | **`11/11` `node --test` passed** (`securityUtils.test.js`, `searchHelper.test.js`) | N/A (no coverage runner configured) | N/A |
| **`mobile_app`** | `0/1` failed (`App-test.js`) | `0/1` failed (`App-test.js`, `.png` asset import error) | N/A | N/A |

### Final Lint & Build Verification Results
- `npx --prefix user-web-app eslint user-web-app/src` -> **`USER_ESLINT=0` (`0` errors, `0` warnings)**.
- `npx --prefix admin-web-app eslint admin-web-app/src` -> **`ADMIN_ESLINT=0` (`0` errors, `0` warnings)**.
- `npx --prefix mobile_app eslint mobile_app --rule "prettier/prettier: off" --rule "no-trailing-spaces: off" --rule "comma-dangle: off"` -> **`MOBILE_REAL_EXIT=0` (`0` errors, `15` warnings: `curly`, `quotes`, `react-native/no-inline-styles`)**.
- `node --check backend-mock/{securityUtils,searchHelper,upload-service,server}.js` -> **`BACKEND_SYNTAX_OK=True`**.
- `npm --prefix user-web-app run build` -> **`USER_BUILD=0` (`Compiled successfully.`)**.
- `NODE_OPTIONS="--max-old-space-size=4096" npm --prefix admin-web-app run build` (after clearing stale `node_modules/.cache`) -> **`ADMIN_CLEAN_BUILD=0` (`Compiled successfully.`, `0` warnings)**.

---

## 10. Remaining Issues, Recommended Actions & Production Readiness

### Remaining Explained Issues
1. **Coverage Below 80% Target:** `user-web-app` (`26.70%`) and `admin-web-app` (`15.11%`) remain below `80%` statement coverage largely due to massive single-file dashboard/player pages (`AdminDashboard.js` ~11.8k lines, `SuperAdminDashboard.js` ~5k lines, `VideoWatch.js` ~5k lines, `UserDashboard.js` ~3.5k lines). Meaningful unit/regression tests were prioritized over artificial coverage padding per audit rules.
2. **CRA / SheetJS / RN Transitive Advisories:** Critical/High advisories inside `react-scripts@5.0.1` (`webpack-dev-server` dev-only, `websocket-driver`, `@tootallnate/once`), `@capacitor/cli@4.8.2` (`tar`), `xlsx@0.18.5`, `minio@7.1.1`, and `react-native@0.68.2` require breaking major upgrades or library replacements.
3. **`mobile_app` Formatting & Jest Config:** `mobile_app` has `382` Prettier/formatting items under `npm run lint` (untouched to avoid sweeping whitespace diffs) and Jest fails to transform `.png` assets under `@react-navigation/elements`.
4. **Live SonarQube Scan Not Executed:** Because `sonar` / `sonarqube-cli` is not installed or signed in yet, remote SonarQube issue counts, cognitive complexity thresholds across untouched files, and Quality Gate status remain unverified by SonarQube Server/Cloud.

### Recommended Manual Actions
1. **Run Live SonarQube Analysis:** Install `sonarqube-cli` (`sonar-install-cli`), authenticate (`sonar-login`), and link/onboard the repository (`sonar-onboard`) to measure the exact live SonarQube Quality Gate baseline and compare against these fixes.
2. **Configure Production Environment Secrets:** Set strong, unique `JWT_SECRET` and `JWT_REFRESH_SECRET` environment variables in `backend-mock` production hosting, and rotate local MinIO credentials (`MINIO_ACCESS_KEY`/`MINIO_SECRET_KEY`) before reusing in shared environments.
3. **Plan Major Dependency Upgrades:** Schedule migration from `react-scripts@5.0.1` (Vite or upgraded toolchain), `xlsx@0.18.5` -> `exceljs` (or SheetJS patched CDN release), `@capacitor/*@4` -> v6+, `minio@7` -> `8.x`, and `react-native@0.68.2` -> supported RN LTS.
4. **Modularize Large Page Monoliths & Fix `mobile_app` Jest `moduleNameMapper`:** Incrementally split `AdminDashboard.js`, `SuperAdminDashboard.js`, `UserDashboard.js`, and `VideoWatch.js` into focused feature modules with targeted integration tests, and add an image mock in `mobile_app` Jest config.

### Quality Gate & Production Readiness Assessment
- **Local Verification Gate:** **PASSED** (`0` ESLint errors/warnings across both web portals, clean production builds for both web portals, `11/11` backend security/search tests passing, `468/468` combined web Jest tests passing).
- **SonarQube Quality Gate:** **PENDING / NOT VERIFIED** (requires `sonarqube-cli` installation & authentication).
- **Production Readiness:** Web portals and `backend-mock` security controls are substantially hardened and stable for staging/UAT deployment once production JWT secrets are provisioned; full production hardening requires executing the planned SheetJS/`react-scripts`/MinIO major upgrades and running live SonarQube verification.

---

## 11. VS Code SonarQube for IDE (`SonarLint`) Remediation Pass

Following inspection of the SonarQube for IDE extension findings in VS Code (`83` reported problems across open/scanned files), the following rule classes were fixed and re-verified across the open targets and equivalent files workspace-wide:

- **`javascript:S3358` (Nested ternaries):** Extracted `getAccentColor()` in both [ConfirmDialog.js](file:///c:/Users/axxonet/Desktop/videoStreeming/user-web-app/src/components/ConfirmDialog.js) and [admin ConfirmDialog.js](file:///c:/Users/axxonet/Desktop/videoStreeming/admin-web-app/src/components/ConfirmDialog.js), and replaced nested tab heading ternaries in [SuperAdminDashboard.js](file:///c:/Users/axxonet/Desktop/videoStreeming/admin-web-app/src/pages/SuperAdminDashboard.js).
- **`javascript:S6819`, `S6848`, `S1082` (Dialog & clickable element accessibility):** Replaced `role="dialog"` and clickable overlay `<div>` handlers with native `<dialog open>` + accessible backdrop `<button type="button" aria-label="Close dialog">` in both `ConfirmDialog.js` files and [Profile.js](file:///c:/Users/axxonet/Desktop/videoStreeming/user-web-app/src/pages/Profile.js); converted clickable country items to shared `<button type="button">` rows in both [InternationalPhoneInput.js](file:///c:/Users/axxonet/Desktop/videoStreeming/user-web-app/src/components/InternationalPhoneInput.js) and [admin InternationalPhoneInput.js](file:///c:/Users/axxonet/Desktop/videoStreeming/admin-web-app/src/components/InternationalPhoneInput.js); converted the notification bell in [Navigation.js](file:///c:/Users/axxonet/Desktop/videoStreeming/user-web-app/src/components/Navigation.js) to `<button type="button">`; added keyboard handlers / presentation roles on interactive table cells/rows in [AdminDashboard.js](file:///c:/Users/axxonet/Desktop/videoStreeming/admin-web-app/src/pages/AdminDashboard.js).
- **`javascript:S7763` (`export ... from`):** Replaced separate import-then-export statements with direct `export { ... } from '...'` across both `services/api.js` modules, both `PaginatedTable.js` components, [AdminDashboard.js](file:///c:/Users/axxonet/Desktop/videoStreeming/admin-web-app/src/pages/AdminDashboard.js), and [SuperAdminDashboard.js](file:///c:/Users/axxonet/Desktop/videoStreeming/admin-web-app/src/pages/SuperAdminDashboard.js).
- **`javascript:S7781` (`replaceAll`), `S7758` (`codePointAt`/`fromCodePoint`), `S7773` (`Number.parseInt`/`Number.parseFloat`/`Number.isNaN`), `S1874`/`S3504` (`TextEncoder`/`TextDecoder`, `let`/`const`), `S1125` (boolean literal ternary), `S2583`/`S2589` (always-true `isMounted` checks):** Fixed across [admin api.js](file:///c:/Users/axxonet/Desktop/videoStreeming/admin-web-app/src/services/api.js), [user api.js](file:///c:/Users/axxonet/Desktop/videoStreeming/user-web-app/src/services/api.js), [crypto.js](file:///c:/Users/axxonet/Desktop/videoStreeming/admin-web-app/src/utils/crypto.js), [ProtectedRoute.js](file:///c:/Users/axxonet/Desktop/videoStreeming/admin-web-app/src/components/auth/ProtectedRoute.js), [UserDashboard.js](file:///c:/Users/axxonet/Desktop/videoStreeming/user-web-app/src/pages/UserDashboard.js), [AdminDashboard.js](file:///c:/Users/axxonet/Desktop/videoStreeming/admin-web-app/src/pages/AdminDashboard.js), [SuperAdminDashboard.js](file:///c:/Users/axxonet/Desktop/videoStreeming/admin-web-app/src/pages/SuperAdminDashboard.js), and [searchHelper.js](file:///c:/Users/axxonet/Desktop/videoStreeming/backend-mock/searchHelper.js).
- **Post-fix Verification:** `USER_ESLINT=0`, `ADMIN_ESLINT=0`, `BACKEND_TEST=0` (`11/11`), `USER_TEST_EXIT=0` (`30/30` suites, `281/281` tests), and `ADMIN_TEST_EXIT=0` (`24/24` suites, `187/187` tests). (Note: production builds and `mobile_app` lint were verified prior to this addendum and should be re-run if deploying immediately.)
