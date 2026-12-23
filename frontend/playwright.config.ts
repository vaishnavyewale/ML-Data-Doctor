import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { defineConfig } from "@playwright/test";
export default defineConfig({
  testMatch: "**/*.spec.ts",
  workers: 1,
  outputDir: join(tmpdir(), "doctor-tests-" + randomUUID()),
  timeout: 60000,
  use: { baseURL: "http://127.0.0.1:8123" },
  webServer: {
    cwd: "..",
    env: {
      DOCTOR_HOME: join(tmpdir(), "doctor-" + randomUUID()),
      DOCTOR_REQUIRE_LOGIN: "0",
      DOCTOR_REGISTRATION: "1",
      DOCTOR_MODEL: "",
      DOCTOR_DATABASE: "",
      DOCTOR_REDIS: "",
      DOCTOR_BUCKET: "",
    },
    command:
      (process.platform === "win32"
        ? '"' + join(homedir(), ".venvs", "ml-data-doctor", "Scripts", "python.exe") + '"'
        : ".venv/bin/python") +
      " -m uvicorn ml_data_doctor.api:app --app-dir src --port 8123 --no-access-log",
    url: "http://127.0.0.1:8123/api/info",
    timeout: 90000,
  },
});
