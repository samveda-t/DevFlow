import { app } from "./app.js";
import { getConfig } from "./config/env.js";

const port = getConfig().apiPort;

app.listen(port, () => {
  console.info(`DevFlow API listening on http://localhost:${port}`);
});
