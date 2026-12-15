import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AddressBook, T, Wallet } from "../src/components/Addr.jsx";
import { AddressTooltip } from "../src/components/AddressTooltip.jsx";

const short = "3GaJ…fceV";
const full = "3GaJAbf9WtCE4GQAPPfsdFMMfZ8HpZ6us5ZMnK2ZfceV";

describe("address tooltips", () => {
  it("shows the whole address on hover without changing the visible abbreviation", async () => {
    render(<AddressBook.Provider value={{ [short]: full }}><p><T>{`${short} sent funds.`}</T></p></AddressBook.Provider>);
    const wallet = screen.getByRole("button");
    expect(screen.queryByRole("tooltip")).toBeNull();
    fireEvent.mouseEnter(wallet);
    const tooltip = screen.getByRole("tooltip");
    expect(tooltip.querySelector("code").textContent).toBe(full);
    expect(wallet.textContent).toBe(short);
    expect(wallet.getAttribute("aria-describedby")).toBe(tooltip.id);
    expect(tooltip.parentElement).toBe(document.body);
    fireEvent.mouseLeave(wallet);
    fireEvent.mouseEnter(tooltip);
    await new Promise(resolve => setTimeout(resolve, 150));
    expect(screen.getByRole("tooltip")).toBe(tooltip);
    fireEvent.mouseLeave(tooltip);
    await waitFor(() => expect(screen.queryByRole("tooltip")).toBeNull());
  });

  it("opens on keyboard focus, dismisses with Escape and preserves copying", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const previous = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    try {
      render(<Wallet short={short} full={full} />);
      const wallet = screen.getByRole("button");
      fireEvent.focus(wallet);
      expect(screen.getByRole("tooltip").textContent).toContain(full);
      fireEvent.keyDown(wallet, { key: "Enter" });
      await waitFor(() => expect(writeText).toHaveBeenCalledWith(full));
      fireEvent.keyDown(wallet, { key: "Escape" });
      expect(screen.queryByRole("tooltip")).toBeNull();
      expect(wallet.hasAttribute("aria-describedby")).toBe(false);
      fireEvent.blur(wallet);
      fireEvent.focus(wallet);
      expect(screen.getByRole("tooltip")).toBeTruthy();
      fireEvent.blur(wallet);
      expect(screen.queryByRole("tooltip")).toBeNull();
    } finally {
      if (previous) Object.defineProperty(navigator, "clipboard", previous);
      else delete navigator.clipboard;
    }
  });

  it("stays within the viewport and follows its trigger when a panel scrolls", () => {
    render(<AddressTooltip address={full}><button>{short}</button></AddressTooltip>);
    const wallet = screen.getByRole("button");
    vi.spyOn(wallet, "getBoundingClientRect").mockReturnValue({ left: window.innerWidth - 20, top: window.innerHeight - 30, bottom: window.innerHeight - 10 });
    fireEvent.mouseEnter(wallet);
    const tooltip = screen.getByRole("tooltip");
    vi.spyOn(tooltip, "getBoundingClientRect").mockReturnValue({ width: 400, height: 70 });
    fireEvent.scroll(window);
    expect(tooltip.style.left).toBe(`${window.innerWidth - 408}px`);
    expect(tooltip.style.top).toBe(`${window.innerHeight - 108}px`);
    wallet.getBoundingClientRect.mockReturnValue({ left: 20, top: window.innerHeight + 100, bottom: window.innerHeight + 120 });
    fireEvent.resize(window);
    expect(tooltip.style.top).toBe(`${window.innerHeight - 78}px`);
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("does not invent a full address for an unknown or ambiguous abbreviation", () => {
    render(<AddressBook.Provider value={{ [short]: null }}><T>{short}</T></AddressBook.Provider>);
    expect(screen.queryByRole("button")).toBeNull();
    fireEvent.mouseEnter(screen.getByText(short));
    expect(screen.queryByRole("tooltip")).toBeNull();
  });
});
