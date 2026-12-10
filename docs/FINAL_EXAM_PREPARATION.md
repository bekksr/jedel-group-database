# Final examination preparation

Use this as a rehearsal checklist. The live product or screen-capture must show the working application; screenshots or slide mockups do not replace the demo.

## Presentation slides: seven required items

1. **Project topic:** Jedel.Group — ERP Supplier and Purchasing System.
2. **Aim:** one measurable sentence. Suggested wording: “Build and demonstrate an ERP prototype that supports at least five procurement functions, a complete purchase-order-to-stock workflow across its four business tables, and core UI flows in English, Russian and Kazakh, with actions restricted by user roles.”
3. **Objectives:** use five verifiable steps: store and search supplier/product data; authenticate users and apply roles; support the order lifecycle; update stock on delivery; verify multilingual workflows and repeatable setup.
4. **Competitors:** compare Odoo, Zoho Inventory and SAP Ariba using the table in [`COMPETITORS_AND_SWOT.md`](COMPETITORS_AND_SWOT.md). State clearly that the prototype has a smaller scope.
5. **SWOT:** show all four quadrants and the decision at the end of that document.
6. **Use-case diagram:** use [`uml/jedel_group_use_case.svg`](uml/jedel_group_use_case.svg); it shows more than three actors and more than five use cases.
7. **ER diagram:** use [`uml/entity_relationship_diagram.png`](uml/entity_relationship_diagram.png); point out its six entities and label each primary key and foreign key.

## Backup screen-capture: target 2 minutes 30 seconds

Record the real running site at a readable browser size. Use a prepared test account and disposable/sample data. Avoid exposing real email addresses, passwords, API keys or private supplier data. Keep the server and browser ready before recording.

| Time | Show | What to demonstrate |
| --- | --- | --- |
| 0:00–0:15 | Home and language selector | Identify the project and switch English to Russian or Kazakh; show translated navigation and labels. |
| 0:15–0:35 | Public browsing | Open Products, Suppliers and Orders while logged out. Show that public summaries are visible and private fields/actions are restricted. |
| 0:35–1:05 | Sign in and search | Sign in as a normal User. Search/filter products, suppliers and orders using one clear example for each. |
| 1:05–1:35 | Purchasing workflow | Create a small purchase order, then sign in/use a prepared manager session to approve and deliver it. Show the status and the resulting stock change. Use prepared accounts so the recording does not waste time on credentials. |
| 1:35–1:55 | Admin and role access | Show an administrator creating, editing and deleting a disposable test product, then show that a lower role cannot access the same management action. Never delete shared catalog records. |
| 1:55–2:15 | Export and Jedel AI | Export a filtered list. Ask Jedel AI a safe catalog/inventory question and show a database-grounded result; skip provider chat if it is not configured. |
| 2:15–2:30 | Wrap up | Recap the order-to-stock workflow, three languages, role controls and where the project is hosted. |

If a section is unavailable in the prepared environment, do not imply that it worked. Record the video only after rehearsing each transition. The exam session itself has a separate strict 10-minute limit, so keep slides, live site/video and speaker order ready in advance.

## Evidence to prepare for questions

- Know which code implements product/order rules, authentication and role permissions; the source map is in [`../src/README.md`](../src/README.md).
- Be ready to explain one database relationship and how delivery changes stock.
- Distinguish public guest views, the registered User role and manager/admin actions.
- Explain that the AI uses optional provider configuration and role-checked local tools; never claim an AI feature works if the provider is unavailable.
- Keep a prepared isolated demo database and accounts; never seed or migrate a live business database for the exam.
