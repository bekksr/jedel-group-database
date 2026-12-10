# Competitor analysis and SWOT

This comparison uses public product descriptions from the vendors' official websites. It describes published capabilities, not an independent performance or pricing test. Jedel.Group is an educational prototype and is not a feature-equivalent replacement for a commercial ERP.

## Competitor comparison

| Criteria | Jedel.Group | Odoo Purchase + Inventory | Zoho Inventory | SAP Ariba |
| --- | --- | --- | --- | --- |
| Main scope | Team purchasing and inventory learning prototype | Broad modular ERP purchasing and warehouse operations | Cloud inventory and order operations for businesses | Enterprise sourcing, supplier lifecycle and spend management |
| Supplier and purchasing workflow | Supplier directory; create, amend, review, approve and deliver purchase orders | RFQs, purchase tenders, agreements, purchase orders and vendor evaluation | Purchase orders, vendor price lists, purchase history and vendor portal features | Sourcing events, contracts, supplier onboarding, qualification and performance management |
| Inventory | Four core purchasing tables; delivery updates product stock | Receipts, warehouse locations, replenishment rules, forecasts and stock movement | Item and warehouse tracking, reorder support and purchase receives | Connected procurement and supplier data; broader suite capabilities depend on selected products |
| Search and decision support | Search products, suppliers and orders; role-aware catalog and ERP assistant | Product/vendor filters, reporting, forecasting and replenishment features | Item/vendor records, reports and integrations | Supplier intelligence, sourcing analysis and risk management |
| Access and deployment | Django role-based permissions; self-hostable teaching project; English, Russian and Kazakh UI | Configurable commercial ERP modules | Hosted commercial inventory service | Enterprise commercial procurement suite |
| Relative fit | Small, inspectable academic project focused on its purchasing workflow | Organizations needing a configurable integrated ERP | Small and medium businesses seeking hosted inventory/order tools | Large organizations needing supplier lifecycle, sourcing and compliance workflows |

Odoo describes RFQs, tenders, order tracking, receipts, replenishment rules and vendor performance reporting on its [Purchase features page](https://www.odoo.com/app/purchase-features). Zoho lists purchase orders, vendor price lists, vendor relationships and inventory operations in its [Inventory features](https://www.zoho.com/us/inventory/features/) and documents vendor purchase-order collaboration in its [Vendor Portal guide](https://www.zoho.com/us/inventory/help/vendor-portal/). SAP positions Ariba around sourcing, contracts and supplier lifecycle/performance on its [Strategic Procurement page](https://www.sap.com/products/spend-management/strategic-procurement-solutions.html) and [Supplier Management page](https://www.sap.com/products/spend-management/supplier-management.html).

## SWOT analysis

| Strengths | Weaknesses |
| --- | --- |
| One coherent workflow connects suppliers, products, orders and delivery-driven stock updates. | Educational scope: it does not implement accounting, invoicing, payments, multi-warehouse stock, or a real supplier portal. |
| Server-side roles protect business actions; the shared seed and isolated setup make team demonstrations reproducible. | The main purchasing model is intentionally small, with four business tables and limited forecasting/reporting. |
| Three UI languages and a permission-aware assistant make the prototype accessible and useful for exploration. | Optional AI depends on provider availability, configured credentials and external usage limits. |

| Opportunities | Threats |
| --- | --- |
| Add a verified quotation workflow, supplier performance measures and low-stock alerts while preserving the current order controls. | Mature ERP and inventory products already provide much wider procurement, warehouse and accounting workflows. |
| Improve audit history and product/supplier search as the shared catalog grows. | A leaked environment credential, weak deployment settings or an exposed database could compromise business data. |
| Use the project as a transparent, low-cost teaching base for secure purchasing automation and multilingual UX. | Provider outages, API changes and rate limits can make optional AI unavailable or more expensive. |

## Decision

Keep Jedel.Group focused on a transparent, role-controlled purchasing workflow for learning and small demonstrations. Do not present it as a replacement for Odoo, Zoho Inventory or SAP Ariba. The next improvements should strengthen the features already in scope—verified supplier quotations, traceable approvals, safe deployment configuration and clear search—before adding enterprise functions such as payments or multi-warehouse accounting.
