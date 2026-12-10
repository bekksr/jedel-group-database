# Application source map

The application source is kept in two top-level directories because the frontend and backend have separate runtimes, dependency managers and Docker build contexts:

- [`../backend/`](../backend/) — Django and Django REST Framework API, business rules, authentication, role permissions and database integration.
- [`../frontend/`](../frontend/) — Angular user interface, browser tests and translations.

This index is the `src/` entry point for the course submission. The deployable source remains in its established locations so existing scripts, Docker Compose and CI continue to work without path changes. The committed catalog seed is in [`../seed/`](../seed/).
