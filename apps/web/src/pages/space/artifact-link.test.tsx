// @vitest-environment jsdom
import { act } from "react";
import type { Root } from "react-dom/client";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  navigation: undefined as { current: { id: string }; spaces: Array<{ id: string }> } | undefined,
  selectSpace: vi.fn(() => true),
}));
vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: state.navigation, isError: false }),
}));
vi.mock("../../lib/query/query", () => ({
  useSpaceQueries: () => ({ spaces: { list: { queryOptions: () => ({}) } } }),
}));
vi.mock("../../lib/query/rpc", () => ({ selectSpace: state.selectSpace }));
vi.mock("../../components/PageLoading", () => ({ PageLoading: () => <p>Loading</p> }));

import { ArtifactLinkSpace } from "./artifact-link";

let container: HTMLDivElement;
let root: Root;

function Search() {
  return <span data-testid="search">{useLocation().search}</span>;
}

async function open(url: string) {
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route
            path="/app/artifacts/:artifactId"
            element={
              <ArtifactLinkSpace>
                <p>File</p>
                <Search />
              </ArtifactLinkSpace>
            }
          />
        </Routes>
      </MemoryRouter>,
    );
  });
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  state.selectSpace.mockClear();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

it("switches a member to the Space the link names", async () => {
  state.navigation = { current: { id: "space-a" }, spaces: [{ id: "space-a" }, { id: "space-b" }] };
  await open("/app/artifacts/file-1?space=space-b");
  expect(state.selectSpace).toHaveBeenCalledWith("space-b");
  expect(container.textContent).toContain("Loading");
});

it("never switches someone outside the Space, who stays where they are", async () => {
  state.navigation = { current: { id: "space-a" }, spaces: [{ id: "space-a" }] };
  await open("/app/artifacts/file-1?space=space-other");
  expect(state.selectSpace).not.toHaveBeenCalled();
  expect(container.textContent).toContain("File");
  expect(container.querySelector('[data-testid="search"]')?.textContent).toBe("");
});
