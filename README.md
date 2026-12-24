# ShopEase
ShopEase is a full-stack e-commerce portfolio project built with Java 17 and Spring Boot. Customers can discover products and track purchases. Administrators manage inventory, fulfillment and payments from a separate dashboard. The browser and API run independently and share data through authenticated REST requests.

**Local demo · Cash on delivery · Razorpay Test Mode only**

[Setup](#local-development) · [API](#api) · [Testing](#repeatable-qa) · [Media credits](docs/ASSETS.md)

## Customer and admin modules

| Customer storefront | Admin dashboard |
| --- | --- |
| Registration, sign-in, profile and addresses | Role-restricted sign-in, customer lookup and access controls |
| Product discovery, filters, wishlists and cart | Product, category, image and stock management |
| COD and verified Razorpay test checkout | Revenue charts, low stock alerts and payment review |
| Order history, cancellation and printable invoices | Fulfillment updates and COD collection at delivery |

## Screenshots

![ShopEase customer homepage](docs/preview/store.jpg)

| Filterable catalog | Administrator overview |
| --- | --- |
| ![Catalog and product filters](docs/preview/catalog.jpg) | ![Demo admin overview](docs/preview/admin.jpg) |

These previews show the new SVG catalog and simulated COD activity from isolated demo accounts. Open an image for the full desktop view.

## Architecture

```mermaid
flowchart LR
  S[Customer storefront] -->|Fetch| A[Spring Security]
  D[Admin dashboard] -->|Fetch| A
  A -->|Session and CSRF| B[Spring MVC REST API]
  B --> C[Transactional services]
  C -->|JPA and JDBC| M[(MySQL 8)]
  F[Flyway migrations] --> M
  C -->|Orders and verification| R[Razorpay Test API]
  S -->|Test payments| X[Razorpay Checkout]
  R -. Signed webhook .-> B
```

The browser serves two entry points from frontend/. Both use Fetch with a session cookie and the CSRF token from Spring Security. Spring Boot MVC routes JSON requests to transactional services. Hibernate and Spring Data JPA load the catalog. Parameterized JDBC queries handle the cart, stock locks, orders and payment reconciliation in MySQL 8. Flyway versions the schema. Only the backend contacts the Razorpay REST API with credentials.

### Technology stack

| Layer | Technology |
| --- | --- |
| Customer and admin | HTML5, CSS, Bootstrap 5, Bootstrap Icons, JavaScript |
| API | Java 17, Maven, Spring Boot, Security, BCrypt, JPA, JDBC |
| Persistence | MySQL 8, InnoDB, Flyway |
| Verification | JUnit, MockMvc, Chrome via Playwright Core |

## Repository layout

```text
ShopEase/
├── backend/
│   ├── pom.xml
│   └── src/
│       ├── main/java/com/shopease/      REST, security and services
│       ├── main/resources/db/           Flyway schema and demo catalog
│       └── test/java/                   JUnit and MockMvc tests
├── frontend/                            HTML, CSS, JS, local media and vendor files
├── docs/                                Media credits and demo previews
├── qa/                                  Browser and concurrency checks
├── Start-Admin.ps1                       Local administrator setup
└── Start-ShopEase.ps1                    Windows backend launcher
```

## Local development

### Database setup

Start with a fresh clone. For collaborators with repository access, the clone URL is `https://github.com/chetankamble267/ShopEase.git`. Run the following once in a private MySQL 8 administrator session. Choose unused names. Save the generated password in a password manager and keep it out of terminal recordings. Repeat with different names for an isolated test instance.

```sql
CREATE DATABASE shop_demo CHARACTER SET utf8mb4;
CREATE USER 'shop_local'@'localhost' IDENTIFIED BY RANDOM PASSWORD;
GRANT ALL PRIVILEGES ON shop_demo.* TO 'shop_local'@'localhost';
```

### Environment and installation

Use JDK 17, Maven, [MySQL 8.0.18 or later](https://dev.mysql.com/doc/refman/8.0/en/create-user.html) and Python 3. In PowerShell from the repository root, use the new demo database only. Maven verification writes test records. Keep real stores separate.

```powershell
java -version
mvn -version
$env:SPRING_PROFILES_ACTIVE = 'dev'
$env:SPRING_DATASOURCE_URL = 'jdbc:mysql://localhost:3306/shop_demo'
$env:SPRING_DATASOURCE_USERNAME = 'shop_local'
$env:SHOPEASE_DB_PASSWORD = (Get-Credential -UserName $env:SPRING_DATASOURCE_USERNAME -Message 'Enter the local MySQL password').GetNetworkCredential().Password
Set-Location backend
mvn -B verify
java -jar target/backend-0.0.1-SNAPSHOT.jar --server.address=127.0.0.1
```

In a second terminal from the repository root run the static server from **frontend only**.

```powershell
Set-Location frontend
python -m http.server 5500 --bind 127.0.0.1
```

Check [API health](http://localhost:8080/api/health), then open the [store](http://localhost:5500/) or [admin sign-in](http://localhost:5500/admin.html). Keep the hostname consistent across browser requests.

| Environment variable | Purpose |
| --- | --- |
| `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME`, `SHOPEASE_DB_PASSWORD` | Dedicated local database connection |
| `SPRING_PROFILES_ACTIVE`, `SHOP_ORIGIN` | Development profile and exact frontend origin |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Optional test credentials, supplied together |
| `RAZORPAY_WEBHOOK_SECRET` | Separate optional webhook signing secret |
| `DEV_ADMIN_EMAIL`, `DEV_ADMIN_PASSWORD` | Temporary development account creation only |

See [local properties template](backend/application-private.properties.example) for the optional file-based alternative. Never serve the project root over HTTP.
Use JDK 17, Maven, MySQL 8 and Python 3 for static hosting. Create a dedicated local schema and a database user with migration rights limited to that schema. See [.env.example](.env.example) for environment variable names. It is a reference file and is not automatically loaded. Set SPRING_DATASOURCE_URL, SPRING_DATASOURCE_USERNAME and SHOPEASE_DB_PASSWORD in the process environment. Alternatively put only spring.datasource.url and spring.datasource.username in the ignored backend/application-private.properties file for local development. Keep the password in the environment. First dev startup runs Flyway and seeds six categories and thirty products.

Stop any running ShopEase JAR before packaging the same checkout on Windows.

## Storefront and operations
The responsive customer site includes category navigation, promotional banners, a catalog with stock and price filters, product galleries, saved items, cart summaries from MySQL, checkout, order tracking and print invoices. Buy now takes the current bag including the selected product to checkout. Product IDs determine new arrivals. Trending colours are editorial selections when sales data is absent. Best sellers use ordered quantities excluding pending and cancelled orders.

The admin workspace provides search, status filters and pagination. Revenue includes paid orders grouped by order creation month. The timeline reflects the latest recorded status. Only order creation has a timestamp. The Payments view follows verified payment state and COD delivery transitions. No manual override marks a gateway payment successful.

Local screenshots under docs/screenshots are excluded from Git to avoid publishing account data. Review [FINAL_TEST_REPORT.md](FINAL_TEST_REPORT.md) for current coverage and release limitations.

## Testing results

On 25 December 2026, a clean copy of the backend publication files passed `mvn -B verify` on Java 17 with a separate MySQL 8 instance. All 13 tests passed with zero failures, errors or skips. The packaged API served the Chrome preview sessions. Gateway tests use simulated responses. This run did not contact a live payment gateway. See the [earlier QA report](FINAL_TEST_REPORT.md) for the browser, concurrency and authorization results.

## Repeatable QA
Use a separate empty MySQL schema, a separate database user and a dedicated PowerShell session. Never aim the test commands at a real store. Set the three datasource variables above to the QA database, use the dev profile, leave gateway variables empty, and use disposable DEV_ADMIN_EMAIL and DEV_ADMIN_PASSWORD values. Maven tests use the configured database. The browser and race tests persist demo orders, create accounts, change a generated buyer password and exercise admin controls.

1. Stop any process locking the build artifact. In backend run `mvn -B verify`. Then run `java -jar target/backend-0.0.1-SNAPSHOT.jar --server.address=127.0.0.1 --server.port=8091` with the QA environment. Use a fresh test database for each full suite.
2. Serve frontend on localhost port 5500 as above. Keep the QA admin variables in the test shell. Install Chrome and Node.js 22 for these optional tests. No Node runtime is used by the storefront.
3. From the repository root run the following commands only after checking the QA API and database are disposable.

```powershell
npm install --prefix qa --no-save --no-package-lock playwright-core@1.66.1
$env:SHOPEASE_DISPOSABLE_QA = 'yes'
node qa/last-unit.cjs
node qa/browser.cjs
```

The browser check deliberately requests an admin endpoint as a customer and simulates a catalog outage. The resulting 403 and 503 messages are expected. Use separate browser profiles for QA and regular sessions because localhost cookies are shared across ports.

## Local assets
Bootstrap 5.3.3 and Bootstrap Icons 1.11.3 are bundled with their licenses under frontend/vendor. See [asset sources](docs/ASSETS.md). No frontend build step is required.

## Accounts
Register through the store. For a new local admin, stop the ShopEase backend and run `.\Start-Admin.ps1` in Windows PowerShell from this folder. Enter a new email and a unique password of at least ten characters and up to 72 UTF-8 bytes. This checks admin login and stops the temporary local backend. Start the regular JAR as described above. Existing customers are never promoted.

Alternatively `.\Start-Admin.ps1 -Generate` creates a random account and stores a Windows user-encrypted bootstrap credential outside the project at %LOCALAPPDATA%\ShopEase\admin.xml. Once generated, keep the regular backend running on 127.0.0.1:8080 and run `.\Start-Admin.ps1 -SetPassword` under the same Windows user. Enter your new password twice in the hidden prompts. After verifying the new login the script removes the bootstrap file. Do not regenerate to sign in. Open http://localhost:5500/admin.html with the generated email and chosen password. Keep the XML private. Do not commit it.

## API

| Method and path | Access and purpose |
| --- | --- |
| GET /api/catalog | Public products and categories |
| POST /api/register, /api/login, /api/logout | Account and session lifecycle |
| GET /api/account | Signed-in customer's private data |
| PUT /api/cart/{id}, /api/wishlist/{id} | Customer cart and saved items |
| POST /api/checkout/{id}, /api/verify | Order creation and payment verification |
| GET /api/admin | Admin overview and management data |
| PUT /api/admin/orders/{id} | Admin fulfillment updates |
| POST /api/webhook | Signed payment events |

GET /api/session returns user and token. Send credentials with requests and X-CSRF-TOKEN on changes. POST /api/login uses URL-encoded username and password through Spring Security. Refresh the token after login and logout. Business endpoints use JSON. GET /api/catalog is public. GET /api/account loads the caller's addresses, cart, saved items and order history. GET /api/admin requires ADMIN. Catalog search, filters, sorting, pagination and dashboard calculations run in the browser.

## Razorpay sandbox
ShopEase accepts only a Razorpay Test Mode key pair. Keep RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Windows User environment variables. The frontend receives the public test key ID only. Never store the secret in source, a screenshot or a command history.

After building the JAR, run `.\Start-ShopEase.ps1` from the repository root in Windows PowerShell instead of starting a second backend. This launcher reads the current User variables even in a terminal opened before the keys changed. Restart after rotating keys. Keep the database environment as configured. Without the pair the store offers COD only.

1. Open the store, sign in as a customer, add a product and select a delivery address.
2. Select Razorpay Test, place the order and confirm the test amount. Use only the official sandbox. In Netbanking select a listed bank and choose Success or Failure on the mock bank page. For UPI when available use `success@razorpay` or `failure@razorpay`. Use only [Razorpay test cards](https://razorpay.com/docs/payments/payments/test-card-details/). Never scan a QR with a real banking app or enter real banking details.
3. Check My orders. Checkout signatures are verified on the server. Only captured payments matching the stored gateway order, INR and the exact amount confirm an online order. If the callback is lost, use Check payment status on the same order. Do not create another order. Enable automatic capture in the Test dashboard if payments remain authorized.
4. A failed attempt or a closed checkout leaves the unpaid order retryable. Explicit cancellation releases stock once. A late capture on a cancelled order is flagged REFUND_REQUIRED for manual review. COD is collected at delivery.
5. Admin Payments shows the latest payment attempt per order. The Razorpay date is the attempt creation time. For new COD orders the payment date is set at delivery. Older records without a date remain blank. Revenue counts paid orders only.

### Optional webhook delivery
Create a distinct webhook signing secret and set RAZORPAY_WEBHOOK_SECRET for the backend. In the Razorpay Test dashboard configure a reachable HTTPS endpoint ending in /api/webhook and subscribe to payment.captured and payment.failed. Use the identical webhook secret there. Do not reuse the API secret. Localhost alone cannot receive external events. The server checks the exact signed body and queries Razorpay before updating MySQL. Without a webhook, use the checkout callback or manual status check. See the [Checkout guide](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/) and [webhook validation guide](https://razorpay.com/docs/webhooks/validate-test/).

## Deployment boundaries
This is a local demo. Production requires separate infrastructure, a fresh schema, SPRING_PROFILES_ACTIVE=prod, external datasource variables, TLS, secure cookies and SHOP_ORIGIN for the exact frontend origin. Use a same-site HTTPS API and set window.SHOP_API before app.js to its base ending in /api/. Do not deploy the development seed, QA tooling, Python static server or dev account variables. Production deployment and payment settlement are not validated.

## Known limitations

- Catalog filtering and pagination currently load the full catalog into the browser.
- Demo inventory stays reserved until cancellation or fulfillment. Late payments can require manual refund review.
- A restart ends in-memory sessions. A public HTTPS test endpoint is needed for external webhook delivery.
- The order timeline derives progress from the current state. It does not preserve the timestamp of each transition.

## Future enhancements

- Add server-side catalog pagination, query indexes and load tests.
- Add reservation expiry, refund reconciliation and an order event log.
- Extend accessibility and browser coverage and automate verification with an isolated MySQL service in CI.
- Add admin MFA, authentication throttling and deployment monitoring.

## Developer

Developed by [@chetankamble267](https://github.com/chetankamble267). [ShopEase repository](https://github.com/chetankamble267/ShopEase).

Third-party resources have their own terms. See [asset sources and distribution notes](docs/ASSETS.md).
