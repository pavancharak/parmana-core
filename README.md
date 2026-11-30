# Parmana Blog

A small static blog for Parmana, modelled on the layout of community blogs: a listing page, one page per post, light and dark themes, and a layout that works at phone width.

## Files

- `index.html`: the listing page.
- `posts/*.html`: one page per post. Add new posts here and link them from `index.html`.
- `styles.css`: shared styles. Colours are tokens on `:root`, with dark-mode overrides.

## Publishing

The pages are plain HTML with relative links, so they can be served from any static host, or from GitHub Pages at `/parmana-core/blog/`.

To add a post: copy an existing file in `posts/`, update the title, description and body, then add a card to `index.html`.
