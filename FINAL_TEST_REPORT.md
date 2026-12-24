# ShopEase final QA report
24 December 2026 | Local demonstration passed | Production sign-off pending

## Environment and data safety
Java 17, MySQL 8, Chrome headless with Playwright, frontend port 5500. Write tests used temporary accounts and a disposable MySQL instance on 3317 with migrations V1-V4 and API port 8091. Only a disposable customer's password changed during testing. The QA services and temporary database were removed. The normal API on 8080 reported UP and admin.html returned HTTP 200 after restart. Normal MySQL remained on 3306.

The main database received the additive V4 auth_version migration. Read-only checks before and after showed 5 users, 30 products, 8 orders and 294 stock units. The schema had 12 foreign keys and 4 checks. Queries found no invalid inventory prices or quantities, duplicate non-null receipts, orders missing payments or lines, inconsistent line totals, flagged payment inconsistencies or passwords outside the BCrypt format. These are targeted checks, not a bytewise database comparison.

## Execution results
Run instructions appear in [README](README.md). Use a separate disposable database for all write tests.

| Check | Result and observed scope |
| --- | --- |
| backend, mvn -B verify | BUILD SUCCESS. 13 passed, 0 failures, 0 errors, 0 skipped. AccountBoundaryTests 4, AdminTests 2, BackendApplicationTests 1, CheckoutTests 1, DashboardTests 2, PaymentTests 3 |
| qa/last-unit.cjs | Five repeated two-customer races passed after the fix. Each produced one 200 and one out-of-stock 400. Losing cart preserved, no second order. Server price prevailed, replay returned the same order. Another customer got 404 on cancellation, repeated cancellation got 400, stock restored once |
| qa/browser.cjs, accounts | Registration, login, password visibility, session ID rotation, HttpOnly, logout, profile, address CRUD, temporary password change and new login passed. Customer admin access denied. Disabled and re-enabled account's old session returned 401 in API checks |
| Storefront | Carousel, 29 homepage hash links with content, category filter (5 audio), search (5 daypack), price and stock filter (16 results), sort, pagination, gallery, zoom, reset, loading and empty states passed. Simulated catalog 503 recovered via Retry |
| Shopping | Quantity changes, removal, wishlist transfers, Buy Now, COD confirmation, history, cancellation, stock and invoice PDF generation passed. Physical printing untested |
| Administration | Sidebar, totals and paid revenue comparison, product creation, edits, images, inventory, deactivation, deletion and paging, category CRUD, customer search, details and access controls passed. Order details, six status filters, processing through shipment and delivery, COD paid and payment display passed |
| Responsive checks | Sampled major pages at 360, 390, 768, 1024, 1440 and 1920 CSS pixels. 66 image references decoded including fixtures. No observed horizontal document overflow, broken images, undefined links or unexpected page errors. Expected 403 and injected 503 recorded |
| Payments | Mocked gateway lifecycle, retry, duplicate handling and late signed event after cancellation passed. Late capture flagged REFUND_REQUIRED without reopening or double-restocking. Invalid payment and webhook signatures rejected with 403. Test configuration detected on normal API |
| Static checks | node --check frontend/app.js and git diff --check passed |

## Faults found and corrected
- Concurrent checkout originally returned HTTP 500 on lock acquisition for the losing buyer. Checkout now uses READ_COMMITTED, serializes cart access, locks products in key order and conditionally decrements inventory. Lock conflicts map to 409. Checkout IDs require UUIDs and frontend reuse is scoped by account, address, payment type and cart.
- Address writes could report success for records the caller did not own. Missing and unowned addresses now return 404. Account version checks revoke stale sessions after access or password changes. Expired frontend sessions return to login.
- Strengthened validation for email, password byte length, quantities, image URLs, category and price. Improved malformed search handling. Order history now fetches line items in bulk, catalog image loads use batches and independent startup requests run concurrently. No throughput benchmark performed.
- Initial MockMvc session tests lacked the browser's requested session ID. Corrected the fixture and confirmed rotation in Chrome. The mobile test now opens the drawer before using reset. No final automated failures.

## Security and repository review
Reviewed principal-scoped queries, SQL parameters, escaped HTML and text rendering, origin restrictions, session cookies, BCrypt cost 12 and server-side ADMIN rules. Checked literal apostrophe and markup-like input. Account tests covered cross-user order, address, checkout and payment access, profile role and ID protection, absent CSRF token (403), disallowed origin, stale sessions, password exclusion from JSON and invalid quantities without writes. The CSRF exception for Razorpay webhook delivery relies on signature verification.

Review references include OWASP guidance on [SQL parameters](https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html), [output encoding](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html) and [sessions](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).

Before adding this report, scanned 169 candidate files and one reachable Git commit. No confirmed secret or customer record in scanned text. Empty .env.example field triggered a false positive. Historical development database URL and username remain in the original commit. Password used an environment reference. Current local connection settings are excluded. Checked ignore rules for local configuration, dumps, exports, captures, screenshots and build outputs. Already tracked files remain tracked. Review staged files, binary assets and history before sharing. No history rewrite, commit or push.

## Remaining release gates
- No fresh external Razorpay checkout this run. Repeat Test Mode success, failure, dismissal, UPI and cards where supported. Configure a separate webhook secret and reachable HTTPS test endpoint. Verify real delivery, retries, abandoned reservation expiry and refund reconciliation. No Live Mode or real funds used.
- Validate production profile behind HTTPS, secure cookies, explicit origins, isolated database and backup restoration. Review login throttling, admin MFA, monitoring, shared sessions and incident handling.
- Schedule dependency scanning, independent security review, large inventory and concurrency load tests, server-side pagination assessment, accessibility and cross-browser checks. Sampled navigation does not establish every button, link destination, tracking state or device works. No exhaustive penetration test or guarantee about binary or unreachable Git content.
