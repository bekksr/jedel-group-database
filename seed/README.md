# Seed data

[`shared_catalog.json`](shared_catalog.json) is the versioned, non-sensitive project catalog used for isolated development setup and demonstrations. It contains 55 products and 3 suppliers; it is not a database dump and contains no account credentials.

The application reads this file only through the existing shared-catalog synchronization flow. Automatic initialization is restricted to an explicitly isolated `jedel_dev` database. Do not point seed initialization at a production or existing business database. See [`../docs/DEVELOPMENT.md`](../docs/DEVELOPMENT.md) before changing setup behavior.
