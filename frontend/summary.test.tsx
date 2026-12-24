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
