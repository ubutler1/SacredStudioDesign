# Technical SEO review: November 27, 2026

Status: **IN REVIEW; not published.** Based on current `main` at `b2441922075d27c6eda087ef6d4c4146aca56aad`, in `feature/technical-seo-20261127`. The older PR #2 and Netlify handoff are historical. The current website uses Cloudflare Workers with static assets.

## Verified baseline

- Live Home and Gallery return 200 with the expected HTTPS canonical URLs. Their `.html` aliases redirect to the clean URLs. An unknown path returned a real 404. The public robots file allows crawling and advertises the accessible XML sitemap.
- Search Console's domain property showed **13 indexed URLs** and **10 excluded URLs** when inspected. The report was labelled “Last update: 11/22/26”; these are observed report values, not live indexing counts.
- Five exclusions were alternate URLs with redirects: HTTP, www, `/index.html`, and `/studio-updates.html`. These should continue redirecting; do not try to index these alternate addresses.
- Three artwork URLs were discovered but not yet crawled: Black Boy Magic, He Lives in Color and She Lives in Color. Studio Updates and the CV PDF were crawled but not indexed. No blanket crawl block was observed.
- The submitted sitemap showed **Success**, **17 discovered pages**, and a last read of November 23. It was already working before this change.

## Prepared changes

- More descriptive Gallery, About, Collect, Commissions, Contact and Studio Updates titles, with matching search and social metadata. Artwork descriptions identify the approved title, artist, year, medium and physical dimensions. Approved descriptive body copy is retained.
- One build step normalizes local page links to the existing canonical URLs, including nested artwork navigation and inquiry query parameters. Interactive gallery links and the Pinterest privacy link use the same direct destinations.
- Structured data connects WebSite, Person and WebPage identities consistently. About is a ProfilePage, Contact a ContactPage, and Gallery a CollectionPage with a nine-work ItemList. Each artwork has verified creation year and dimensions, a linked artist identity, and a BreadcrumbList matching its visible, accessible breadcrumb.
- The build generates the sitemap from the public-page list and approved catalog: **17 page URLs and 18 image references**, including gallery and individual artwork images. Confirmations and the 404 page are excluded. No invented modification dates, sales offers or ratings are added.
- Verified intrinsic dimensions are present in both static and interactive gallery images. Original image bytes, square previews, complete painting views, existing prices and approved stylesheet are preserved.
- The CV PDF points to About through an HTTP canonical header, reflecting the professional record already readable there.
- A branded, noindex 404 page offers Gallery, Home and Contact links. Both Cloudflare configurations select the documented `404-page` behavior, which serves missing pages with an HTTP 404 status.
- Crawler access policies and artwork copying deterrents are retained. Forms still POST to the native `/inquiry` endpoint; checkout remains closed.

## Validation completed

Passed `tests/site.cjs`, `tests/search.cjs`, `tests/privacy.cjs`, `tests/pinterest.cjs`, `tests/artwork.cjs`, `tests/cloudflare.mjs` and `tests/technical-seo.cjs`. These cover source and build output, all nine image byte comparisons, protected routes, 96 inquiry/security/storage/retry scenarios using SQLite, 478 direct resource links, unique metadata, sitemap membership, image references, schema relationships, query parameters and section anchors. XML was independently parsed; the stylesheet was compared byte for byte. No live inquiry emails were sent.

Browser checks: inspected the current live mobile gallery; inspected the built Home, Gallery, individual artwork, Contact and 404 pages. Exercised original-only filtering, full artwork display, next-painting navigation and artwork-specific inquiry prefilling. Gallery dimensions and direct link values were confirmed in the rendered DOM. The edited site was inspected on desktop; its mobile rendering has not been independently retested.

**Verification limit:** the static preview does not implement Cloudflare's extensionless routing. Attempting the official local Cloudflare simulator failed with `uv_interface_addresses returned Unknown system error 1`. Built-page browser checks therefore used their `.html` file paths. Canonical routing, missing-path 404 delivery and the CV HTTP header still require Cloudflare preview or production verification. No speed score, Core Web Vitals improvement, rich-result validation or new Google indexing is claimed.

## Release checklist

1. Obtain the separate production approval required by the project instructions; do not merge or deploy automatically.
2. After the approved Cloudflare release, verify the live canonical routes, redirects, contact page, sitemap image entries, CV header and a genuinely missing URL's 404 status.
3. Use Search Console URL Inspection on the three pending artwork pages and Studio Updates; request indexing only after live checks pass. Keep expected redirects out of indexation requests. Recheck the existing sitemap submission rather than treating its previous Success as a new submission.
4. Measure actual indexing, impressions, clicks and inquiries over time. No ranking, follower or AI-citation outcome is guaranteed.

Official references checked for this review:

- https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls
- https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap
- https://developers.google.com/search/docs/crawling-indexing/sitemaps/image-sitemaps
- https://developers.google.com/search/docs/appearance/structured-data/breadcrumb
- https://developers.google.com/search/docs/appearance/ai-features
- https://developers.cloudflare.com/workers/static-assets/routing/advanced/html-handling/
- https://developers.cloudflare.com/workers/static-assets/routing/static-site-generation/

---

# Historical search and link preview release

Prepared November 4, 2026 after the privacy/mobile release in PR #6.

Every page has one canonical URL on the studio domain and a complete Open Graph and large-image card description. Home and Gallery have more descriptive search titles. The seven indexable pages appear in sitemap.xml, announced by robots.txt. The inquiry confirmation stays noindex and outside the sitemap. Home includes WebSite and Person structured data limited to the public artist name, visual-artist role and approved social profiles.

The 1200 × 630 JPEG uses the original approved logo, complete Skyline State of Mind photograph, approved headline and existing studio colors. No artwork is cropped or regenerated. The editable SVG and optional Pillow rendering script are source files, excluded from hosting output. All page body content, CSS, catalog, artwork bytes, scripts and native form behavior remain unchanged in this release.

Validation: existing site, privacy and Pinterest checks; tests/search.cjs; byte comparison of body content and all original assets; direct visual review of the exported card. The build now includes 28 selected public files. Production checks must confirm all page tags, the actual image response, sitemap, robots and confirmation noindex after deployment. A platform's cached preview and search indexing may update later; these changes do not guarantee rankings or immediate recrawling. Artwork query links continue to use the Gallery's shared preview.

Primary references:

- https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls
- https://developers.google.com/search/docs/crawling-indexing/sitemaps/overview
- https://ogp.me/
