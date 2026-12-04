# Vendored Mermaid

- Package: `mermaid@10.9.1` (npm), MIT licence (see the package `LICENSE`).
- File: `mermaid.min.js`, the `dist/mermaid.min.js` from that package.
- SHA-256: `61b335a46df05a7ce1c98378f60e5f3e77a7fb608a1056997e8a649304a936d6`
- Used by `docs/developer-portal/tools/build-portal.mjs`, which copies it to `vendor/mermaid/` in the portal output. The portal loads it only on pages that contain a diagram.

To upgrade: download the new release from npm, check its licence, replace the file, update the version and hash above, and rebuild the portal with `npm run docs:portal`.
