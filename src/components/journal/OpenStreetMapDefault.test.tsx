import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getGoogleMapsApiKey } from "@/lib/maps/googleMaps";
import { journalEntryHref } from "@/lib/journal/entryNavigation";
import EntryMiniMap from "./EntryMiniMap";
import JournalEntriesMap from "./JournalEntriesMap";

const google = vi.hoisted(() => ({ render: vi.fn() }));
vi.mock("./GoogleMapsShell", async importOriginal => {
  const original = await importOriginal<typeof import("./GoogleMapsShell")>();
  return { ...original, default: () => { google.render(); return null; } };
});

afterEach(() => { cleanup(); vi.unstubAllEnvs(); google.render.mockClear(); });

describe("OpenStreetMap default", () => {
  it("does not activate a configured Google key without explicit opt-in", () => {
    vi.stubEnv("VITE_GOOGLE_MAPS_API_KEY", "old-key");
    vi.stubEnv("VITE_MAP_PROVIDER", "openstreetmap");
    expect(getGoogleMapsApiKey()).toBeNull();
    vi.stubEnv("VITE_MAP_PROVIDER", undefined);
    expect(getGoogleMapsApiKey()).toBeNull();
    render(<EntryMiniMap lat={10} lng={20} />);
    expect(screen.getByTitle("Map")).toHaveAttribute("src", expect.stringContaining("openstreetmap.org"));
    expect(google.render).not.toHaveBeenCalled();
    vi.stubEnv("VITE_MAP_PROVIDER", "google");
    expect(getGoogleMapsApiKey()).toBe("old-key");
  });

  it("selects a saved journal location and opens its existing entry", () => {
    vi.stubEnv("VITE_MAP_PROVIDER", "openstreetmap");
    vi.stubEnv("VITE_GOOGLE_MAPS_API_KEY", "old-key");
    const markers = [
      { id: "a", lat: 10, lng: 20, entry_kind: null, location_name: "First place" },
      { id: "b", lat: 11, lng: 21, entry_kind: null, location_name: "Second place" },
    ];
    function Location() { return <output data-testid="route">{useLocation().pathname}</output>; }
    render(<MemoryRouter><JournalEntriesMap markers={markers} worldView /><Location /></MemoryRouter>);
    const iframe = screen.getByTitle("Map of journal entry locations");
    expect(iframe).toHaveAttribute("src", expect.stringContaining("openstreetmap.org"));
    fireEvent.change(screen.getByRole("combobox", { name: "Journal map location" }), { target: { value: "b" } });
    expect(new URL(iframe.getAttribute("src")!).searchParams.get("marker")).toBe("11,21");
    fireEvent.click(screen.getByRole("button", { name: "Open entry" }));
    expect(screen.getByTestId("route")).toHaveTextContent(journalEntryHref("b", null));
    expect(google.render).not.toHaveBeenCalled();
  });
});
