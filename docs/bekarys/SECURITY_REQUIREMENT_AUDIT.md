# Jedel.Group ERP — Security Requirement Audit

**Project:** Jedel.Group ERP
**Report date:** 3 December 2026
**Audit baseline:** `main` at `c0974f512a4cf291923786970c96d457cbd02734`
**Evidence scope:** Current local source, tests, documentation and uncommitted Git diff

## Executive Summary

This audit compares security requirements with the current Jedel.Group ERP implementation and its available verification evidence. The local worktree contains uncommitted changes that reduce default `User` and legacy `Basic User` capabilities, protect supplier/order summary APIs, update the frontend to show workflow previews instead of live supplier/order summaries for non-readers, and require PostgreSQL `verify-full` in production settings.

These controls are visible in source, but backend tests and browser end-to-end tests were not executed for this audit. The frontend's earlier focused test run (30 tests) and production build passed; they do not prove backend authorization or production behavior. The changes are not committed or deployed.

Important risks remain: the effective PostgreSQL role attributes and grants in a deployed database are unknown; the SQL provisioning script grants direct `UPDATE` on workflow tables; System Administrator API delete capability does not align with the script's DELETE grants; and no real production TLS handshake or CA/hostname validation was performed. A backend role-matrix test also has an assertion that conflicts with the current least-privilege role map. This report does not certify the application as secure.

## 1. Introduction and Scope

The purpose of this audit is to evaluate security requirements against current source code and to separate confirmed implementation evidence from test and deployment evidence.

In scope:

1. Authentication and session management.
2. Registration and default account provisioning.
3. Django Group capabilities and API authorization.
4. Public and protected API endpoints.
5. Django Admin access control.
6. Password storage, change and recovery.
7. Input validation, CSRF, CORS, cookies and error handling.
8. Database privilege design and PostgreSQL TLS configuration.
9. Sensitive information handling and relevant automated test evidence.

The AI Assistant is excluded as a business feature. No AI feature functionality was audited. The current Git diff includes a test-only adjustment to a `Basic User` capability expectation in `backend/apps/purchasing/test_copilot.py`; it is mentioned only as a role-policy test change, not as an AI feature assessment.

### 1.1 Baseline and change state

At audit start, the branch was `main` and `HEAD` was `c0974f512a4cf291923786970c96d457cbd02734`. There were 28 modified tracked files, all unstaged; `git diff --cached` was empty. The `.gitignore` addition for `.venv312/` was pre-existing and unrelated. The two reports created for this task are separate untracked deliverables. None of the remediation changes is committed or released.

The review did not read `.env` values or deployment credentials, run migrations, connect to a live database, change database privileges, or run backend tests.

### 1.2 Result meanings

| Result | Meaning |
|---|---|
| PASS | The requirement has direct verification evidence that supports compliance. |
| PARTIAL | Source implements part of the requirement, but a limitation, unexecuted test or deployment uncertainty remains. |
| FAIL | Available evidence demonstrates a material mismatch with the requirement. |
| NOT VERIFIED | Available source or runtime evidence is insufficient to determine compliance. |
| NOT APPLICABLE | The requirement does not apply to this system. |

No control is marked PASS solely because code or a test exists. Tests listed below are not represented as executed unless an actual execution record is stated.

## 2. Security Requirements Matrix

| ID | Security Requirement | Implementation / Evidence | Verification Method | Result | Remarks |
|---|---|---|---|---|---|
| SEC-01 | Authenticate valid active accounts and protect session lifecycle | `backend/apps/purchasing/auth_views.py::sign_in`, `sign_out`, `me`; `account_backend.py::EmailOrUsernameBackend`; `api/authentication.py::AccountSessionAuthentication`; `settings.py` session configuration | Source inspection; session, inactive-account and logout tests exist in `test_accounts.py`; not run in this audit | PARTIAL | Deployed session store and account behavior were not tested. Inactive users are rejected by the authentication backend and receive no capabilities. |
| SEC-02 | Registration must not grant business permissions or accept privilege escalation fields | `accounts.py::ROLES` defines empty sets for `User` and `Basic User`; `auth_views.py::register` creates an active account and assigns `User` or the legacy fallback; `RegistrationSerializer` rejects unknown fields and validates passwords | Current source and diff inspection; registration tests exist but backend suite not run | PARTIAL | This is an uncommitted remediation. Existing account memberships and any additional groups in a deployed database were not inspected. Group permissions are combined by union. |
| SEC-03 | Enforce least-privilege RBAC on every protected operation | `accounts.py::capabilities`; `api/permissions.py::ReadOrWriteAccess`; role-specific views and service methods | Source inspection and test-source review | PARTIAL | Current code maps Employee, Manager, Analyst, System Administrator and Security Administrator to distinct capabilities. The actual deployed memberships are unknown. `test_section_access.py` contains a contradictory expectation for `User`/`Basic User`. |
| SEC-04 | Protect business API reads and writes independently of frontend visibility | `settings.py::REST_FRAMEWORK`; `api/views.py`; `api/permissions.py`; `security_views.py`; `api/urls.py` | Source inspection; relevant backend assertions in `test_accounts.py`, `test_security.py`, `test_section_access.py`; not run | PARTIAL | Direct API calls are subject to backend permission checks in source. Frontend guards are not treated as an enforcement boundary. |
| SEC-05 | Expose only approved public data; keep supplier/order summaries protected | `api/catalog.py::PublicProductViewSet` and `PublicCategoryView` allow public reads; `PublicRecordsViewSet` inherits default authentication/read permissions; `api/serializers.py::PublicProductSerializer`, `PublicSupplierSerializer`, `PublicOrderSerializer` | Source and diff inspection; `test_public_catalog.py` and frontend tests cover the policy but backend tests were not run | PARTIAL | Product/category endpoints return a limited projection. Supplier/order summaries now require a business reader in the uncommitted changes; anonymous calls should be 401 and authenticated non-readers 403. |
| SEC-06 | Hash passwords, validate password changes and provide safe password recovery | Django password validators in `settings.py`; `auth_views.py::password`, `password_reset_request`, `password_reset_confirm`; default Django password hashing and single-use timed token | Source inspection; tests for hashing, reset enumeration, expiry and single use exist in `test_accounts.py`; not run | PARTIAL | Configured email delivery and reset-link operation have not been verified in a deployment. |
| SEC-07 | Validate API input and return controlled errors without leaking internals | `api/serializers.py::StrictInputMixin`; `api/fields.py`; `api/parsers.py::LimitedJSONParser`; `api/exceptions.py::exception_handler`; `services.py` workflow validation | Source inspection; validation/error tests exist but were not run | PARTIAL | API input size is bounded and unexpected database errors are returned as generic responses. This audit did not exercise malformed requests against a running server. |
| SEC-08 | Protect browser sessions with CSRF, restricted CORS and safe cookies | `settings.py` configures trusted origins, `CORS_ALLOWED_ORIGINS`, `CORS_ALLOW_CREDENTIALS=False`, HttpOnly/SameSite cookies, production Secure flags; login/registration/reset explicitly enforce CSRF | Source inspection; `test_accounts.py` and `test_security.py` contain coverage; not run | PARTIAL | Local and production settings differ. No deployed browser-origin, cookie or preflight test was performed. |
| SEC-09 | Limit database privileges so direct SQL cannot bypass application workflows | `database/app_user_docker.sql` creates a restricted role when absent but grants `UPDATE` on `suppliers`, `products` and `purchase_orders`; it also grants UPDATE/DELETE on order items | SQL source inspection only; no connection or role query permitted | PARTIAL | Direct UPDATE can bypass application state transitions and stock rules if the role is available for direct SQL. Effective deployed role attributes, memberships and grants are unknown. Do not revoke grants before a tested safe replacement operation exists. |
| SEC-10 | Require certificate- and hostname-verified PostgreSQL TLS in production | Current `backend/config/settings.py` defaults non-debug mode to `verify-full` and rejects any other `DB_SSLMODE`; `test_security.py` contains a configuration assertion | Source and test-code inspection; test not run; no TLS connection attempted | PARTIAL | Configuration does not prove that the deployed server certificate, CA chain or hostname passes a real handshake. |
| SEC-11 | Keep credentials and sensitive data out of public responses and source changes | Settings load credentials from environment; public product serializer and queryset restrict fields; API responses use private/no-store caching; reset errors do not log token or address | Source and changed-file review; no `.env` values read | PARTIAL | This review did not inspect deployment secret stores or perform an exhaustive external secret scan. Protected supplier/order summaries still disclose their allowlisted business fields to authorized readers. |
| SEC-12 | Maintain meaningful security regression tests and evidence | Backend tests include account, API, role, Admin, TLS and public-catalog assertions; frontend unit/E2E tests and `.github/workflows/verify.yml` are present | Test files/workflow inspected; prior frontend execution record reviewed; current backend/E2E/CI not run | PARTIAL | Test presence is not proof of execution. A private endpoint role assertion contradicts the current `User`/`Basic User` policy and needs correction. |

## 3. Security Findings

Severity describes the potential risk, not proof that a deployed system is exploitable. “Baseline” refers to the source state at `c0974f5`; “current worktree” refers to local uncommitted changes.

| Finding ID | Severity | Description | Evidence | Impact | Recommendation | Current Status |
|---|---|---|---|---|---|---|
| SEC-F01 | HIGH | At the original baseline, default `User` and legacy `Basic User` included private read, catalog management and order creation capabilities. The current diff changes both role sets to empty. | Baseline/current diff: `backend/apps/purchasing/accounts.py::ROLES`; registration checks in `auth_views.py::register`; updated `test_accounts.py` | A self-registered user could access private business data and perform purchasing/catalog operations contrary to least privilege. | Keep the empty default capability sets; review existing assigned groups in an approved environment; run isolated backend and browser role tests before release. | Addressed in the current worktree; uncommitted and not backend-tested. |
| SEC-F02 | MEDIUM | At baseline, anonymous users could access supplier and order summary projections. Current `PublicRecordsViewSet` no longer overrides authentication/permissions, and the frontend now shows static previews to non-readers. | Baseline/current diff: `backend/apps/purchasing/api/catalog.py::PublicRecordsViewSet`; `frontend/src/app/pages/public-workspace.ts`; `test_public_catalog.py` | Supplier associations and order timing/status/quantities were available without a business account. | Retain only the explicit public product/category projections; run endpoint regression tests and browser checks before release. | Addressed in the current worktree; tests not run and change not deployed. |
| SEC-F03 | MEDIUM | Baseline production database TLS defaulted to `prefer`; the current settings require `verify-full` when `DEBUG` is false. | `backend/config/settings.py::DB_SSLMODE`; test expectation in `backend/apps/purchasing/test_security.py` | Without certificate verification, production database traffic may not be authenticated as the intended server. | Keep fail-closed production configuration and verify the actual CA and server hostname in a deployment test. | Source remediation present but uncommitted; no runtime handshake verified. |
| SEC-F04 | MEDIUM | The service-role script grants direct `UPDATE` to business tables, including `products` and `purchase_orders`; the application workflow rules are enforced in Django services. | `database/app_user_docker.sql` grants; `backend/apps/purchasing/services.py::transition_order`; `api/views.py::OrderViewSet` | A holder of the database role able to issue direct SQL may bypass state transitions, authorization, stock receipt rules or audit behavior. | Design and test a database-level or otherwise controlled operation that preserves required application behavior. Do **not** remove UPDATE grants until equivalent secure operations exist and are tested. | Unresolved design/deployment risk; no grants changed. |
| SEC-F05 | MEDIUM | The effective attributes, memberships and grants of any deployed `erp_app` role have not been inspected. The SQL script applies restrictive role attributes only when creating a previously absent role; it does not normalize an existing role. | `database/app_user_docker.sql`; no database connection or catalog query was made | An existing role could have extra privileges not represented by the provisioning script. | Have the database owner perform an approved read-only review of role attributes, memberships, table grants and sequence grants in the target environment. | NOT VERIFIED. |
| SEC-F06 | MEDIUM | System Administrator has `delete_records` capability in application policy, but `app_user_docker.sql` does not grant DELETE on suppliers, products or purchase orders. | `backend/apps/purchasing/accounts.py::ROLES`; `api/permissions.py::ReadOrWriteAccess`; `database/app_user_docker.sql` | API deletion can fail when run with the documented restricted service role, despite application authorization. This is an authorization/operability mismatch. | Reconcile application delete requirements with the database owner and test the selected safe deletion path using the intended restricted role. Do not add grants without approval. | Unresolved and deferred; no SQL privilege changes made. |
| SEC-F07 | LOW | A backend role-matrix test expects 200 for `User` and `Basic User` on private business endpoints, while current source gives both no `read` capability. A frontend test title says links are shown to “User roles” but simulates `read: true`. | `backend/apps/purchasing/test_section_access.py::test_all_sections_private_list_detail_and_report_boundaries_for_every_role`; `frontend/src/app/public-navigation.spec.ts` | Stale test assumptions may cause a backend suite failure or give reviewers misleading evidence about the default account policy. | Update the test expectations/description in a separately authorized code change, then run the test suite in the isolated harness. | Identified by source/test comparison; tests were not run and no failure is claimed. |
| SEC-F08 | INFORMATIONAL | Existing Bekarys test and integration reports record results from November 2026 and earlier project states; they do not verify the current uncommitted remediation. | `docs/bekarys/TEST_REPORT.md`, `SYSTEM_ROLES_AND_RBAC_REPORT.md`, `SYSTEM_TESTING_20_REPORT.md`, `END_TO_END_INTEGRATION_REPORT.md` | Readers may confuse historical totals or environment checks with current test evidence. | Keep their dates visible and state clearly that they are historical when citing them for this baseline. | Historical evidence only; not used as current pass results. |

No CRITICAL finding was confirmed by this source-based review. The absence of a Critical classification is not a security certification.

## 4. Remediation Summary

The following changes are visible in the current local diff and are **not committed or deployed**:

| Remediation | Current implementation evidence | Verification boundary |
|---|---|---|
| Default `User` and legacy `Basic User` receive no business capabilities | `backend/apps/purchasing/accounts.py::ROLES`; updated registration assertions in `backend/apps/purchasing/test_accounts.py` and role fixtures | Source/test diff inspected; backend tests not run. |
| Supplier and order summary APIs require business read access | `backend/apps/purchasing/api/catalog.py::PublicRecordsViewSet`; `backend/apps/purchasing/schema.py`; updates to `docs/API.md` and `docs/AUTHENTICATION.md` | Source and documentation inspected; API behavior not executed. |
| Non-readers see supplier/order workflow previews rather than live summaries | `frontend/src/app/pages/public-workspace.ts`; `frontend/src/app/pages/access-prompt.ts`; related unit and E2E test updates | Focused frontend unit tests passed previously; real browser/API behavior not verified in this report. |
| Registration and RBAC documentation reflects the current policy | `README.md`, `docs/API.md`, `docs/AUTHENTICATION.md`, `docs/AUTO_REGISTRATION_REPORT.md`, `docs/DEVELOPMENT.md`, `docs/RBAC_REPORT.md`, `frontend/README.md` | Documentation/source consistency reviewed; documents are uncommitted. |
| Production DB TLS requires `verify-full` | `backend/config/settings.py::DB_SSLMODE`; configuration regression assertion in `backend/apps/purchasing/test_security.py` | Test code exists but was not executed; no database connection or TLS handshake attempted. |

The current worktree also contains updates to backend/frontend test expectations, API schema descriptions, Compose smoke expectations, translations and access guidance. `.gitignore` has a separate pre-existing `.venv312/` change and was not changed as part of this audit.

## 5. Remaining Risks, Requirements Gaps and Limitations

### 5.1 Database privileges and workflow enforcement

The actual deployed PostgreSQL role attributes, memberships and effective grants remain unknown. The provisioning script is not proof of the live database state.

The script grants UPDATE on tables whose application workflow logic is implemented in Django. If the `erp_app` connection can be used to issue direct SQL, table UPDATE privileges may bypass service-level restrictions. No database trigger or equivalent workflow enforcement was identified in the reviewed SQL scripts. A database-level design should be reviewed and tested before any privilege reduction. Removing UPDATE alone could break normal order, inventory or catalog operations.

### 5.2 System Administrator deletion

The application capability map permits delete operations for System Administrator, subject to API eligibility checks. The documented restricted role script omits DELETE on suppliers, products and purchase orders. The actual behavior under the intended production database role is not verified. Do not add or remove grants without a reviewed plan and a test using the intended role.

### 5.3 Production TLS

The source configuration now fails closed unless production uses `verify-full`. This is a configuration check, not proof of an actual PostgreSQL TLS connection. The production CA trust, certificate chain, hostname match, server mode and runtime environment must be tested separately without exposing private keys or credentials.

### 5.4 Tests and CI

Backend tests were not run because the project's isolated test runner applies migrations to a temporary database. No live database was contacted. Playwright and CI were not run. Existing older reports contain different test counts and environments; they are not current evidence.

The earlier Phase 2 frontend command ran four focused files and 30 tests successfully, and `npm run build` passed. No frontend files changed after that verification. This evidence does not cover live backend permissions, database grants, production TLS or full E2E behavior.

The stale expectation in `test_section_access.py` must be corrected before its role matrix can be relied on. Test-source presence alone is not a security control.

### 5.5 Documentation and policy questions

The current root/API/authentication/development/RBAC docs in the worktree describe least-privilege registration and protected supplier/order summaries. The dated `docs/bekarys` test reports are historical. The legacy `Basic User` group itself has no business capabilities, but separately assigned groups still compose by union; existing deployed memberships were not checked.

The following policy decisions require confirmation:

1. Should an existing account with multiple groups retain the union of all assigned capabilities, including when one group is `User` or `Basic User`?
2. Is business read access intended to include supplier identity, order dates/status and item quantities for all readers?
3. Which approved database mechanism should preserve atomic order creation, amendment, transition and inventory receipt while preventing unrestricted direct SQL updates?
4. Should System Administrator deletion be supported through the restricted application role, and if so, which constrained deletion operations are approved?
5. Who owns production CA deployment and the post-deployment `verify-full` handshake test?

## 6. Prioritized Recommendations

1. **Before release:** Correct the stale `User`/`Basic User` expectation in `test_section_access.py` and the misleading frontend test label; then execute focused role/API tests in the guarded isolated PostgreSQL environment when migration execution is approved.
2. **Before deployment:** Ask the database owner to inspect effective role attributes, memberships and grants without changing them. Compare those results with `database/app_user_docker.sql`.
3. **Design before privilege changes:** Define and test database-level or controlled-operation enforcement for order status and stock transitions. Preserve required updates until a secure replacement path is proven.
4. **Reconcile deletion:** Test System Administrator deletes using the intended restricted DB role and agree whether to adjust API behavior or database permissions.
5. **Before production use:** Validate `verify-full` against the real production CA chain and server hostname; confirm secure session/CSRF/CORS settings at the deployment boundary.
6. **Before acceptance:** Run backend regression tests, focused frontend tests/build, and Playwright role workflows in an approved isolated environment. Record exact commands, outputs and environment without including secrets.
7. **For documentation:** Keep dated test reports clearly labeled historical and refresh them only after new evidence is collected.

## 7. Final Security Assessment

The current uncommitted source improves the default account boundary, protects supplier/order summary APIs and requires verified PostgreSQL TLS configuration in production mode. These are meaningful code-level remediations, but they have not been backend-tested or deployed in the evidence available for this audit.

Database workflow bypass risk and deployed role privilege uncertainty remain open. The System Administrator delete/API-grant mismatch and a contradictory backend role-test expectation also require resolution. Production TLS handshake validation and deployment security settings remain unknown.

The evidence supports a **partially improved implementation under review**, not a claim that the application is secure or ready for production. Complete isolated regression testing, database-owner review and deployment-specific verification before release.
