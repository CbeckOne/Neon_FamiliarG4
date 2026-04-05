const express = require("express");

function createToolsRoutes({ defaults }) {
  const router = express.Router();

  router.get("/", (_req, res) => {
    res.json(defaults.toolTemplates);
  });

  return router;
}

module.exports = createToolsRoutes;
