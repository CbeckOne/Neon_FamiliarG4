const { createApp } = require("./app");

const PORT = Number(process.env.PORT) || 3000;

async function start() {
  const app = await createApp();
  app.listen(PORT, () => {
    console.log(`Neon Familiar Console is online at http://localhost:${PORT}`);
  });
}

start().catch((error) => {
  console.error("Failed to start Neon Familiar Console:");
  console.error(error);
  process.exitCode = 1;
});
