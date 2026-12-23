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
