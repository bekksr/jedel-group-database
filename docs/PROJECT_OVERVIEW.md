# Project overview

## Topic

Jedel.Group — ERP Supplier and Purchasing System.

## Aim

Build and demonstrate an ERP prototype that supports at least five procurement functions, a complete purchase-order-to-stock workflow across its four business tables, and core UI flows in English, Russian and Kazakh, with actions restricted by user roles.

## Objectives

1. Store and search supplier and product records in PostgreSQL.
2. Authenticate users and enforce role-based access to protected data and actions.
3. Support purchase-order creation, amendment, approval, cancellation and delivery.
4. Update product stock in the same transaction when an authorized user delivers an order.
5. Verify core workflows in English, Russian and Kazakh and provide repeatable setup for the team.

## Required diagrams

- [Use-case diagram](uml/jedel_group_use_case.svg): six actors and more than five use cases.
- [ER diagram](uml/entity_relationship_diagram.png): six entities; each table shows its PK, and relationship tables show their FKs.

## Related analysis

- [Competitor analysis and SWOT](COMPETITORS_AND_SWOT.md)
- [Final exam presentation and demo plan](FINAL_EXAM_PREPARATION.md)
