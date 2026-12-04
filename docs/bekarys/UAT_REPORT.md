# Jedel.Group ERP — User Acceptance Testing Report

**Project:** Jedel.Group ERP
**Report date:** 3 December 2026
**Report type:** UAT scope, scenario matrix and evidence summary
**Baseline:** `main` at `c0974f512a4cf291923786970c96d457cbd02734`

## Executive Summary

This report defines user-facing acceptance scenarios for registration, account access, the public product catalog, supplier and order information, and purchasing roles. It uses the current local source and test code as evidence. The current security changes are uncommitted and are not evidence of a deployed release.

No formal UAT session or backend test suite was run for this report. Four focused frontend unit-test files (30 tests) and a production build passed in the earlier Phase 2 verification; those frontend files have not changed since that run. These results provide limited UI evidence, not proof of live API, database or browser workflow behavior. Full acceptance remains outstanding.

## 1. Introduction

### 1.1 Purpose and scope

User Acceptance Testing (UAT) checks whether an application supports user tasks and respects agreed access boundaries. This report covers:

- Account registration, login, logout and account access.
- Anonymous and registered-user access to the safe product catalog.
- Protected supplier, order, analytics and business APIs.
- Section previews and route restrictions in the Angular interface.
- Role-specific purchasing operations, including order preparation and transitions.
- System Administrator access to Django Admin and supported API operations.

The Jedel.Group business modules in scope are supplier records, products, purchase orders and order items, with associated inventory and reporting. The AI Assistant business feature is outside this assignment and is not included in the UAT scenarios.

### 1.2 Approach and limitations

Evidence was gathered from the current source, test files, CI workflow configuration, project documentation and the available earlier verification record. This report is not a record of a new live-user session.

No application database was contacted or changed. No migrations, backend tests, Playwright tests or CI workflows were run for this report. The backend test runner creates a temporary PostgreSQL cluster and applies migrations to its test database; it was not run. No `.env` values or deployment secrets were read or included. Browser-based results from older dated reports are treated as historical and are not used to claim that the current worktree passed UAT.

The current security changes remain uncommitted on `main`; they have not been verified in a deployed environment.

## 2. UAT Objectives

UAT should establish that a user can:

1. Register and receive an active account with only the documented default access.
2. Log in, retain a valid session, log out, and be denied after logout or deactivation.
3. Browse public product names and categories without seeing prices or stock.
4. See workflow previews instead of private supplier/order records when the account lacks business-read access.
5. Access private records and operations only when the assigned role allows them.
6. Attempt direct API and restricted-page access without bypassing server-side authorization.
7. Complete the purchasing workflow with valid roles and state transitions.
8. Receive clear error states rather than fabricated data or false success.

## 3. User Roles and Access

The matrix reflects the current `backend/apps/purchasing/accounts.py::ROLES` policy and related source. Multiple assigned groups combine capabilities; an inactive account receives none. Active Django superusers are separately trusted.

| User type | Expected access in the current implementation |
|---|---|
| Anonymous | Home, public product/category data, registration/login/password-reset entry points, and static supplier/order workflow previews. No private records or business writes. |
| Registered `User` / legacy `Basic User` | Own account/profile and password functions plus the public catalog. No business read or write capabilities by default. Registration is active; it is not pending administrator approval. |
| Purchasing Employee | Business read, catalog management, and order creation/preparation. Cannot approve, deliver, cancel or delete through role capabilities. |
| Purchasing Manager | Employee capabilities plus eligible order approval, delivery and cancellation. No API delete capability. |
| Analyst / Tester | Read-only business access, including reports. No catalog edits, order writes, transitions or deletes. |
| Security Administrator | No business-read capability. May use the restricted account activation/suspension API for eligible non-privileged accounts. |
| System Administrator | Business read, catalog management, order preparation, eligible transitions and API delete capability. Django Admin additionally requires the Django staff gate and relevant model permissions; group membership alone is not sufficient. |

Public product and category endpoints are distinct from private business reads. Supplier and order summary APIs require an authenticated business reader. The corresponding public-facing sections show explanatory previews to users without read capability.

## 4. UAT Test Scenarios

| Test ID | Requirement / Scenario | User Role | Preconditions | Test Steps | Expected Result | Actual Result / Evidence | Status |
|---|---|---|---|---|---|---|---|
| UAT-01 | Register a new account | Anonymous | Isolated test environment; CSRF token available; unique test identifiers | Open Register; submit valid identity and password fields; inspect the returned profile and session | Account is active and signed in as `User`; all business capabilities are false; no approval is pending | `auth_views.register` and `accounts.ROLES` implement this policy. `AccountTests.test_registration_activation_hashing_session_and_privilege_escalation` and `frontend/e2e/account-flow.spec.ts` cover it, but backend/E2E tests were not run for this report. | NOT RUN |
| UAT-02 | Reject registration privilege fields and invalid credentials | Anonymous | Isolated test environment | Submit role, group, staff or superuser fields; submit invalid or duplicate values | Invalid or privileged input is rejected; no elevated account is created | Backend test code exists in `test_accounts.py`; not executed in this report. | NOT RUN |
| UAT-03 | Log in, restore session and log out | Registered user | Valid active test account; CSRF token | Log in; refresh or request `/api/auth/me/`; log out; repeat the profile request | Login establishes a session; refresh restores identity; logout invalidates it and the profile endpoint returns unauthenticated status | Frontend auth unit files were included in the earlier 30-test run. Backend session tests in `test_accounts.py` were not run. Real server/session behavior is not established by UI mocks. | PARTIALLY VERIFIED |
| UAT-04 | Browse public product catalog | Anonymous or `User` | Catalog data in isolated environment | Open Products; search and filter categories; inspect returned fields and controls | Product ID, name and category only; no price, stock or write controls; unsafe filters are rejected | Frontend public-navigation tests passed in the earlier focused run. Backend allowlist and query tests are in `test_public_catalog.py`, but were not run. | PARTIALLY VERIFIED |
| UAT-05 | Open supplier/order sections without business access | Anonymous or `User` | None for static previews | Open Suppliers and Orders; observe requests and displayed content | Static workflow previews appear; no supplier identity, contacts, live order numbers, quantities or costs are loaded | The focused frontend run covered preview assertions and absence of API requests. This is unit-test evidence only; real browser/API behavior was not tested. | PARTIALLY VERIFIED |
| UAT-06 | Request supplier/order summary APIs without read permission | Anonymous, `User`, `Basic User`, Security Administrator | Isolated API environment | Call `GET /api/catalog/suppliers/` and `/api/catalog/orders/`; repeat while signed in without read | Anonymous calls receive 401; authenticated non-readers receive 403 | Current `PublicRecordsViewSet` inherits global authentication and capability permissions. Assertions exist in `test_public_catalog.py` and `test_section_access.py`; not executed. | NOT RUN |
| UAT-07 | Use protected business APIs directly | `User` / `Basic User` | Authenticated account with no business role | Directly request `/api/products/`, `/api/suppliers/`, `/api/orders/`, dashboard and analytics; attempt order creation or transition | Requests are denied by backend permissions regardless of frontend visibility | Source permissions and updated test assertions were inspected. Backend tests were not run. A separate stale role-matrix expectation is described in Section 5. | NOT RUN |
| UAT-08 | Use permitted business reads and operations | Employee, Manager, Analyst, System Administrator | Correctly assigned isolated test accounts | Read allowed sections; attempt representative writes and transitions outside each role's capabilities | Employee prepares but cannot transition; Manager transitions eligible orders; Analyst is read-only; System Administrator has supported capabilities | `accounts.ROLES`, `api/permissions.py::ReadOrWriteAccess`, `api/views.py` and role tests describe these boundaries. No backend role test was run for this report. | NOT RUN |
| UAT-09 | Access restricted frontend pages and actions | `User`, Security Administrator, Analyst | Signed-in test profile with server capability response | Navigate directly to Analytics, Products New, Suppliers New and Orders New; inspect restricted actions | Routes/actions without required capabilities are denied or absent; public Products remains usable | `frontend/src/app/auth.ts::capabilityGuard`, `routes.ts` and `all-sections.spec.ts` provide evidence. The focused frontend run included `all-sections.spec.ts`; no real-browser test was run. | PARTIALLY VERIFIED |
| UAT-10 | Verify Admin access is separate from application role | System Administrator without/with staff; ordinary user | Isolated test account with documented permissions | Try `/admin/` without staff; then use an authorized staff System Administrator; attempt unsupported business edits | The Django staff gate applies; System Administrator group alone does not grant Admin entry; Admin business edits preserve workflow controls | `admin.py::trusted`, `TeamUserAdmin` and `TeamGroupAdmin` were inspected. Backend Admin tests exist but were not run. | NOT RUN |
| UAT-11 | Complete order lifecycle and inventory receipt | Employee and Manager | Isolated database and disposable supplier/product/order data | Employee creates Pending order; Manager approves and delivers once; retry delivery; cancel another eligible order | Valid state transitions only; receipt increments stock once atomically; repeat or invalid transitions are rejected; cancellation does not change stock | `services.py::create_order`, `amend_order`, `transition_order` and backend tests cover these behaviors. No backend or Playwright workflow test was run for this report. | NOT RUN |
| UAT-12 | Verify honest unavailable/error behavior | Authorized business user | Test API can return an unavailable response | Load a section while its API is unavailable; retry | A clear error/retry state appears; no mock data or false success is shown | Frontend `all-sections.spec.ts` contains a mocked unavailable-response case and was in the earlier focused test selection. No live outage or real browser test was performed. | PARTIALLY VERIFIED |

## 5. Test Results and Evidence

### 5.1 Executed evidence available for the current frontend changes

The following checks were executed during the earlier Phase 2 verification. The frontend files in these commands have not changed since that run:

| Command | Recorded result | Limit |
|---|---|---|
| `cd frontend && npm test -- --watch=false --include=src/app/public-navigation.spec.ts --include=src/app/all-sections.spec.ts --include=src/app/auth.spec.ts --include=src/app/pages/auth-page.spec.ts` | 4 files and 30 tests passed | Unit tests use test HTTP responses; this does not prove a live backend or real browser flow. |
| `cd frontend && npm run build` | Passed | Build success is not acceptance of backend permissions or deployed behavior. |

These are prior execution results, not tests run while preparing this report.

### 5.2 Tests not run for this report

- Backend automated tests: **NOT RUN**. `backend/config/test_runner.py::IsolatedPostgresRunner.setup_databases` invokes Django database setup, which applies migrations to a temporary test database. The test runner was not executed.
- Playwright end-to-end tests: **NOT RUN**. The project requires an isolated backend/browser harness; no browser or database session was started.
- CI workflow: **NOT RUN**. `.github/workflows/verify.yml` configures frontend tests/build, isolated PostgreSQL tests, browser checks and Compose smoke checks, but no current workflow result was inspected.
- Manual UAT: **NOT RUN**. No users performed or signed off the scenarios in this report.

### 5.3 Historical evidence and test-source limitations

`docs/bekarys/TEST_REPORT.md`, `docs/bekarys/SYSTEM_ROLES_AND_RBAC_REPORT.md`, `docs/bekarys/SYSTEM_TESTING_20_REPORT.md` and `docs/bekarys/END_TO_END_INTEGRATION_REPORT.md` contain dated results from earlier project states. Their test counts and environment checks are not evidence that the present uncommitted changes passed.

There is a current test-source inconsistency: `backend/apps/purchasing/test_section_access.py::test_all_sections_private_list_detail_and_report_boundaries_for_every_role` expects HTTP 200 on private business endpoints for `User` and `Basic User`, while `accounts.py::ROLES` gives these roles no `read` capability and `ReadOrWriteAccess` denies the request. This test was not run, so no test failure is claimed; the expectation needs review before the suite can serve as reliable acceptance evidence.

## 6. UAT Conclusion

Available evidence supports limited acceptance of the frontend's public-catalog presentation, workflow previews, route guards and account-form behavior at the unit-test level. The frontend production build also passed in the earlier verification.

The evidence does **not** support full UAT acceptance of registration/session persistence, backend authorization, role-specific purchasing, protected summary APIs, Admin access or database-backed order workflows. The backend suite and browser E2E suite were not run, and the stale role-matrix expectation must be reconciled. The current changes are uncommitted and no deployment was tested.

Before acceptance, resolve the test inconsistency, run backend and browser tests only in an explicitly approved isolated environment, verify direct API denials as well as UI behavior, and obtain business-owner sign-off for each role and purchasing workflow. Do not use live business data for acceptance testing.
