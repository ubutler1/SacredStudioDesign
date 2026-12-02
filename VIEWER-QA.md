# Artwork enlargement QA — December 1, 2026

Scope: gallery, individual artwork pages, and the route from a painting to an inquiry. Production baseline: `f1be077`. The changes described here are prepared for review.

## Reproduced on the published site

All nine gallery photographs decoded and displayed the correct titles. On the individual Skyline State of Mind page, the painting itself had no action. The separate enlargement link navigated to the gallery and displayed fewer pixels: 499 × 730 on the artwork page versus 486 × 711 in the dialog at a 1363 × 936 desktop viewport. There was no control to inspect the photograph at its published resolution. In the production build rendered at 390 × 844, the gallery dialog displayed the portrait at only 242 × 354.

## Review build

The artwork image opens an in-page viewer. Gallery thumbnails still open the collector details; selecting the painting there opens the same viewer. It starts with the entire composition visible. **Zoom in** displays the existing web photograph at its native dimensions; swipe, scroll or use the keyboard to explore. **Fit painting** restores the complete composition. Closing returns focus to the control that opened the view. An interrupted image load shows a retry action. An individual artwork page also supports inline enlargement without JavaScript.

| Area | Verification |
| --- | --- |
| Paintings and controls | Opened all nine gallery entries, checked each title and source against its card, switched from full composition to native dimensions, and returned to each card. Opened all nine individual pages by keyboard and checked focus on return. |
| Responsive layouts | Tested Chromium at desktop and at 320 × 568, 390 × 844, 844 × 390 and 768 × 900. Also checked keyboard zoom at 768 × 1024. At 390 × 844, Skyline fit at **390 × 570** and zoomed to **1094 × 1600**. The landscape painting reached **1600 × 1058**. The close control stayed in the viewport. |
| Accessibility and recovery | Keyboard activation, panning, Escape, fit/reset, focus return, and filtered previous/next wraparound. With scripts disabled, nine thumbnails remained links and the native disclosure displayed the original pixels. With a deliberately missing preview image, Retry restored both the enlarged image and the gallery overview when the file became available. |
| Published site | All 17 sitemap pages returned HTTP 200 with their expected canonicals. The nine public WebP files matched the approved repository files byte for byte. Home → Collect → Next Door to Everything → inquiry selected the original-painting topic and prefilled the correct work. No live form was submitted. |
| Automated checks | Passed the site, search, artwork, technical SEO, Cloudflare/collector, privacy and Pinterest suites, including 487 local resource-link checks and 96 inquiry/storage/retry scenarios. |

Responsive browser viewports were tested; physical iOS Safari, Android Chrome and independent screen-reader sessions were not. After release, repeat the artwork and gallery flows on the public URL and check touch interaction on a physical device.
