import type { RequestHandler } from "express";
import swaggerUi from "swagger-ui-express";
import { openApiDocument } from "../lib/openapi.ts";

// GET /openapi.json and GET /docs (both public). The docs page is served at
// exactly /api/v1/docs with absolute asset links. swagger-ui-express's own
// page uses relative links ("./swagger-ui.css"), which only work at
// /api/v1/docs/ with a trailing slash; its static middleware redirects to
// add the slash, and Next.js (the web app's /api proxy) redirects to remove
// it, so the two would loop. The assets and the init script still come from
// swagger-ui-express (docsAssets), mounted under /api/v1/docs/.

export const DOCS_PATH = "/api/v1/docs";

const DOCS_PAGE = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>StrideCheck API</title>
  <link rel="stylesheet" href="${DOCS_PATH}/swagger-ui.css">
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="${DOCS_PATH}/swagger-ui-bundle.js"></script>
  <script src="${DOCS_PATH}/swagger-ui-standalone-preset.js"></script>
  <script src="${DOCS_PATH}/swagger-ui-init.js"></script>
</body>
</html>
`;

export const openApiJson: RequestHandler = (_req, res) => {
  res.json(openApiDocument());
};

export const docsPage: RequestHandler = (_req, res) => {
  res.type("html").send(DOCS_PAGE);
};

// swagger-ui-dist's files plus swagger-ui-init.js, which embeds the document.
// No validator badge: Swagger UI would otherwise send the document to an
// external validation service.
export const docsAssets = swaggerUi.serveFiles(openApiDocument(), {
  swaggerOptions: { validatorUrl: null },
});
