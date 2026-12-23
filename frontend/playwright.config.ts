import { defineConfig } from "@playwright/test";
export default defineConfig({
  use: { baseURL: "http://127.0.0.1:8123" },
  webServer: {
    cwd: "..",
    command:
      (process.platform === "win32"
        ? ".venv\\Scripts\\python.exe"
        : ".venv/bin/python") +
      " -m uvicorn ml_data_doctor.api:app --app-dir src --port 8123 --no-access-log",
    url: "http://127.0.0.1:8123/api/info",
    timeout: 90000,
  },
});
