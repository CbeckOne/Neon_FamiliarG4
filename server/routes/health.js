const express = require("express");

function createHealthRoutes() {
  const router = express.Router();

  router.get("/", (_req, res) => {
    res.json({
      ok: true,
      backend: "online",
      timestamp: new Date().toISOString()
    });
  });

  return router;
}

module.exports = createHealthRoutes;
