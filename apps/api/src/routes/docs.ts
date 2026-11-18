import { Router } from "express";
import { docsAssets, docsPage, openApiJson } from "../controllers/docs.ts";
import { noQuery } from "../middleware/no-query.ts";

// Mounted at /api/v1. Public. The page route comes before the assets, so
// /api/v1/docs is answered directly and never redirected. The assets need no
// query string, so noQuery applies to them too.
export function docsRouter(): Router {
  const router = Router();
  router.get("/openapi.json", noQuery, openApiJson);
  router.get("/docs", noQuery, docsPage);
  router.use("/docs", noQuery, ...docsAssets);
  return router;
}
