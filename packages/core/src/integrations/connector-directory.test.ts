import { describe, expect, it } from "vitest";
import { directoryCategories } from "./connector-directory.js";

describe("directoryCategories", () => {
  it("maps a source's own categories to ours and ignores ones it cannot place", () => {
    expect(directoryCategories(["financial", "Machine Learning", "unheard-of"], "")).toEqual([
      "finance",
      "ai",
    ]);
  });

  it("reads the words of the name and description when the source gives no category", () => {
    expect(
      directoryCategories([], "Inbox Helper: search your email and reply to email threads"),
    ).toEqual(["communication", "web"]);
  });
});
