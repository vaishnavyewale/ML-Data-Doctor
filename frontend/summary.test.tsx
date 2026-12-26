// @vitest-environment jsdom
import { test, expect } from "vitest";
import { render, fireEvent } from "@testing-library/react";
import { ImportOptions } from "./Library";
test("preserves previous import choices", () => {
  let options = {};
  const ui = render(
    <ImportOptions
      update={(x) => {
        options = x;
      }}
    />,
  );
  fireEvent.change(ui.getByLabelText("Encoding"), {
    target: { value: "cp1252" },
  });
  fireEvent.change(ui.getByLabelText(/Missing tokens/), {
    target: { value: "NA, ?" },
  });
  expect(options).toEqual({ encoding: "cp1252", missing: ["NA", "?"] });
});

import { number } from "./Experiments";
import { Explore } from "./Profile";
import type { Profile } from "./client";
test("uniform protected identifiers give no false warning", () => {
  const ui = render(
    <Explore
      p={
        {
          rows: 10,
          issues: [],
          columns: [
            {
              name: "employee_id",
              role: "identifier",
              formats: 1,
              repeated: 0,
              missing: 0,
              unique: 10,
              numeric: false,
              stats: {},
              bins: [],
            },
          ],
        } as unknown as Profile
      }
    />,
  );
  expect(ui.getByText(/same length/)).toBeTruthy();
  expect(ui.queryByText(/inconsistent lengths/)).toBeNull();
  expect(number(-0.000001)).toBe("0");
  expect(number(null)).toBe("Unavailable");
});

import { algorithmName, recommendedIndex } from "./Experiments";
import { driftShare } from "./Lab";
import { canMove, skippedReason } from "./Preparation";
test("recommendations only preselect eligible predictive models", () => {
  const rows = [
    { model: "dummy", strategy: "selected" },
    { model: "linear", strategy: "minimal" },
    { model: "linear", strategy: "selected" },
  ];
  expect(recommendedIndex(rows, "linear", "selected")).toBe("2");
  expect(recommendedIndex(rows, "dummy", "selected")).toBe("");
  expect(recommendedIndex(rows, null, "selected")).toBe("");
  expect(algorithmName("linear", "classification")).toBe("Logistic Regression");
  expect(algorithmName("linear", "regression")).toBe("Linear Regression");
  expect(algorithmName("dummy", "classification")).toContain(
    "Reference Baseline",
  );
  expect(driftShare(0.10059171597633136)).toBe("10.06%");
});
test("plan moves respect dependencies and protected targets", () => {
  const p = {
    duplicates: 1,
    duplicatesExcluded: 2,
    columns: [
      { name: "x", role: "feature", missing: 1, numeric: false, unique: 3 },
      { name: "y", role: "target", missing: 0, numeric: true, unique: 2 },
    ],
  } as unknown as Profile;
  const steps = [
    { action: "deduplicate", column: null },
    { action: "mode", column: "x" },
    { action: "onehot", column: "x" },
  ];
  expect(canMove(p, steps, 1, -1)).toBe(false);
  expect(canMove(p, steps, 2, -1)).toBe(false);
  expect(skippedReason(p, steps[0])).toContain("before splitting");
  expect(skippedReason(p, { action: "mean", column: "y" })).toContain("target");
});
