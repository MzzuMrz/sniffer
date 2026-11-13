import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";

afterEach(() => cleanup());

/* jsdom has no layout: scrolling is a no-op so the app can call it. */
Element.prototype.scrollIntoView = function scrollIntoView() {};
