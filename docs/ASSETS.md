# ShopEase asset register

## Current catalog

The December 25, 2026 publication revision uses new SVG artwork drawn in code for this project with AI assistance. Shapes, paths, gradients and transforms describe six product types in five colors. Each has a second view. The drawings use category and color names from the demo catalog. No previous image bytes, traced paths, external fonts, scripts or linked raster images are required.

| Files | Contents |
| --- | --- |
| `frontend/img/1.svg` through `30.svg` and b variants | 60 vector illustrations at the existing database keys |
| `frontend/media/sound.svg`, `carry.svg`, `time.svg` | Headphones, daypack and watch banners |
| `frontend/media/unavailable.svg` | New geometric placeholder |
| `docs/preview/*.jpg` | Chrome captures of the updated storefront and dashboard on isolated demo accounts. Figures reflect simulated COD orders. |

These illustrations represent fictional merchandise. No separate open-source license has been granted for the application or its new artwork.

## Third-party dependencies

| Files | Source and terms |
| --- | --- |
| `frontend/vendor/bootstrap.min.css` | Bootstrap 5.3.3, [MIT notice](../frontend/vendor/bootstrap-license.txt). Retain the CSS header and license with copies. |
| `frontend/vendor/icons.css` and `fonts/bootstrap-icons.woff2` | Bootstrap Icons, [MIT notice](../frontend/vendor/icons-license.txt). Keep the font, stylesheet and attribution together. |
| `backend/mvnw` and `backend/mvnw.cmd` | Apache Maven Wrapper 3.3.4 scripts. Preserve their headers, [Apache License 2.0](Apache-2.0.txt) and [NOTICE](Maven-Wrapper-NOTICE.txt) from the [upstream release](https://github.com/apache/maven-wrapper/blob/maven-wrapper-3.3.4/NOTICE). |

Razorpay Checkout is loaded from its provider at runtime.

## Excluded and historical artwork

The previous local catalog described 60 generated JPEGs but lacked per-file creation records. The original banner records referenced Unsplash photos [sound](https://images.unsplash.com/photo-1505740420928-5e560c06d30e), [time](https://images.unsplash.com/photo-1523275335684-37898b6baf30) and [carry](https://images.unsplash.com/photo-1553062407-98eeb64c6a62). Their original acquisition records were unavailable. Those JPEGs are excluded from Git and unused. The previous fallback was also replaced.

The legacy checkpoint contained 60 older SVGs without verified permission records. Their blobs are excluded from the new root commit. Before any public release, verify that the host cannot serve those objects through earlier commit URLs or other references.
