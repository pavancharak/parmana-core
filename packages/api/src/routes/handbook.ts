import { Router } from "express";

/**
 * The public handbook PDF. A download needs no identity and no email address: the PDF is a
 * public document, and nothing about the visitor is recorded. The routes keep their names
 * because existing links use them. GET redirects to the PDF; POST returns its URL.
 */
const PDF_URL = "https://parmana-api-real.vercel.app/parmana-handbook.pdf";

/**
 * GET and POST /handbook/download-leads, kept for existing links. They record nothing.
 */
export function createHandbookRouter(): Router {
  const router = Router();

  router.get("/download-leads", (_req, res) => {
    res.redirect(302, PDF_URL);
  });

  router.post("/download-leads", (_req, res) => {
    res.status(201).json({ downloadUrl: PDF_URL });
  });

  return router;
}
