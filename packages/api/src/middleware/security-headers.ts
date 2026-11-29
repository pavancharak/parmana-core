import type { NextFunction, Request, Response } from "express";

/**
 * Standard security headers for every response.
 *
 * These protect browsers and intermediaries from common attacks on API
 * responses: MIME sniffing, clickjacking, referrer leaks, and downgrade
 * to plain HTTP once a browser has seen the site over HTTPS.
 *
 * The strict Content-Security-Policy suits JSON responses. The two HTML
 * reference pages (/documentation and /reference) load their own scripts
 * and styles, so they get the header-only set without that policy.
 */

const HTML_PAGE_PREFIXES = ["/documentation", "/reference"];

const BASE_HEADERS: ReadonlyArray<readonly [string, string]> = [
  ["X-Content-Type-Options", "nosniff"],
  ["X-Frame-Options", "DENY"],
  ["Referrer-Policy", "no-referrer"],
  ["Strict-Transport-Security", "max-age=31536000; includeSubDomains"],
];

const JSON_CSP = "default-src 'none'; frame-ancestors 'none'";

export function createSecurityHeadersMiddleware() {
  return (req: Request, res: Response, next: NextFunction): void => {
    for (const [name, value] of BASE_HEADERS) {
      res.setHeader(name, value);
    }

    const isHtmlPage = HTML_PAGE_PREFIXES.some(
      (prefix) => req.path === prefix || req.path.startsWith(`${prefix}/`),
    );
    if (!isHtmlPage) {
      res.setHeader("Content-Security-Policy", JSON_CSP);
    }

    next();
  };
}
