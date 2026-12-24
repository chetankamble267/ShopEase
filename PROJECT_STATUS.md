# ShopEase

## Private GitHub release | 25 December 2026

The private repository is [chetankamble267/ShopEase](https://github.com/chetankamble267/ShopEase). The new catalog uses 64 locally drawn SVG resources and three regenerated previews. Java 17 Maven verification passed 13 of 13 tests against an isolated MySQL instance. A clean publication root excludes the old artwork. Visibility depends on verification of retained GitHub objects. See [publication notes](docs/PUBLICATION.md). No application license or cloud deployment was added. Earlier entries describe prior snapshots.

## Final local audit · 24 December 2026
- Isolated MySQL and Chrome checks completed. The final Maven verify run passed 13 tests. See [FINAL_TEST_REPORT.md](FINAL_TEST_REPORT.md).
- Fixed a last-unit checkout deadlock and verified five repeated two-customer races. Added scoped address errors, session revocation, stricter validation, batched reads and Flyway V4.
- Added independent QA scripts, example configuration, a production profile and broader Git exclusions. Preserved the main database, existing accounts and passwords. No public deployment or Git push.
- Ready for a local demonstration. Production sign-off remains open.

## Razorpay Test Mode · 24 December 2026
- Verified the Windows User test credentials with Razorpay. Start-ShopEase.ps1 refreshes the process variables for local launches. The final backend and frontend responded on localhost ports 8080 and 5500.
- Flyway V3 adds attempt method, payment date and unique checkout reference. Checkout uses locked cart rows and server-calculated paise. Payment verification checks the signed callback and the gateway record. A status check can recover missing callbacks. Repeated updates preserve confirmed orders.
- Chrome and Razorpay Test Netbanking exercised a failed attempt and successful retry on order 26. The verification endpoint returned 200 and MySQL recorded CONFIRMED and PAID. Order 28 tested COD and cancellation. Order 29 tested checkout dismissal followed by explicit cancellation. Stock was restored for both cancellations. The Payment QA records are retained for audit. The INR 349 test sale counts toward demo revenue and consumes one journal.
- Confirmed admin payment columns and paid revenue. Repeated COD submission returned the same order. Two concurrent status checks preserved stock and order count. Invalid checkout and webhook signatures returned 403. Maven verify passed 8 tests including mocked lifecycle and replay tests.
- No Live Mode payments. UPI and card options were visible but not transacted. Webhook secret and externally reachable HTTPS endpoint are still required for asynchronous delivery. See README.md.

## Role-based login routing
- Login destinations now follow the authenticated role returned by GET /api/session. Admins land on admin.html and customers on the storefront from either form.
- Verified the original development admin is enabled with role ADMIN in MySQL without changing the password. The existing Spring Security admin rule protects API reads and writes.
- Maven verify passed all six tests. Chrome with temporary accounts verified both login forms, cart-entry login, direct admin URL, reload, sidebar navigation, logout across tabs, anonymous 401 and customer 403 responses. Temporary accounts were removed.

## Premium interface · 24 December 2026
- Local pre-redesign checkpoint. Shared storefront and admin design, local media, Bootstrap Icons, responsive layouts and print invoice.
- Added backend cart totals and atomic save-for-later. MySQL relationships, existing product IDs and authentication architecture retained.
- Maven verify passed all five tests. Chrome exercised registration, authentication, password change, customer access denial on admin API, catalog search and filtering, wishlist transfer, cart, address changes, COD confirmation, cancellation, PDF generation and order history.
- Chrome also exercised admin sign-in, product/category CRUD, account access changes, processing, shipping, delivery and corresponding COD payment status. Dashboard screenshots include temporary QA data.
- Tested major views at 360, 390, 768, 1024, 1440 and 1920 CSS pixels. Checked 60 catalog images and visited 27 homepage destinations. Corrected cramped category navigation on narrow screens.
- Remaining boundaries include Razorpay sandbox checkout and webhook testing, physical printing, non-Chromium browsers and formal accessibility review. No public deployment.
- The QA-only accounts and orders created for this redesign were removed and the test purchase stock was restored. Screenshots preserve the test run.
## 2026-12-23
- Flyway V1 and V2 applied to development MySQL. Six categories, thirty products and sixty original SVG images.
- Implemented session authentication, CSRF, role checks, account features, storefront, COD, administration and Razorpay test integration.
- Maven test passed for context startup, transactional checkout and cancellation, admin login and category creation.
- Packaged backend passed mvn verify (3 tests). Local services started on 8080 and 5500.
- Chrome smoke test passed after correcting JSON input handling. Registration, login, wishlist transfer, address, COD confirmation, cancellation and logout used the frontend Fetch helper. A QA user and cancelled order remain in MySQL.
- Anonymous admin request returned 401. Missing CSRF and customer access to admin returned 403.
- Chrome checked home, browse, item and registration at 375, 768 and 1440 px with no horizontal overflow or missing images. Admin sign-in rendered. Full manual UI coverage is outstanding.
- Pending payments require explicit cancellation to release stock.

## 2026-12-24
- Created a persistent development admin, verified login and logout in Chrome and tested protected access. Windows-encrypted bootstrap outside the repository. Personal password selection pending.
- Maven verify passed five tests, including transactional admin catalog, customer access, order cancellation, fulfillment and revenue checks. Customer access changes now specify the desired state for safe retries.
- Chrome verified dashboard totals, order distribution, low stock, recent orders, customer search and details, orders and filters. No live customer or order changes were required.
- Razorpay credentials absent. External checkout, webhook delivery and production deployment have not been tested.
