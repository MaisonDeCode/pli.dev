// @vitest-environment jsdom
// Saved comes before the people in the title row, as in Documents.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";
import { PeopleBar } from "../src/collab";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("the title row's people", () => {
  it("shows the sync state first, then who is here", () => {
    const sync = { status: "synced", unsynced: 0, version: 0, lastResync: null, subscribe: () => () => {} };
    const other = { client: "c2", user: { id: "u2", name: "Ben Okafor" }, state: { lastActive: Date.now() } };
    const host = document.createElement("div");
    const root = createRoot(host);
    act(() => root.render(<PeopleBar collab={{ sync, peers: [other], you: { id: "u1", name: "Ana" }, comments: null } as never} room={{} as never} />));
    expect([...host.children].map((c) => c.classList[0])).toEqual(["pli-sync", "pli-presence"]);
    act(() => root.unmount());
  });
});
