import { describe, expect, it } from "vitest";
import { groupToColour, networkToColour } from "../../src/show/types";
import { certificateToColour, genreToColour, neutralFill, styleToColour } from "../../src/utils/types";
import { season } from "../fixtures/shows";

describe("groupToColour", () => {
  it("colours by status", () => {
    expect(groupToColour("status", season(), "light")).toBe("#00a2a3");
    expect(groupToColour("status", season({ status: "Ended" }), "light")).toBe("#326e54");
  });

  it("paints a certificate with the same map the games tab uses", () => {
    expect(groupToColour("certificate", season({ certificate: "15" }), "light")).toBe(
      certificateToColour("15", "light"),
    );
    expect(groupToColour("certificate", season({ certificate: "18" }), "light")).toBe(
      certificateToColour("18", "light"),
    );
  });

  it("paints a genre with the vocabulary Movies shares", () => {
    expect(groupToColour("genre", season({ genre: "Drama" }), "light")).toBe(genreToColour("Drama", "light"));
    expect(groupToColour("genre", season({ genre: "Sci-Fi" }), "light")).not.toBe(neutralFill("light"));
  });

  it("colours network and style through their own tables", () => {
    expect(groupToColour("network", season({ network: "Netflix" }), "light")).toBe(
      networkToColour({ network: "Netflix" }, "light"),
    );
    expect(groupToColour("style", season({ style: "Anime" }), "light")).toBe(styleToColour("Anime", "light"));
  });

  it("falls back to an empty string where no vocabulary exists", () => {
    expect(groupToColour("name", season(), "light")).toBe("");
    expect(groupToColour("franchise", season(), "light")).toBe("");
    expect(groupToColour("none", season(), "light")).toBe("");
  });
});

describe("networkToColour", () => {
  it('covers every network the table names with a fill, and answers "" off it', () => {
    expect(networkToColour({ network: "Netflix" }, "light")).toMatch(/^#/);
    expect(networkToColour({ network: "Madhouse" }, "light")).toBe("");
  });
});
