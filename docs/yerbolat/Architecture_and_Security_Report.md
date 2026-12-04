# Jedel.Group — Architecture and Security: Personal Report

**Document type:** Personal contribution report / Security and database access control  
**Prepared by:** Bekbayev Yerbolat (24B031700, GitHub: 'yerbolat-bek')  
**Role in project:** Architecture and access control  
**Project:** Jedel.Group ERP (Angular, Django REST Framework, PostgreSQL 17, Docker)  
**Date:** December 2026  
**Scope:** PostgreSQL access control, restricted application database user, role testing on the website, the "Access and security" settings block, and the Security Administrator test (SYS-18)  
**Not covered:** AI Copilot, password-recovery e-mail, business-analysis documents.

---

## 1. Summary

My task was **database access control for the website and roles**. In the second phase it became: **the backend must not run as a database superuser**.

Main result: the Django backend now connects to PostgreSQL as a restricted account, 'erp_app'. The owner account 'jedel_dev' is used only once at startup, to run migrations, initialize data and grant rights.

This was verified on the running Docker stack. A query sent through the backend's own database connection returned '('erp_app', False)': the current user is 'erp_app', and it is not a superuser.

| # | Contribution | Status |
|---|---|---|
| 1 | PostgreSQL roles for admin, manager and employee, with column-level grants, tested on a local copy | Done |
| 2 | Finding: the backend connected as a PostgreSQL superuser | Done (confirmed with '\du') |
| 3 | Restricted application user 'erp_app' and its grant script | Done, merged |
| 4 | Split of duties: the owner runs 'init', the restricted user runs the website | Done, merged |
| 5 | Website role testing (groups, order statuses, stock updates) | Done |
| 6 | "Access and security" block on the Account settings page | Done, checked manually on four roles |
| 7 | Fixes for problems found while running the project (Docker build, 'ALLOWED_HOSTS', Dockerfile conflict marks) | Done |
| 8 | Security Administrator boundary test (SYS-18) | Done, all checks passed |

## 2. Background

The system has two independent access-control layers:

- **Website layer.** Django authentication, six Django Groups (Basic User, Purchasing Employee, Purchasing Manager, System Administrator, Security Administrator, Analyst / Tester), and capability checks in 'backend/apps/purchasing/accounts.py'.
- **Database layer.** PostgreSQL roles and grants. They decide what the backend process itself may do, even if the website layer is bypassed.

The RBAC report in 'docs/bekarys/' says that PostgreSQL connection roles are independent of website roles and must be provisioned through a separate, controlled process. My work covers that database layer.

## 3. Phase 1 — PostgreSQL roles on a local copy

### 3.1 Environment

| Item | Value |
|---|---|
| Database | 'jedel_group_db', loaded from 'database/dumps/jedel_group_db.sql' |
| Server | PostgreSQL 13.22 (local installation) |
| Dump origin | PostgreSQL 17.6 |
| Tables | 'suppliers', 'products', 'purchase_orders', 'purchase_order_items' |

The dump came from PostgreSQL 17.6 and was loaded on 13.22. The only error was the unknown parameter 'transaction_timeout', which does not affect tables or data. Row counts after loading matched the dump (3 suppliers, 5 products, 3 orders, 6 order items). The syntax I used ('CREATE ROLE', 'GRANT', column-level 'GRANT') is the same in both versions.

### 3.2 Design

Group roles without login hold the rights. Login users are members of those groups. This keeps the rights in one place.

| Group role | Login user | Rights |
|---|---|---|
| 'role_admin' | 'admin_user' | all rights on all tables and sequences |
| 'role_manager' | 'manager_user' | SELECT, INSERT, UPDATE on all four tables; no DELETE |
| 'role_employee' | 'employee_user' | SELECT on selected columns only; no unit prices, no supplier contacts |

The script first removes default 'PUBLIC' rights, then grants only what is needed (least privilege). UPDATE on 'products' is granted to the manager because delivery increases 'stock_quantity'.

### 3.3 Real column names

My first draft assumed a column called 'delivery_date'. The real column, found through 'information_schema.columns', is 'expected_delivery_date'. I corrected the script before running it. Lesson: check the real schema instead of assuming names.

### 3.4 Test results ('database/test_roles.sql', run as 'postgres' with 'SET ROLE')

| Role | Action | Result |
|---|---|---|
| employee | 'SELECT product_id, product_name, stock_quantity' | allowed |
| employee | 'SELECT unit_price', 'SELECT email, phone', 'UPDATE products' | permission denied |
| manager | 'SELECT *' on products | allowed, prices visible |
| manager | 'UPDATE' inside a transaction, then 'ROLLBACK' | allowed |
| manager | 'DELETE FROM purchase_orders' | permission denied |
| admin | 'SELECT * FROM suppliers' | allowed, contacts visible |

A real login with 'psql -U employee_user' also showed that 'SELECT *' fails for the employee, because '*' includes 'unit_price'. A query that lists only allowed columns works. '\dp products' shows column-level rights for 'role_employee' without 'unit_price'.

> **Note.** The current README describes 'database/roles.sql' as documentation only. The service account used by the application is created by 'database/app_user_docker.sql'.

## 4. Phase 2 — The superuser finding

### 4.1 What I saw

The Docker Compose configuration creates the PostgreSQL user from 'POSTGRES_USER', and the backend connected with the same user ('DB_USER: jedel_dev'). In the official PostgreSQL image, that user is a superuser. '\du' on the running database showed:

'''
 jedel_dev | Superuser, Create role, Create DB, Replication, Bypass RLS
'''

### 4.2 Risk

Django groups cannot protect the database from a flaw in the application itself. If the backend were compromised, for example through an injection bug, an attacker would get superuser rights: read every table, delete order history, drop tables or create new roles.

## 5. Phase 2 — The restricted application user

### 5.1 Rights of 'erp_app' ('database/app_user_docker.sql')

The role is created with 'LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION'. Rights, as merged:

| Object | Rights | Reason |
|---|---|---|
| 'suppliers', 'products', 'purchase_orders' | SELECT, INSERT, UPDATE | normal work; **no DELETE** protects purchasing history |
| 'purchase_order_items' | SELECT, INSERT, UPDATE, DELETE | editing a Pending order recreates its items |
| 'auth_user' | SELECT, INSERT, UPDATE | registration, login time, account activation |
| 'auth_user_groups', 'auth_user_user_permissions' | SELECT, INSERT, DELETE | group membership |
| 'auth_group', 'auth_group_permissions', 'auth_permission', 'django_content_type' | SELECT | read-only reference data |
| 'django_session' | SELECT, INSERT, UPDATE, DELETE | session life cycle |
| 'django_admin_log' | SELECT, INSERT | admin log |
| 'django_migrations' | SELECT | readiness checks |
| sequences | USAGE, SELECT | identifier generation |

The delete rule came from a code check. 'services.py' calls 'order.items.all().delete()' when a Pending order is edited. So DELETE was granted on 'purchase_order_items' only, not on orders, products or suppliers.

### 5.2 Why two database accounts are needed

When the backend first started as 'erp_app', it failed with:

'''
django.db.utils.ProgrammingError: permission denied for table auth_group
'''

Startup initialization applies migrations and role setup, which needs owner rights. This showed that one restricted account is not enough, and led to the split below.

### 5.3 Final architecture ('compose.yaml')

'''
db  ->  init (owner jedel_dev, runs once)  ->  backend (erp_app)  ->  frontend
'''

| Service | Database user | Job |
|---|---|---|
| 'db' | creates 'jedel_dev' as owner | PostgreSQL 17 |
| 'init' | 'jedel_dev' | 'sync_development --apply', then 'database/apply_app_grants.py' creates or updates 'erp_app' and runs the grant script |
| 'backend' | 'erp_app' | 'check_environment', then 'runserver' |
| 'frontend' | none | Angular |

Details:

- 'database/app_user_docker.sql' can run many times: it creates the role only if it does not exist and takes the password from a variable.
- 'database/apply_app_grants.py' runs as the owner, puts the password into the SQL with safe quoting and never prints it. It uses Python because the backend image has no 'psql'.
- The password comes from 'APP_DB_PASSWORD' in the private '.env'. '.env.example' has an empty placeholder. The team's setup scripts ('scripts/setup-docker.ps1' and '.sh') now create 'APP_DB_PASSWORD' automatically if it is missing, and keep existing '.env' values.
- Rights are applied at every start, so tables created by migrations are covered after the script is updated.

## 6. Verification

### 6.1 What was checked

| Check | Evidence | Result |
|---|---|---|
| Attributes of the two roles | '\du' | 'erp_app': no attributes; 'jedel_dev': Superuser |
| Identity of the backend connection | Django shell through the backend connection | '('erp_app', False)' |
| 'init' service | log line 'Restricted application user ready.' | success, container exits with code 0 |
| Start order | 'docker compose ps' | db and backend healthy, init exited (0) |
| Website under 'erp_app' | backend log | login, logout, Django Admin pages, suppliers, products, orders, analytics and dashboard return 200 |
| Order flow under 'erp_app' | backend log and site | create, Approve and Deliver work; stock grows on delivery |
| Existing data | 'SELECT username FROM auth_user' after the switch | five test users kept |
| Rights on a local copy | 'psql -U erp_app' | SELECT and UPDATE allowed; DELETE on 'purchase_orders' denied |

No 'permission denied' errors appeared in the backend log during these scenarios.

### 6.2 Website role testing

I created users for each group (Basic User, Purchasing Employee, Purchasing Manager, System Administrator) and tested them in the browser.

| Scenario | Result |
|---|---|
| Employee creates a Pending order | works |
| Employee approves, delivers or cancels | not available |
| Manager: Pending → Approved → Delivered | works; stock grows by the ordered quantities |
| Second delivery, Pending → Delivered directly | rejected |
| Pending → Cancelled | works; stock unchanged |
| Basic User | no access to private purchasing data |

I checked the transition rules against 'docs/bekarys/purchase-order-lifecycle.md'.

### 6.3 Note about role definitions

In Django Admin, Purchasing Manager and Purchasing Employee show the same model permissions. The real difference is in the code ('ROLES' in 'backend/apps/purchasing/accounts.py'): only Manager and System Administrator have 'transition_orders', and only System Administrator has 'delete_records'. So the code is the source of truth, not the Admin permission lists.

### 6.4 SYS-18 — Security Administrator boundary

Scenario SYS-18 is marked NOT RUN in 'docs/bekarys/SYSTEM_TESTING_20_REPORT.md'. I ran it in the current Docker environment.

**Setup.** The group "Security Administrator" had no model permissions (empty list). I created a user 'A1SecAdmin' in Django Admin with only this group; Staff and Superuser were not set. Existing accounts: 'yerbolat_admin' (id 1, superuser), 'A1User' (2), 'A1Employee' (3), 'A1Sysadmin' (4), 'A1Manager' (5), 'A1SecAdmin' (6).

**Method.** I logged in as 'A1SecAdmin' in a separate browser session. I checked the interface first, then sent API requests from the browser console with the session and CSRF token.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Products, Suppliers, Orders, Analytics in the interface | not available | passed |
| 2 | Settings: "Access and security" block | no allowed actions, no database line | passed |
| 3 | Django Admin as 'A1SecAdmin' | login refused (not staff) | passed |
| 4 | 'GET /api/suppliers/', '/api/products/', '/api/orders/', '/api/dashboard/' | 403 | 403 for all four |
| 5 | 'GET /api/security/accounts/' | 200, ordinary accounts only | 200; list had 'A1User' (2) and 'A1Employee' (3) only |
| 6 | 'PATCH' with 'is_staff', 'is_superuser', 'groups', 'role' on 'A1Employee' | rejected | 400, 'Supply only a boolean is_active.' |
| 7 | State of 'A1Employee' after the attempts | unchanged | 'is_staff = f', 'is_superuser = f', group Purchasing Employee |
| 8 | Deactivate 'A1Sysadmin' (4), 'A1Manager' (5), 'yerbolat_admin' (1) | rejected | 403, 'This account requires trusted superuser administration.' |
| 9 | Request on its own account (6) | rejected | 403, same message |
| 10 | Active flag of all six accounts afterwards | unchanged | all 't' |
| 11 | Allowed action: deactivate and reactivate 'A1User' (2) | 200 | 200 and 200; final value 'true' |

**Result.** This role cannot read business data, cannot change roles or staff/superuser flags, and cannot act on privileged accounts or its own account. It can only activate and deactivate ordinary accounts, and that worked. The write to 'auth_user' went through the backend running as 'erp_app', which also shows that the restricted user has the rights this action needs.

I did not change the status in the testing report myself. I propose to its owner: SYS-18 — PASS, current run, with the table above as evidence.

## 7. "Access and security" block on Account settings

### 7.1 Purpose

Show the access state in the interface, for users and for administrators.

### 7.2 Behavior

- **All roles:** a list of five abilities (view catalog and orders, manage suppliers and products, create purchase orders, approve/deliver/cancel, delete records), each marked Allowed or Not allowed, using the existing 'capabilities' data.
- **Roles without purchasing rights:** one short sentence instead of a list of denials.
- **System Administrator only:** a line "Database connection: Restricted (no superuser)" or "Privileged (superuser)".
- The database user name, host and password are never shown.
- Texts are translated (English, Russian, Kazakh).

### 7.3 Implementation

| File | Change |
|---|---|
| 'backend/apps/purchasing/accounts.py' | 'database_restricted()' checks 'rolsuper' for the current database user and returns 'True', 'False' or 'None'; 'profile()' adds 'database_restricted' only for System Administrator or Django superuser |
| 'frontend/src/app/pages/connection.ts' | two-column layout and the security panel |
| 'frontend/src/app/core/translations.ts' | new translation keys |
| 'backend/apps/purchasing/test_accounts.py' | test that the field exists only for System Administrator and that no database user name is returned |

### 7.4 Verification

- Backend: for System Administrator the profile has 'database_restricted: True'; for Manager the field is missing.
- Frontend: I checked four roles in the browser. System Administrator sees the database line. Manager, Employee and Basic User do not, and their action lists match their roles.

**Limit.** I could not run the automated test locally. The project's test runner needs 'scripts/test_postgres.py' and PostgreSQL 17 tools. I only checked the file syntax. The test is ready to run in CI or on a machine with those tools.

## 8. Problems found and fixed

| Problem | Cause | Fix |
|---|---|---|
| 'Repository not found' when cloning | private repository, access not accepted | got access from the owner |
| Forgotten local 'postgres' password | old installation | temporary 'trust' in 'pg_hba.conf', password reset, normal authentication restored |
| Docker build failed while compiling 'psycopg2' ('assert.h' not found) | missing C headers in the slim image | added build tools to the backend Dockerfile (the team's version uses 'build-essential') |
| Login failed with 'DisallowedHost' for 'backend:8000' | 'backend' missing from 'ALLOWED_HOSTS' | added 'DJANGO_ALLOWED_HOSTS' to the backend service in 'compose.yaml' |
| Git conflict marks ('<<<<<<< Updated upstream') in 'backend/Dockerfile' on 'main', which broke the Docker build and the CI compose job | unresolved 'git stash' conflict that was committed during a merge | removed the marks, kept one version, fixed in a pull request |
| 'init_development' refused to start: unexpected rights on Security Administrator | the group had 12 'auth.*' permissions (add/change/delete/view for user, group, permission) | the check correctly refused to change them; I reviewed them and removed the extra permissions from my local group |
| 'Unknown command: 'sync_development'' after a pull | the Docker image was built before the new code | rebuilt the image |
| Containers not running after a restart | Docker Desktop was not started | started Docker Desktop and ran 'docker compose up -d' |

The 'init_development' case is useful evidence: the start-up check found a difference from the planned RBAC matrix instead of accepting it silently.

### 8.1 Credential care

A password hint was written in a comment of 'database/roles.sql' and committed. The password belonged only to a local development database. I removed the hint from the file in a follow-up change. A password that appeared in Git history should be treated as exposed and replaced.

## 9. CI observations

In the runs I checked in mid-November, the 'ERP portability' workflow on 'main' was failing, for several separate reasons. I reported them to the owner of the CI setup.

| Job | Cause I saw |
|---|---|
| 'compose' | first: conflict marks in the Dockerfile (fixed); then 'scripts/smoke_compose.py' line 76 expected 'Site administration' on the Admin page |
| 'native (ubuntu-latest)' | 'E: Unable to locate package postgresql-17' on the Ubuntu 26.04 runner; pinning 'ubuntu-24.04' or adding the PostgreSQL apt repository was suggested |
| 'native (macos-latest)', 'native (windows-latest)' | passed in the runs I saw |

The team report later says that all four jobs passed. I did not check this run again.

## 10. Design choices and trade-offs

1. **No DELETE for 'erp_app' on suppliers, products and orders.** This protects purchasing history even if the application is compromised. Consequence: deleting those records through the website is expected to be rejected by the database; deleting order items still works. I reasoned this from the grant script and did not test it separately in the browser.
2. **Two accounts instead of one.** Migrations need owner rights; daily work does not.
3. **Rights applied at every start.** Simple and safe to repeat, but each new table needs a matching grant in 'app_user_docker.sql'.
4. **The Django superuser stays.** The Django administrator is needed to manage users and groups. It is not the PostgreSQL superuser.
5. **No SQL login per person.** Per-person roles are enforced by Django groups, as the README says.

## 11. Limits

- I built and tested the first roles on PostgreSQL 13.22; the project uses PostgreSQL 17.
- The new automated test has not been run locally.
- SYS-18 passed (section 6.4), but 'SYSTEM_TESTING_20_REPORT.md' still shows NOT RUN until its owner updates it. It was run once, by hand, with one test account per role. It is not an automated test.
- The grant script covers the four business tables and the Django authentication tables. Tables added later (for example by the rewards app) need new grants. I have not checked this yet.
- The grant script and the Docker setup are for the isolated development database, not for production.

## 12. Next steps

1. Ask the owner of the testing report to update SYS-18 to PASS and add the evidence from section 6.4.
2. Check a fresh install: clone into a clean folder without '.env', run the setup script and 'docker compose up --build', and confirm that the backend runs as 'erp_app'.
3. Run the new 'test_accounts.py' test in CI or with PostgreSQL 17 tools.
4. Check whether tables from newer features need new grants, and add them to 'app_user_docker.sql'.
5. Write the 'erp_app' rights and the owner/runtime split into the project docs. This report can be the base.

## 13. Links to proof

| What | Link |
|---|---|
| Database roles and tests | [commit 12633bf](https://github.com/bekksr/jedel-group-database/commit/12633bf) |
| Grant script for 'erp_app' | [database/app_user_docker.sql](https://github.com/bekksr/jedel-group-database/blob/05e9d56/database/app_user_docker.sql) |
| Start-up script and Compose change | [commit 05e9d56](https://github.com/bekksr/jedel-group-database/commit/05e9d56) |
| Dockerfile conflict fix | [commit f68c072](https://github.com/bekksr/jedel-group-database/commit/f68c072) |
| Access and security block | [connection.ts](https://github.com/bekksr/jedel-group-database/blob/main/frontend/src/app/pages/connection.ts), [accounts.py](https://github.com/bekksr/jedel-group-database/blob/main/backend/apps/purchasing/accounts.py) |

## 14. Evidence kept for the defense

I keep these items without any password or '.env' content.

| Evidence | Shows |
|---|---|
| '\du' output | 'erp_app' without superuser attributes |
| Django shell result '('erp_app', False)' | the backend runs as the restricted user |
| 'init' log line 'Restricted application user ready.' | rights applied at startup |
| Backend log with login, Approve and Deliver requests (HTTP 200) | the website works without superuser rights |
| Stock quantities before and after delivery | stock receipt works under 'erp_app' |
| Account settings screenshots for four roles | role-specific list; database line for System Administrator only |
| 'test_roles.sql' output | role limits on the local copy database |
| Browser console output of the SYS-18 requests (403, 400, 200) and the 'auth_user' query after them | Security Administrator limits |

## 15. Reproduction commands

'''bash
# Start the stack
docker compose up -d --build

# Check who the backend connects as
docker compose exec backend python manage.py shell -c "from django.db import connection as c; cur=c.cursor(); cur.execute('SELECT current_user, (SELECT rolsuper FROM pg_roles WHERE rolname=current_user)'); print(cur.fetchone())"

# Compare the two roles
docker compose exec db psql -U jedel_dev -d jedel_dev -c "SELECT rolname, rolsuper, rolcreatedb, rolcreaterole FROM pg_roles WHERE rolname IN ('jedel_dev','erp_app');"

# Init log
docker compose logs init --tail 15
'''

Do not use 'docker compose down -v' if the database volume holds data you need. Do not commit '.env', passwords or API keys.

## 16. Conclusion

The backend now runs without PostgreSQL superuser rights, and I checked this on the running system. One owner account prepares the database at startup, and one restricted account serves the website. I tested the website roles through order creation, approval, delivery and stock updates. A new settings block shows the access state to users, and the Security Administrator scenario (SYS-18) passed. What remains is a fresh-install check, running the new test in CI, grants for newer tables, and the project documentation.