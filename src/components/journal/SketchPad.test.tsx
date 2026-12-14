import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadSketchDraft, saveSketchDraft, sketchDraftStorageKey } from "@/lib/journal/sketchDraft";
import SketchPad from "./SketchPad";
import { decodeNotebookPng } from "@/lib/journal/sketchNotebook";

const canvasContext = {
  fillStyle: "",
  strokeStyle: "",
  arc: vi.fn(),
  beginPath: vi.fn(),
  clearRect: vi.fn(),
  drawImage: vi.fn(),
  fill: vi.fn(),
  fillRect: vi.fn(),
  fillText: vi.fn(),
  scale: vi.fn(),
  lineTo: vi.fn(),
  moveTo: vi.fn(),
  quadraticCurveTo: vi.fn(),
  restore: vi.fn(),
  save: vi.fn(),
  setTransform: vi.fn(),
  stroke: vi.fn(),
} as unknown as CanvasRenderingContext2D;

const rect = {
  bottom: 500,
  height: 500,
  left: 0,
  right: 800,
  top: 0,
  width: 800,
  x: 0,
  y: 0,
  toJSON: () => ({}),
} as DOMRect;

function setPrefersDark(matches: boolean) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

function openNotepadMenu() {
  const trigger = screen.getByRole("button", { name: "Notepad menu" });
  if (trigger.getAttribute("aria-expanded") !== "true") fireEvent.click(trigger);
}

function notepadAction(name: string) {
  openNotepadMenu();
  return screen.getByRole("button", { name });
}

describe("SketchPad", () => {
  beforeEach(() => {
    setPrefersDark(false);
    window.localStorage.clear();
    Object.assign(canvasContext, { fillStyle: "", strokeStyle: "" });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(canvasContext);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(rect);
    Object.defineProperty(HTMLElement.prototype, "setPointerCapture", {
      configurable: true,
      value: vi.fn(),
    });
    Object.defineProperty(HTMLElement.prototype, "releasePointerCapture", {
      configurable: true,
      value: vi.fn(),
    });
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      callback(0);
      return 1;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(function mockToBlob(
      this: HTMLCanvasElement,
      callback: BlobCallback,
    ) {
      const png = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADUlEQVR4nGP4/5/hPwAH/QL+ppTFtAAAAABJRU5ErkJggg=="), (character) => character.charCodeAt(0));
      callback(new Blob([png], { type: "image/png" }));
    });
  });

  afterEach(() => {
    cleanup();
    window.localStorage.removeItem("yourbible:sketch-draft:pad-test");
    vi.restoreAllMocks();
  });

  it("opens yellow paper with black fine tip at the second thickness", () => {
    render(<SketchPad open onClose={vi.fn()} onSave={vi.fn()} />);
    expect(canvasContext.fillStyle).toBe("#fff9c4");
    fireEvent.click(screen.getByRole("button", { name: "Show markup tools" }));
    expect(screen.getByRole("button", { name: "Stroke size 4" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Color Black" })).toHaveAttribute("aria-pressed", "true");

    expect(screen.getByRole("button", { name: "Fine tip" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("blocks browser selection and callout gestures on the sketch surface", () => {
    render(<SketchPad open onClose={vi.fn()} onSave={vi.fn()} />);

    const dialog = screen.getByRole("dialog", { name: "Handwritten" });
    const canvas = dialog.querySelector("canvas");
    expect(canvas).toBeInstanceOf(HTMLCanvasElement);

    for (const eventName of ["selectstart", "contextmenu"] as const) {
      const event = new Event(eventName, { bubbles: true, cancelable: true });
      dialog.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
    }

    if (typeof TouchEvent !== "undefined") {
      const touchStart = new TouchEvent("touchstart", {
        bubbles: true,
        cancelable: true,
      });
      Object.defineProperty(touchStart, "touches", {
        value: [{ clientX: 0, clientY: 0 }],
      });
      canvas.dispatchEvent(touchStart);
      expect(touchStart.defaultPrevented).toBe(true);
    }

    const gesture = new Event("gesturestart", { bubbles: true, cancelable: true });
    canvas.dispatchEvent(gesture);
    expect(gesture.defaultPrevented).toBe(true);
  });

  it("does not cancel iPad touch events on compact or expanded toolbar controls", () => {
    render(<SketchPad open onClose={vi.fn()} onSave={vi.fn()} />);

    const touch = (target: Element, type: "touchstart" | "touchmove") => {
      const event = new TouchEvent(type, { bubbles: true, cancelable: true });
      Object.defineProperty(event, "touches", {
        value: [{ clientX: 12, clientY: 18 }],
      });
      fireEvent(target, event);
      return event.defaultPrevented;
    };

    const pen = screen.getByRole("button", { name: "Show markup tools" });
    const eraser = screen.getByRole("button", { name: "Eraser" });
    for (const button of [pen, eraser]) {
      expect(touch(button, "touchstart")).toBe(false);
      expect(touch(button, "touchmove")).toBe(false);
    }

    fireEvent.click(eraser);
    fireEvent.click(screen.getByRole("button", { name: "Use pen" }));
    fireEvent.click(screen.getByRole("button", { name: "Show markup tools" }));
    expect(screen.getByRole("toolbar", { name: "Handwritten markup tools" })).toBeInTheDocument();

    for (const button of [
      screen.getByRole("button", { name: "Color Black" }),
      screen.getByRole("button", { name: "Stroke size 4" }),
      screen.getByRole("button", { name: "Minimize tools" }),
    ]) {
      expect(touch(button, "touchstart")).toBe(false);
      expect(touch(button, "touchmove")).toBe(false);
    }

    const canvas = screen.getByLabelText("Notepad writing surface");
    expect(touch(canvas, "touchstart")).toBe(true);
    expect(touch(canvas, "touchmove")).toBe(true);
  });

  it("keeps notebook actions in the bottom tool dock and closes the menu after page changes", () => {
    render(<SketchPad open onClose={vi.fn()} onSave={vi.fn()} />);
    const quickTools = screen.getByRole("toolbar", { name: "Notepad quick tools" });
    const trigger = screen.getByRole("button", { name: "Notepad menu" });
    expect(quickTools).toContainElement(trigger);
    expect(screen.queryByRole("button", { name: "Add page" })).not.toBeInTheDocument();
    openNotepadMenu();
    expect(screen.getByText("Page 1 of 1")).toBeInTheDocument();
    expect(notepadAction("Previous page")).toBeDisabled();
    expect(notepadAction("Next page")).toBeDisabled();
    fireEvent.click(notepadAction("Add page"));
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    openNotepadMenu();
    expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(screen.getByRole("button", { name: "Show markup tools" }));
    expect(screen.getByRole("toolbar", { name: "Handwritten markup tools" })).toContainElement(screen.getByRole("button", { name: "Notepad menu" }));
    openNotepadMenu();
    expect(screen.getByRole("toolbar", { name: "Notepad quick tools" })).toContainElement(screen.getByRole("button", { name: "Notepad menu" }));
    expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();
  });

  it("shows docked markup toolbar with pen variants", () => {
    render(<SketchPad open onClose={vi.fn()} onSave={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: "Show markup tools" }));
    const toolbar = screen.getByRole("toolbar", { name: "Handwritten markup tools" });
    expect(toolbar).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Pen" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Minimize tools" })).toBeInTheDocument();
    expect(screen.getByRole("dialog").querySelector("footer")).toBeNull();
    expect(screen.getByRole("dialog").querySelector("header")).toBeNull();
  });

  it("minimizes to a circular chip showing the active pen", () => {
    render(<SketchPad open onClose={vi.fn()} onSave={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: "Show markup tools" }));
    fireEvent.click(screen.getByRole("button", { name: "Minimize tools" }));

    expect(screen.queryByRole("toolbar", { name: "Handwritten markup tools" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Show markup tools" })).toBeInTheDocument();
  });

  it("keeps yellow paper and black ink when the device is in night mode", () => {
    setPrefersDark(true);
    render(<SketchPad open onClose={vi.fn()} onSave={vi.fn()} />);
    expect(screen.getByRole("dialog")).toHaveStyle({ background: "#fff9c4" });
    fireEvent.click(screen.getByRole("button", { name: "Show markup tools" }));
    expect(screen.getByRole("button", { name: "Color Black" })).toHaveAttribute("aria-pressed", "true");
  });

  it("opens inline artifact journal with fine tip pen and stroke size 4 by default", () => {
    render(
      <SketchPad open layout="inline" fullBleed onClose={vi.fn()} onSave={vi.fn()} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Show markup tools" }));

    expect(screen.getByRole("button", { name: "Fine tip" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("can open journal handwriting minimized at the bottom with preferred black fine tip", () => {
    render(
      <SketchPad
        open
        onClose={vi.fn()}
        onSave={vi.fn()}
        defaultTool="fineline"
        defaultColor="#000000"
        defaultSize={4}
        defaultToolbarCollapsed
        toolbarPlacement="bottom"
      />,
    );

    const showTools = screen.getByRole("button", { name: "Show markup tools" });
    expect(showTools.parentElement?.className).toContain("safe-area-inset-bottom");
    expect(screen.queryByRole("toolbar", { name: "Handwritten markup tools" })).not.toBeInTheDocument();

    fireEvent.click(showTools);

    expect(screen.getByRole("button", { name: "Fine tip" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "Color Black" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "Stroke size 4" })).toBeInTheDocument();
  });

  it("blocks finger touch on inline artifact journal before the pencil is used", () => {
    render(<SketchPad open layout="inline" fullBleed onClose={vi.fn()} onSave={vi.fn()} />);

    const canvas = document.querySelector("canvas");
    expect(canvas).toBeInstanceOf(HTMLCanvasElement);

    const palmTouch = new Event("pointerdown", { bubbles: true, cancelable: true });
    Object.assign(palmTouch, {
      clientX: 20,
      clientY: 30,
      pointerId: 9,
      pointerType: "touch",
    });
    act(() => { canvas!.dispatchEvent(palmTouch); });

    expect(palmTouch.defaultPrevented).toBe(true);
  });

  it("prevents pointer defaults while drawing", () => {
    render(<SketchPad open onClose={vi.fn()} onSave={vi.fn()} />);

    const canvas = screen.getByRole("dialog", { name: "Handwritten" }).querySelector("canvas");
    expect(canvas).toBeInstanceOf(HTMLCanvasElement);

    const pointerDown = new Event("pointerdown", { bubbles: true, cancelable: true });
    Object.assign(pointerDown, {
      clientX: 12,
      clientY: 18,
      pointerId: 1,
      pointerType: "pen",
      pressure: 0.6,
    });

    act(() => { canvas.dispatchEvent(pointerDown); });

    expect(pointerDown.defaultPrevented).toBe(true);
  });

  it("keeps yellow pad after canvas resize", () => {
    saveSketchDraft("pad-test", {
      strokes: [],
      paper: "legal",
      color: "#007aff",
      size: 4,
      tool: "fountain",
    });

    render(<SketchPad open draftKey="pad-test" onClose={vi.fn()} onSave={vi.fn()} />);
    expect(canvasContext.fillStyle).toBe("#fff9c4");

    act(() => { window.dispatchEvent(new Event("resize")); });
    expect(canvasContext.fillStyle).toBe("#fff9c4");
  });

  it("flushes stroke draft to localStorage when closing without Save", async () => {
    const onClose = vi.fn();
    const { unmount } = render(
      <SketchPad open draftKey="pad-test" onClose={onClose} onSave={vi.fn()} />,
    );

    const canvas = screen.getByRole("dialog", { name: "Handwritten" }).querySelector("canvas");
    expect(canvas).toBeInstanceOf(HTMLCanvasElement);

    const pointerDown = new Event("pointerdown", { bubbles: true, cancelable: true });
    Object.assign(pointerDown, {
      clientX: 40,
      clientY: 60,
      pointerId: 2,
      pointerType: "pen",
      pressure: 0.5,
    });
    act(() => { canvas.dispatchEvent(pointerDown); });

    const pointerUp = new Event("pointerup", { bubbles: true, cancelable: true });
    Object.assign(pointerUp, { pointerId: 2, pointerType: "pen" });
    act(() => { canvas.dispatchEvent(pointerUp); });

    fireEvent.click(notepadAction("Close handwritten"));

    await vi.waitFor(() => {
      expect(onClose).toHaveBeenCalled();
    });

    const draft = loadSketchDraft("pad-test");
    expect(draft?.strokes.length).toBeGreaterThan(0);
    unmount();
  });

  it("calls onUnsavedExit with a PNG when closing after drawing", async () => {
    const onUnsavedExit = vi.fn();
    render(
      <SketchPad
        open
        draftKey="pad-exit"
        onClose={vi.fn()}
        onSave={vi.fn()}
        onUnsavedExit={onUnsavedExit}
      />,
    );

    const canvas = screen.getByRole("dialog", { name: "Handwritten" }).querySelector("canvas");
    const pointerDown = new Event("pointerdown", { bubbles: true, cancelable: true });
    Object.assign(pointerDown, {
      clientX: 10,
      clientY: 20,
      pointerId: 3,
      pointerType: "pen",
      pressure: 0.5,
    });
    act(() => { canvas.dispatchEvent(pointerDown); });
    const pointerUp = new Event("pointerup", { bubbles: true, cancelable: true });
    Object.assign(pointerUp, { pointerId: 3, pointerType: "pen" });
    act(() => { canvas.dispatchEvent(pointerUp); });

    fireEvent.click(notepadAction("Close handwritten"));

    await vi.waitFor(() => {
      expect(onUnsavedExit).toHaveBeenCalledWith(expect.objectContaining({ type: "image/png" }));
    });
    window.localStorage.removeItem(sketchDraftStorageKey("pad-exit"));
  });
  function writeStroke(x: number, y: number) {
    const canvas = screen.getByLabelText("Notepad writing surface");
    act(() => {
      const down = new Event("pointerdown", { bubbles: true, cancelable: true });
      Object.assign(down, { clientX: x, clientY: y, pointerId: 1, pointerType: "pen", pressure: 0.5 });
      canvas.dispatchEvent(down);
      const up = new Event("pointerup", { bubbles: true, cancelable: true });
      Object.assign(up, { pointerId: 1, pointerType: "pen" });
      canvas.dispatchEvent(up);
    });
  }

  it("switches between pen and eraser without changing the chosen pen size or color", () => {
    render(<SketchPad open onClose={vi.fn()} onSave={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Show markup tools" }));
    fireEvent.click(screen.getByRole("button", { name: "Stroke size 4" }));
    fireEvent.click(screen.getByRole("button", { name: "Color Blue" }));
    fireEvent.click(screen.getByRole("button", { name: "Minimize tools" }));
    fireEvent.click(screen.getByRole("button", { name: "Eraser" }));
    expect(screen.getByRole("button", { name: "Eraser" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Use pen" }));
    expect(screen.queryByRole("toolbar", { name: "Handwritten markup tools" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show markup tools" }));
    expect(screen.getByRole("button", { name: "Stroke size 6" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Color Blue" })).toHaveAttribute("aria-pressed", "true");
  });

  it("never saves predicted Pencil positions even when saving immediately after a move", async () => {
    const onSave = vi.fn();
    render(<SketchPad open onClose={vi.fn()} onSave={onSave} />);
    const canvas = screen.getByLabelText("Notepad writing surface");
    const down = new Event("pointerdown", { bubbles: true, cancelable: true });
    Object.assign(down, { pointerId: 1, pointerType: "pen", clientX: 100, clientY: 120, pressure: 0.4 });
    const move = new Event("pointermove", { bubbles: true, cancelable: true });
    Object.assign(move, {
      pointerId: 1, pointerType: "pen", clientX: 105, clientY: 120, pressure: 0.5,
      getPredictedEvents: () => [{ timeStamp: move.timeStamp + 10, pointerType: "pen", clientX: 112, clientY: 120, pressure: 0.5 }],
    });
    act(() => { canvas.dispatchEvent(down); canvas.dispatchEvent(move); });
    fireEvent.click(notepadAction("Save notepad"));
    await vi.waitFor(() => expect(onSave).toHaveBeenCalledOnce());
    const points = (await decodeNotebookPng(onSave.mock.calls[0][0]))?.pages[0].strokes[0].points;
    expect(points?.map(p => p.x)).toEqual([100, 105]);
  });

  it("aligns completed neighboring letter shapes and saves the original samples", async () => {
    const onSave = vi.fn();
    render(<SketchPad open onClose={vi.fn()} onSave={onSave} />);
    const canvas = screen.getByLabelText("Notepad writing surface");
    const writeLetter = (x: number, bottom: number, height: number) => {
      const coords = [[x+5,bottom-height],[x,bottom-height/2],[x+5,bottom],[x+10,bottom-height/2],[x+5,bottom-height]];
      act(() => coords.forEach(([clientX,clientY], i) => {
        const event = new Event(i === 0 ? "pointerdown" : "pointermove", { bubbles: true, cancelable: true });
        Object.assign(event, { clientX, clientY, pointerType:"pen", pointerId:1, pressure:0.5 });
        canvas.dispatchEvent(event);
      }));
      act(() => {
        const up = new Event("pointerup", { bubbles:true,cancelable:true });
        Object.assign(up, {pointerId:1,pointerType:"pen"});
        canvas.dispatchEvent(up);
      });
    };
    writeLetter(100,100,18);
    writeLetter(115,100,18);
    writeLetter(130,100,18);
    writeLetter(145,104,20);
    fireEvent.click(notepadAction("Save notepad"));
    await vi.waitFor(() => expect(onSave).toHaveBeenCalledOnce());
    const strokes = (await decodeNotebookPng(onSave.mock.calls[0][0]))?.pages[0].strokes;
    expect(strokes).toHaveLength(4);
    expect(strokes?.[3].handwritingAlignment?.offsetY).toBeLessThan(0);
    expect(Math.max(...(strokes?.[3].points ?? []).map(p => p.y))).toBe(104);
  });

  it("persists refinement per stroke and retains raw points after restoring the last stroke", async () => {
    const onSave = vi.fn();
    render(<SketchPad open onClose={vi.fn()} onSave={onSave} />);
    openNotepadMenu();
    expect(screen.getByRole("button", { name: "Natural" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Enhanced" }));
    fireEvent.click(screen.getByRole("button", { name: "Notepad menu" }));
    writeStroke(100, 120);
    writeStroke(200, 220);
    openNotepadMenu();
    fireEvent.click(screen.getByRole("button", { name: "Restore last stroke shape" }));
    fireEvent.click(notepadAction("Save notepad"));
    await vi.waitFor(() => expect(onSave).toHaveBeenCalledOnce());
    const strokes = (await decodeNotebookPng(onSave.mock.calls[0][0]))?.pages[0].strokes;
    expect(strokes?.map(s => s.refinement)).toEqual(["enhanced", "off"]);
    expect(strokes?.[1].points[0]).toMatchObject({ x: 200, y: 220 });
  });

  it("keeps pages separate through navigation and exports all editable pages from a blank last page", async () => {
    const onSave = vi.fn();
    render(<SketchPad open onClose={vi.fn()} onSave={onSave} draftKey="multipage" />);
    writeStroke(100, 120);
    fireEvent.click(notepadAction("Add page"));
    writeStroke(250, 300);
    fireEvent.click(notepadAction("Previous page"));
    fireEvent.click(screen.getByRole("button", { name: "Show markup tools" }));
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    fireEvent.click(notepadAction("Next page"));
    fireEvent.click(notepadAction("Add page"));
    openNotepadMenu();
    expect(screen.getByText("Page 3 of 3")).toBeInTheDocument();
    fireEvent.click(notepadAction("Save notepad"));
    await vi.waitFor(() => expect(onSave).toHaveBeenCalledOnce());
    const notebook = await decodeNotebookPng(onSave.mock.calls[0][0]);
    expect(notebook?.pages).toHaveLength(3);
    expect(notebook?.pages[0].strokes).toHaveLength(0);
    expect(notebook?.pages[1].strokes[0].points[0]).toMatchObject({ x: 250, y: 300 });
    expect(notebook?.pages[2].strokes).toHaveLength(0);
    expect(notebook?.activePageId).toBe(notebook?.pages[2].id);
  });

  it("inserts four ruled petition pages directly from the writing dock and saves handwriting on them", async () => {
    const onSave = vi.fn();
    render(<SketchPad open onClose={vi.fn()} onSave={onSave} draftKey="petition-paper" />);
    fireEvent.click(screen.getByRole("button", { name: "Add Kingdom Faith Petition template" }));
    expect(loadSketchDraft("petition-paper")?.notebook?.pages.map(p => p.templateId)).toEqual(["kingdom-petition-1", "kingdom-petition-2", "kingdom-petition-3", "kingdom-petition-4"]);
    writeStroke(100, 120);
    fireEvent.click(notepadAction("Next page"));
    writeStroke(110, 130);
    fireEvent.click(notepadAction("Save notepad"));
    await vi.waitFor(() => expect(onSave).toHaveBeenCalledOnce());
    const saved = await decodeNotebookPng(onSave.mock.calls[0][0]);
    expect(saved?.pages).toHaveLength(4);
    expect(saved?.pages[0]).toMatchObject({ templateId: "kingdom-petition-1", width: 768, height: 1024 });
    expect(saved?.pages[0].strokes).toHaveLength(1);
    expect(saved?.pages[1].strokes).toHaveLength(1);
  });

  it("preserves existing handwritten notes when inserting the petition template", async () => {
    const onSave = vi.fn();
    render(<SketchPad open onClose={vi.fn()} onSave={onSave} />);
    writeStroke(100, 120);
    fireEvent.click(screen.getByRole("button", { name: "Add Kingdom Faith Petition template" }));
    fireEvent.click(notepadAction("Save notepad"));
    await vi.waitFor(() => expect(onSave).toHaveBeenCalledOnce());
    const saved = await decodeNotebookPng(onSave.mock.calls[0][0]);
    expect(saved?.pages).toHaveLength(5);
    expect(saved?.pages[0].strokes).toHaveLength(1);
    expect(saved?.pages[1].templateId).toBe("kingdom-petition-1");
  });

  it("reopens all pages from the saved file without relying on a local draft", async () => {
    const onSave = vi.fn();
    const first = render(<SketchPad open onClose={vi.fn()} onSave={onSave} />);
    writeStroke(100, 120);
    fireEvent.click(notepadAction("Add page"));
    writeStroke(250, 300);
    fireEvent.click(notepadAction("Save notepad"));
    await vi.waitFor(() => expect(onSave).toHaveBeenCalledOnce());
    const file = onSave.mock.calls[0][0] as File;
    first.unmount();
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue({ ok: true, blob: async () => file } as Response);
    render(<SketchPad open onClose={vi.fn()} onSave={vi.fn()} backgroundImageUrl="https://example.test/sketch-saved.png" />);
    await vi.waitFor(() => expect(screen.queryByText("Opening notepad…")).not.toBeInTheDocument());
    openNotepadMenu();
    expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();
    fireEvent.click(notepadAction("Previous page"));
    openNotepadMenu();
    expect(screen.getByText("Page 1 of 2")).toBeInTheDocument();
    expect(notepadAction("Save notepad")).toBeEnabled();
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("does not resurrect erased ink after closing and reopening a draft", async () => {
    const first = render(<SketchPad open onClose={vi.fn()} onSave={vi.fn()} draftKey="empty-after-undo" />);
    writeStroke(100, 120);
    fireEvent.click(screen.getByRole("button", { name: "Show markup tools" }));
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    fireEvent.click(notepadAction("Close handwritten"));
    await vi.waitFor(() => expect(loadSketchDraft("empty-after-undo")?.notebook?.pages[0].strokes).toHaveLength(0));
    first.unmount();
    render(<SketchPad open onClose={vi.fn()} onSave={vi.fn()} draftKey="empty-after-undo" />);
    fireEvent.click(screen.getByRole("button", { name: "Show markup tools" }));
    expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled();
  });

  it("keeps the saved notebook protected when loading fails", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Notepad unavailable"));
    render(<SketchPad open onClose={vi.fn()} onSave={vi.fn()} backgroundImageUrl="https://example.test/sketch-saved.png" />);
    await vi.waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Notepad unavailable"));
    writeStroke(100, 120);
    expect(notepadAction("Save notepad")).toBeDisabled();
  });

  it("fills the viewport outside parent panel padding and keeps controls floating", () => {
    render(<div style={{ padding: 24, transform: "translateX(0)" }}><SketchPad open onClose={vi.fn()} onSave={vi.fn()} /></div>);
    const dialog = screen.getByRole("dialog");
    expect(dialog.parentElement).toBe(document.body);
    expect(dialog).toHaveStyle({ height: "100dvh", background: "#fff9c4" });
    expect(dialog.querySelector("header")).toBeNull();
    expect(dialog.querySelector("footer")).toBeNull();
  });

  it("saves a final stroke immediately and clears only the acknowledged saved-entry draft", async () => {
    const onSave = vi.fn();
    render(<SketchPad open clearDraftOnSave draftKey="save-now" onClose={vi.fn()} onSave={onSave} />);
    writeStroke(111, 222);
    fireEvent.click(notepadAction("Save notepad"));
    await vi.waitFor(() => expect(onSave).toHaveBeenCalledOnce());
    const saved = await decodeNotebookPng(onSave.mock.calls[0][0]);
    expect(saved?.pages[0].strokes[0].points[0]).toMatchObject({ x: 111, y: 222 });
    await vi.waitFor(() => expect(loadSketchDraft("save-now")).toBeNull());
  });

  it("freezes writing and page changes while Close attaches the complete notebook", async () => {
    let complete: () => void = () => {};
    const onUnsavedExit = vi.fn(() => new Promise<void>((resolve) => { complete = resolve; }));
    const onClose = vi.fn();
    render(<SketchPad open draftKey="closing" onClose={onClose} onSave={vi.fn()} onUnsavedExit={onUnsavedExit} />);
    writeStroke(100, 120);
    fireEvent.click(notepadAction("Close handwritten"));
    await vi.waitFor(() => expect(onUnsavedExit).toHaveBeenCalledOnce());
    writeStroke(500, 400);
    expect(notepadAction("Add page")).toBeDisabled();
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => { complete(); });
    expect(onClose).toHaveBeenCalledOnce();
    expect(loadSketchDraft("closing")?.notebook?.pages[0].strokes).toHaveLength(1);
  });

  it("recovers unsaved ink and attaches it on Close without needing another stroke", async () => {
    saveSketchDraft("recovered", {
      strokes: [{ tool: "fineline", color: "#000000", size: 4, points: [{ x: 100, y: 120, p: 0.5 }] }],
      paper: "legal", color: "#000000", size: 4, tool: "fineline",
    });
    const onUnsavedExit = vi.fn();
    render(<SketchPad open draftKey="recovered" onClose={vi.fn()} onSave={vi.fn()} onUnsavedExit={onUnsavedExit} />);
    fireEvent.click(notepadAction("Close handwritten"));
    await vi.waitFor(() => expect(onUnsavedExit).toHaveBeenCalledOnce());
    expect((await decodeNotebookPng(onUnsavedExit.mock.calls[0][0]))?.pages[0].strokes).toHaveLength(1);
  });

  it("preserves logical page size through repeated portrait and landscape changes", async () => {
    const onSave = vi.fn();
    render(<SketchPad open onClose={vi.fn()} onSave={onSave} />);
    writeStroke(100, 120);
    for (let index = 0; index < 3; index++) {
      vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockReturnValue({ ...rect, width: 500, height: 800 });
      act(() => window.dispatchEvent(new Event("resize")));
      vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockReturnValue(rect);
      act(() => window.dispatchEvent(new Event("resize")));
    }
    fireEvent.click(notepadAction("Save notepad"));
    await vi.waitFor(() => expect(onSave).toHaveBeenCalledOnce());
    const page = (await decodeNotebookPng(onSave.mock.calls[0][0]))?.pages[0];
    expect(page).toMatchObject({ width: 800, height: 500 });
    expect(page?.strokes[0].points[0]).toMatchObject({ x: 100, y: 120 });
  });

  it("does not reload an active notebook when autosave refreshes its preview URL", async () => {
    const onSave = vi.fn();
    const fetchMock = vi.spyOn(globalThis, "fetch");
    const view = render(<SketchPad open draftKey="frozen" onClose={vi.fn()} onSave={onSave} />);
    writeStroke(100, 120);
    view.rerender(<SketchPad open draftKey="frozen" backgroundImageUrl="https://example.test/sketch-refresh.png?v=2" onClose={vi.fn()} onSave={onSave} />);
    writeStroke(150, 170);
    fireEvent.click(notepadAction("Save notepad"));
    await vi.waitFor(() => expect(onSave).toHaveBeenCalledOnce());
    expect((await decodeNotebookPng(onSave.mock.calls[0][0]))?.pages[0].strokes).toHaveLength(2);
    expect(fetchMock).not.toHaveBeenCalled();
  });

});
