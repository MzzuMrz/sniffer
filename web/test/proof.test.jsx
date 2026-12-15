import { afterEach, describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import App from "../src/App.jsx";

afterEach(() => history.replaceState(null, "", "/"));

describe("recorded proof", () => {
  it("opens the proof section directly without entering a case, and distinguishes its sources", () => {
    history.replaceState(null, "", "/#proof");
    render(<App />);
    const section = screen.getByRole("region", { name: "See what the code reads." });
    expect(document.getElementById("app-main")).toBeNull();
    expect(screen.getByRole("link", { name: /watch the 28-second proof reel/ }).getAttribute("href")).toBe("#proof");
    expect(within(section).getByText(/This hosted build is an interactive fictional demo/)).toBeTruthy();
    expect(within(section).getByText(/Four independent markets; no shared deployer is claimed/)).toBeTruthy();
    /* The fictional example case and its PDF are gone from the package. */
    expect(section.querySelector('a[href*="demo-case"]')).toBeNull();
    expect(within(section).queryByRole("link", { name: /example PDF/i })).toBeNull();
    expect(within(section).getByRole("link", { name: "Market replay PDF" }).getAttribute("href")).toBe("proof/markets-replay.pdf");
    const video = within(section).getByLabelText("Sniffer: 28-second proof reel of historical runs");
    expect(video.autoplay).toBe(false);
    expect(video.preload).toBe("none");
    expect(video.querySelector("track").kind).toBe("captions");
  });

  it.each(["/launchpads", "/launchpads/"])("the mock study at %s points to the recorded evidence on the home page", path => {
    history.replaceState(null, "", path);
    render(<App />);
    expect(screen.getByText("This static preview has no study API.")).toBeTruthy();
    const target = new URL(screen.getByRole("link", { name: /See the real historical run/ }).href);
    expect(target.pathname).toBe("/");
    expect(target.hash).toBe("#proof");
    expect(document.querySelector(".study-hero-n")).toBeNull();
    expect(screen.queryByText(/study runs on the live site/)).toBeNull();
  });
});
