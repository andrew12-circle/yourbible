import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";
import SketchInkToolbar from "./SketchInkToolbar";

function toolbarProps(): ComponentProps<typeof SketchInkToolbar> {
  return {
    variant: "sketch",
    isNightMode: false,
    collapsed: true,
    onCollapsedChange: vi.fn(),
    tool: "fineline",
    color: "#000000",
    size: 4,
    penColors: [],
    paper: "legal",
    hasStrokes: true,
    redoCount: 0,
    drawWithFinger: false,
    rulerVisible: false,
    snapToRuler: true,
    onToolChange: vi.fn(),
    onColorChange: vi.fn(),
    onSizeChange: vi.fn(),
    onPaperChange: vi.fn(),
    onUndo: vi.fn(),
    onRedo: vi.fn(),
    onClear: vi.fn(),
    onDrawWithFingerChange: vi.fn(),
    onSnapToRulerChange: vi.fn(),
  };
}

afterEach(cleanup);

describe("notepad quick tools", () => {
  it("switches to eraser and back to the remembered pen without expanding or overriding pen settings", () => {
    const props = toolbarProps();
    const { rerender } = render(<SketchInkToolbar {...props} quickPenTool="fountain" />);
    expect(screen.getByRole("button", { name: "Show markup tools" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Eraser" }));
    expect(props.onToolChange).toHaveBeenLastCalledWith("eraser");
    expect(props.onCollapsedChange).not.toHaveBeenCalled();

    rerender(<SketchInkToolbar {...props} tool="eraser" quickPenTool="fountain" size={20} />);
    expect(screen.getByRole("button", { name: "Eraser" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Use pen" }));
    expect(props.onToolChange).toHaveBeenLastCalledWith("fountain");
    expect(props.onCollapsedChange).not.toHaveBeenCalled();
    expect(props.onSizeChange).not.toHaveBeenCalled();
    expect(props.onColorChange).not.toHaveBeenCalled();
  });

  it("opens the full tools when the active pen is tapped", () => {
    const props = toolbarProps();
    render(<SketchInkToolbar {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Show markup tools" }));
    expect(props.onCollapsedChange).toHaveBeenCalledWith(false);
    expect(props.onToolChange).not.toHaveBeenCalled();
  });

  it.each(["ruler", "lasso"] as const)("returns from %s to the pen directly", (tool) => {
    const props = toolbarProps();
    render(<SketchInkToolbar {...props} tool={tool} />);
    fireEvent.click(screen.getByRole("button", { name: "Use pen" }));
    expect(props.onToolChange).toHaveBeenCalledWith("fineline");
    expect(props.onCollapsedChange).not.toHaveBeenCalled();
  });

  it("shows black as a real selected swatch in light mode", () => {
    const props = toolbarProps();
    render(<SketchInkToolbar {...props} collapsed={false} />);
    expect(screen.getByRole("button", { name: "Color Black" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Custom color" })).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(screen.getByRole("button", { name: "Marker" }));
    expect(props.onToolChange).toHaveBeenCalledWith("marker");
    expect(props.onSizeChange).not.toHaveBeenCalled();
    expect(props.onColorChange).not.toHaveBeenCalled();
  });

  it("exposes every notepad drawing tool without any scrolling controls in compact or full layouts", () => {
    const props = toolbarProps();
    const { rerender } = render(<SketchInkToolbar {...props} collapsed={false} />);
    for (const compactInkLayout of [false, true]) {
      rerender(<SketchInkToolbar {...props} collapsed={false} compactInkLayout={compactInkLayout} />);
      const toolbar = screen.getByRole("toolbar", { name: "Handwritten markup tools" });
      const tools = within(toolbar).getByRole("group", { name: "Drawing tools" });
      const expected = ["Fine tip", "Pen", "Marker", "Pencil", "Highlighter", "Eraser", "Ruler", "Lasso"];
      expect(within(tools).getAllByRole("button")).toHaveLength(expected.length);
      for (const name of expected) expect(within(tools).getByRole("button", { name })).toBeVisible();
      expect(within(toolbar).queryByRole("button", { name: /scroll tools/i })).not.toBeInTheDocument();
      expect(toolbar.querySelector(".overflow-x-auto, .ink-toolbar-scroll")).toBeNull();
      expect(tools).toHaveClass("flex-wrap");
      fireEvent.click(within(tools).getByRole("button", { name: "Lasso" }));
      expect(props.onToolChange).toHaveBeenLastCalledWith("lasso");
    }
  });

  it("renders raised, clipped dock tools and a working top minimize handle", () => {
    const props = toolbarProps();
    const { rerender } = render(<SketchInkToolbar {...props} collapsed={false} />);
    const dock = screen.getByRole("toolbar", { name: "Handwritten markup tools" });
    expect(dock).toHaveAttribute("data-notepad-ink-dock");
    const fine = within(dock).getByRole("button", { name: "Fine tip" });
    const pen = within(dock).getByRole("button", { name: "Pen" });
    expect(fine).toHaveClass("overflow-hidden");
    expect(fine).toHaveAttribute("aria-pressed", "true");
    expect(fine.firstElementChild).toHaveClass("translate-y-0");
    expect(pen.firstElementChild).toHaveClass("translate-y-[13px]");
    fireEvent.click(pen);
    expect(props.onToolChange).toHaveBeenCalledWith("fountain");
    rerender(<SketchInkToolbar {...props} collapsed={false} tool="fountain" />);
    expect(fine.firstElementChild).toHaveClass("translate-y-[13px]");
    expect(pen.firstElementChild).toHaveClass("translate-y-0");
    fireEvent.click(within(dock).getByRole("button", { name: "Minimize tools" }));
    expect(props.onCollapsedChange).toHaveBeenCalledWith(true);
  });

  it("keeps the reader's single collapsed button and existing preset selection", () => {
    const props = toolbarProps();
    const { rerender } = render(<SketchInkToolbar {...props} variant="reader" />);
    expect(screen.getAllByRole("button")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Show ink tools" }));
    expect(props.onCollapsedChange).toHaveBeenCalledWith(false);
    rerender(<SketchInkToolbar {...props} variant="reader" collapsed={false} />);
    fireEvent.click(screen.getByRole("button", { name: "Pen" }));
    expect(props.onToolChange).toHaveBeenCalledWith("fountain");
    expect(props.onSizeChange).toHaveBeenCalledWith(4);
  });
});
