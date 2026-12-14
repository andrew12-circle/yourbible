import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Clock, FileText, Keyboard, Loader2, Menu, Plus, Save, X } from "lucide-react";
import { createPortal } from "react-dom";
import { useHandwrittenPreferredJournal, useIsTabletPortrait } from "@/hooks/use-reader-layout";
import { useLockPageZoom } from "@/hooks/useLockPageZoom";
import SketchInkToolbar, { type SketchPaper } from "@/components/journal/sketch/SketchInkToolbar";
import SketchRulerOverlay from "@/components/journal/sketch/SketchRulerOverlay";
import {
  clearSketchDraft,
  loadSketchDraft,
  saveSketchDraft,
} from "@/lib/journal/sketchDraft";
import {
  normalizeInkPressure,
  projectPointOntoRuler,
} from "@/lib/ink/strokeRender";
import { getSketchPenColors } from "@/lib/journal/sketchInkColors";
import { rulerSpanLength } from "@/lib/journal/sketchRuler";
import { canvasBackground, drawPaper, drawStroke } from "@/lib/journal/sketchCanvasDraw";
import { INK_TOOL_PRESETS, normalizeInkDrawTool } from "@/lib/ink/toolPresets";
import type { HandwritingRefinement, InkDrawTool, InkStroke, InkTool } from "@/lib/ink/types";
import { HANDWRITING_LEVELS, isRefinableTool, loadHandwritingRefinement, previewPredictedInk, saveHandwritingRefinement } from "@/lib/ink/premiumHandwriting";
import { alignCompletedHandwriting } from "@/lib/ink/handwritingAlignment";
import { cn } from "@/lib/utils";
import { useSketchPadPersistence } from "@/hooks/useSketchPadCanvas";
import { readNotebookPng, MAX_NOTEBOOK_PAGES, type SketchNotebookDocument, type SketchNotebookPage } from "@/lib/journal/sketchNotebook";
import { SketchInkCache } from "@/lib/journal/sketchInkCache";
import { drawPetitionPaper, insertPetitionPaper } from "@/lib/journal/petitionPaper";
import { createNotebookPage, exportNotebookFile, loadNotebookImage, notebookBlobDataUrl, notebookHasContent } from "@/lib/journal/sketchNotebookCanvas";

/** Edge-to-edge, editable notebook with a standard PNG cover for journal previews. */
const DEFAULT_PAPER: SketchPaper = "legal";

interface Point {
  x: number;
  y: number;
  /** 0..1, normalized. 0.5 for inputs that don't report pressure. */
  p: number;
  tilt?: number;
}

type Stroke = InkStroke;

/** A fresh notepad always starts with the second black fine-tip thickness. */
const JOURNAL_HANDWRITE_TOOL: InkDrawTool = "fineline";
const JOURNAL_HANDWRITE_COLOR = "#000000";
const JOURNAL_HANDWRITE_SIZE = 4;


export interface SketchPadProps {
  open: boolean;
  onClose: () => void;
  onSave: (file: File) => void | Promise<void>;
  /**
   * File name to give the exported PNG (without extension). Defaults to a
   * timestamp-based name.
   */
  filename?: string;
  /** `localStorage` key segment for stroke drafts (survives leaving the page). */
  draftKey?: string;
  /** Upload PNG periodically while drawing (requires a saved journal entry). */
  onAutosave?: (file: File) => void | Promise<void>;
  /**
   * When the pad closes with ink that was not saved via the Save button, export a
   * PNG and pass it here (e.g. attach to a compose draft before the entry exists).
   */
  onUnsavedExit?: (file: File) => void | Promise<void>;
  /** Full-screen modal (default) or fill the parent panel (artifact journal under video). */
  layout?: "modal" | "inline";
  /** Shown in the inline header (e.g. video title). */
  inlineTitle?: string;
  /** Inline under artifact video: edge-to-edge paper and toolbar. */
  fullBleed?: boolean;
  /** Keep stroke draft after Save (continue editing the same page). */
  clearDraftOnSave?: boolean;
  /** Initial drawing tool when no stroke draft exists. */
  defaultTool?: InkDrawTool;
  defaultColor?: string;
  defaultSize?: number;
  defaultToolbarCollapsed?: boolean;
  toolbarPlacement?: "top" | "bottom";
  /** Restored PNG when stroke draft is empty (returning to a saved page). */
  backgroundImageUrl?: string | null;
  /** Show "New page" in the header (artifact journal). */
  showNewPage?: boolean;
  onNewPage?: () => void;
  /** Title + source block on the ruled notebook page (artifact journal). */
  journalPageHeader?: ReactNode;
  /** Saved timestamp marks list (artifact journal handwritten). */
  journalTimestampStrip?: ReactNode;
  /** Clock control in top-right chrome (artifact journal). */
  onInsertTimestamp?: () => void;
}

const MIN_VIEW_SCALE = 1;
const MAX_VIEW_SCALE = 3;

export default function SketchPad({
  open,
  onClose,
  onSave,
  filename,
  draftKey,
  onAutosave,
  onUnsavedExit,
  layout = "modal",
  inlineTitle,
  fullBleed = false,
  clearDraftOnSave = false,
  defaultTool,
  defaultColor,
  defaultSize,
  defaultToolbarCollapsed,
  toolbarPlacement = "bottom",
  backgroundImageUrl = null,

  journalPageHeader = null,
  journalTimestampStrip = null,
  onInsertTimestamp,
}: SketchPadProps) {
  const isInline = layout === "inline";
  const journalHandwriteChrome = isInline && fullBleed;
  const tabletPortrait = useIsTabletPortrait();
  const preferHandwritten = useHandwrittenPreferredJournal();
  /** iPad/tablet inline journal: reject palm immediately, not only after first pen stroke. */
  const strictPalmRejection = journalHandwriteChrome || (isInline && preferHandwritten);
  const disableViewZoom = preferHandwritten;
  const initialTool = defaultTool ?? JOURNAL_HANDWRITE_TOOL;
  const initialColor = defaultColor ?? JOURNAL_HANDWRITE_COLOR;
  const initialSize = defaultSize ?? JOURNAL_HANDWRITE_SIZE;
  const initialToolbarCollapsed = defaultToolbarCollapsed ?? true;
  useLockPageZoom(open && (!isInline || disableViewZoom));
  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const transformRef = useRef<HTMLDivElement | null>(null);
  /** Offscreen layer that holds only strokes; eraser composites here so paper stays intact. */
  const strokeLayerRef = useRef<HTMLCanvasElement | null>(null);
  const settledInkRef = useRef<SketchInkCache | null>(null);
  if (!settledInkRef.current) settledInkRef.current = new SketchInkCache();

  const strokesRef = useRef<Stroke[]>([]);
  const redoStackRef = useRef<Stroke[]>([]);
  const activeStrokeRef = useRef<Stroke | null>(null);
  const predictedInkRef = useRef<{ stroke: Stroke; points: Point[] } | null>(null);
  const predictionTimerRef = useRef<number | null>(null);
  const [refinement, setRefinement] = useState<HandwritingRefinement>(loadHandwritingRefinement);
  const clearPrediction = useCallback(() => {
    predictedInkRef.current = null;
    if (predictionTimerRef.current !== null) window.clearTimeout(predictionTimerRef.current);
    predictionTimerRef.current = null;
  }, []);
  useEffect(() => clearPrediction, [clearPrediction, open]);
  const activePointerIdRef = useRef<number | null>(null);
  /** Pointer type of the in-progress stroke, so a pen can take over from a palm. */
  const activePointerTypeRef = useRef<string | null>(null);
  /** Set once a stylus is seen this session — enables palm rejection. */
  const penSeenRef = useRef<boolean>(false);
  const redrawFrameRef = useRef<number | null>(null);
  const dprRef = useRef<number>(1);
  const sizeRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });

  const [tool, setTool] = useState<InkTool>(() => initialTool);
  const lastDrawToolRef = useRef<InkDrawTool>(initialTool === "eraser" ? JOURNAL_HANDWRITE_TOOL : initialTool);
  const toolPreferencesRef = useRef<Partial<Record<InkDrawTool, { color: string; size: number }>>>({
    [initialTool]: { color: initialColor, size: initialSize },
  });
  const customColorRef = useRef<HTMLInputElement | null>(null);
  const [rulerVisible, setRulerVisible] = useState(false);
  const [rulerCenter, setRulerCenter] = useState({ x: 200, y: 200 });
  const [rulerAngle, setRulerAngle] = useState(35);
  const [rulerLength, setRulerLength] = useState(400);
  const [snapToRuler, setSnapToRuler] = useState(true);
  const [toolbarCollapsed, setToolbarCollapsed] = useState(initialToolbarCollapsed);
  const [actionsOpen, setActionsOpen] = useState(false);
  const actionsId = useId();
  const actionsButtonRef = useRef<HTMLButtonElement>(null);
  const actionsPanelRef = useRef<HTMLDivElement>(null);
  const dismissActions = useCallback(() => {
    setActionsOpen(false);
    actionsButtonRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (!open || !actionsOpen) return;
    actionsButtonRef.current?.focus({ preventScroll: true });
    const outside = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Node && !actionsButtonRef.current?.contains(target) && !actionsPanelRef.current?.contains(target)) {
        setActionsOpen(false);
      }
    };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [open, actionsOpen]);
  const rulerDragRef = useRef<{ mode: "move" | "rotate"; startAngle?: number; startPointerAngle?: number } | null>(
    null,
  );
  const lassoPointsRef = useRef<Point[]>([]);
  // The chosen yellow paper and black ink stay legible in either device theme.
  const isNightMode = false;
  const [color, setColor] = useState<string>(() => initialColor);
  const [size, setSize] = useState<number>(() => initialSize);
  /**
   * When on (default), once an Apple Pencil / stylus has been detected we
   * ignore finger & palm (`touch`) input on the canvas — just like Apple Notes.
   * Turn it off to draw with a finger.
   */
  const [palmRejection, setPalmRejection] = useState(true);
  const palmRejectionRef = useRef(palmRejection);
  useEffect(() => {
    palmRejectionRef.current = palmRejection;
  }, [palmRejection]);
  const [paper, setPaper] = useState<SketchPaper>(DEFAULT_PAPER);
  const drawWithFinger = !palmRejection;
  const [hasStrokes, setHasStrokes] = useState(false);
  const [redoCount, setRedoCount] = useState(0);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [loadingNotebook, setLoadingNotebook] = useState(false);
  const [notebookError, setNotebookError] = useState<string | null>(null);
  const dirtyRef = useRef(false);
  const [hasChanges, setHasChanges] = useState(false);
  const [pageIndex, setPageIndex] = useState(0);
  const [pageCount, setPageCount] = useState(1);
  const pageIndexRef = useRef(0);
  const notebookRef = useRef<SketchNotebookDocument>({ version: 1, pages: [createNotebookPage()] });
  const pageScaleRef = useRef(1);
  const backgroundLoadRef = useRef(0);
  const paperRef = useRef<SketchPaper>(DEFAULT_PAPER);
  const [viewScale, setViewScale] = useState(1);
  const [viewPan, setViewPan] = useState({ x: 0, y: 0 });
  const viewScaleRef = useRef(1);
  const viewPanRef = useRef({ x: 0, y: 0 });
  const pinchRef = useRef<{
    dist: number;
    scale: number;
    panX: number;
    panY: number;
    midX: number;
    midY: number;
  } | null>(null);
  const backgroundImageRef = useRef<HTMLImageElement | null>(null);
  const savedViaButtonRef = useRef(false);
  const penColors = getSketchPenColors(isNightMode);

  useEffect(() => {
    viewScaleRef.current = viewScale;
  }, [viewScale]);

  useEffect(() => {
    viewPanRef.current = viewPan;
  }, [viewPan]);

  useEffect(() => {
    if (!open || !disableViewZoom) return;
    setViewScale(1);
    setViewPan({ x: 0, y: 0 });
    pinchRef.current = null;
  }, [open, disableViewZoom]);

  useEffect(() => {
    if (!open || isInline) return;
    const previousOverflow = document.body.style.overflow;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    document.body.style.overflow = "hidden";
    rootRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.();
    };
  }, [isInline, open]);

  const finishActiveStroke = useCallback(() => {
    clearPrediction();
    const stroke = activeStrokeRef.current;
    if (!stroke?.points.length) return false;
    strokesRef.current.push(alignCompletedHandwriting({ ...stroke, tool: normalizeInkDrawTool(stroke.tool) }, strokesRef.current));
    activeStrokeRef.current = null;
    if (activePointerIdRef.current !== null) {
      try { canvasRef.current?.releasePointerCapture(activePointerIdRef.current); } catch { /* already released */ }
    }
    activePointerIdRef.current = null;
    activePointerTypeRef.current = null;
    setHasStrokes(true);
    return true;
  }, [clearPrediction]);

  const snapshotNotebook = useCallback((): SketchNotebookDocument => {
    const notebook = notebookRef.current;
    const index = pageIndexRef.current;
    const current = notebook.pages[index];
    const strokes = activeStrokeRef.current ? [...strokesRef.current, activeStrokeRef.current] : strokesRef.current;
    // Passive rotation must never enlarge the logical page and progressively
    // shrink the writing. Only actual ink beyond the old bounds can extend it.
    let width = current.width;
    let height = current.height;
    // Worksheet dimensions stay fixed so the prompts never shift under existing ink.
    if (!current.templateId) {
      for (const stroke of strokes) {
        for (const point of stroke.points) {
          width = Math.max(width, point.x + stroke.size);
          height = Math.max(height, point.y + stroke.size);
        }
      }
    }
    const page: SketchNotebookPage = {
      ...current,
      paper: paperRef.current,
      width,
      height,
      strokes,
    };
    notebook.pages[index] = page;
    notebook.activePageId = page.id;
    return structuredClone(notebook);
  }, []);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = dprRef.current;
    const { w, h } = sizeRef.current;

    // 1. Paint the paper (background + ruled / grid / dot pattern).
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = canvasBackground(paper, isNightMode);
    ctx.fillRect(0, 0, w, h);
    const templatePage = notebookRef.current.pages[pageIndexRef.current];
    if (templatePage.templateId) {
      ctx.scale(pageScaleRef.current, pageScaleRef.current);
      drawPetitionPaper(ctx, templatePage.templateId, templatePage.width, templatePage.height);
    } else drawPaper(ctx, paper, w, h, isNightMode);
    ctx.restore();

    // 2. Re-render the strokes on the offscreen layer so the eraser only
    //    cuts ink, never the paper underneath.
    const layer = strokeLayerRef.current;
    if (!layer) return;
    const lctx = layer.getContext("2d");
    if (!lctx) return;
    const pageScale = pageScaleRef.current;
    const bg = backgroundImageRef.current;
    const currentPage = notebookRef.current.pages[pageIndexRef.current];
    const settled = settledInkRef.current?.render({
      pageId: currentPage.id,
      pixelWidth: layer.width,
      pixelHeight: layer.height,
      coordinateScale: dpr * pageScale,
      strokes: strokesRef.current,
      isNightMode,
      background: bg,
      pageWidth: currentPage.width,
      pageHeight: currentPage.height,
    });
    lctx.save();
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.clearRect(0, 0, layer.width, layer.height);
    if (settled) lctx.drawImage(settled, 0, 0);
    lctx.setTransform(dpr * pageScale, 0, 0, dpr * pageScale, 0, 0);
    const active = activeStrokeRef.current;
    if (active) {
      const prediction = predictedInkRef.current;
      drawStroke(lctx, prediction?.stroke === active && prediction.points.length
        ? { ...active, points: [...active.points, ...prediction.points] }
        : active, isNightMode);
    }
    lctx.restore();

    // 3. Composite the strokes onto the visible canvas.
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(layer, 0, 0);
    ctx.restore();
  }, [isNightMode, paper]);

  const scheduleRedraw = useCallback(() => {
    if (redrawFrameRef.current != null) return;
    redrawFrameRef.current = window.requestAnimationFrame(() => {
      redrawFrameRef.current = null;
      redraw();
    });
  }, [redraw]);

  const flushRedraw = useCallback(() => {
    if (redrawFrameRef.current != null) {
      window.cancelAnimationFrame(redrawFrameRef.current);
      redrawFrameRef.current = null;
    }
    redraw();
  }, [redraw]);

  const persistDraft = useCallback(() => {
    if (!draftKey || !dirtyRef.current) return;
    saveSketchDraft(draftKey, {
      strokes: strokesRef.current,
      paper,
      color,
      size,
      tool,
      rulerVisible,
      rulerAngle,
      notebook: snapshotNotebook(),
    });
  }, [draftKey, paper, color, size, tool, rulerVisible, rulerAngle, snapshotNotebook]);

  const exportPngFile = useCallback(async (): Promise<File | null> => {
    if (!canvasRef.current) return null;
    const notebook = snapshotNotebook();
    return exportNotebookFile(notebook, filename);
  }, [filename, snapshotNotebook]);

  const { notifyStrokeChange: queuePersistence, flushAutosave, clearTimers } = useSketchPadPersistence({
    draftKey,
    filename,
    onAutosave,
    onAutosaveComplete: () => {
      // A Pencil stroke still moving is newer than the encoded snapshot even
      // before pointerup records its next persistence revision.
      if (activeStrokeRef.current) return;
      dirtyRef.current = false;
      setHasChanges(false);
      if (draftKey) clearSketchDraft(draftKey);
    },
    exportPng: exportPngFile,
    persistDraft,
    hasStrokes: () => dirtyRef.current,
  });

  const notifyStrokeChange = useCallback(() => {
    dirtyRef.current = true;
    savedViaButtonRef.current = false;
    setHasChanges(true);
    queuePersistence();
  }, [queuePersistence]);

  const clampViewScale = (scale: number) =>
    Math.min(MAX_VIEW_SCALE, Math.max(MIN_VIEW_SCALE, scale));

  const resetView = useCallback(() => {
    setViewScale(1);
    setViewPan({ x: 0, y: 0 });
  }, []);

  const resizeCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const wrap = wrapperRef.current;
    if (!canvas || !wrap) return;
    const rect = wrap.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    dprRef.current = dpr;
    sizeRef.current = { w: rect.width, h: rect.height };
    const page = notebookRef.current.pages[pageIndexRef.current];
    if (!page.strokes.length && !strokesRef.current.length && !page.backgroundImageDataUrl && !page.templateId) {
      page.width = Math.max(1, rect.width);
      page.height = Math.max(1, rect.height);
    }
    pageScaleRef.current = Math.min(rect.width / page.width, rect.height / page.height) || 1;
    setRulerCenter((prev) =>
      prev.x === 200 && prev.y === 200
        ? { x: rect.width / 2, y: rect.height / 2 }
        : prev,
    );
    setRulerLength(rulerSpanLength(rect.width, rect.height));
    canvas.style.width = `${rect.width}px`;
    canvas.style.height = `${rect.height}px`;
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    if (!strokeLayerRef.current) {
      strokeLayerRef.current = document.createElement("canvas");
    }
    const layer = strokeLayerRef.current;
    layer.width = canvas.width;
    layer.height = canvas.height;
    flushRedraw();
  }, [flushRedraw]);

  const flushRedrawRef = useRef(flushRedraw);
  const resizeCanvasRef = useRef(resizeCanvas);
  const resetViewRef = useRef(resetView);
  flushRedrawRef.current = flushRedraw;
  resizeCanvasRef.current = resizeCanvas;
  resetViewRef.current = resetView;

  const handlePaperChange = useCallback((next: SketchPaper) => {
    if (savingRef.current) return;
    paperRef.current = next;
    setPaper(next);
    notifyStrokeChange();
  }, [notifyStrokeChange]);

  const showNotebookPage = useCallback((index: number) => {
    const page = notebookRef.current.pages[index];
    if (!page) return;
    pageIndexRef.current = index;
    setPageIndex(index);
    setPageCount(notebookRef.current.pages.length);
    notebookRef.current.activePageId = page.id;
    strokesRef.current = page.strokes;
    redoStackRef.current = [];
    activeStrokeRef.current = null;
    activePointerIdRef.current = null;
    activePointerTypeRef.current = null;
    setHasStrokes(page.strokes.length > 0);
    setRedoCount(0);
    paperRef.current = page.paper;
    setPaper(page.paper);
    backgroundImageRef.current = null;
    const loadId = ++backgroundLoadRef.current;
    if (page.backgroundImageDataUrl) {
      void loadNotebookImage(page.backgroundImageDataUrl).then((image) => {
        if (loadId !== backgroundLoadRef.current) return;
        backgroundImageRef.current = image;
        flushRedrawRef.current();
      }).catch((error: Error) => {
        if (loadId === backgroundLoadRef.current) setNotebookError(error.message);
      });
    }
    resetViewRef.current();
    requestAnimationFrame(() => {
      resizeCanvasRef.current();
      flushRedrawRef.current();
    });
  }, []);

  const changePage = useCallback((index: number) => {
    if (savingRef.current || loadingNotebook || notebookError || index === pageIndexRef.current) return;
    // Finish any in-progress Pencil stroke before changing the active page.
    if (finishActiveStroke()) notifyStrokeChange();
    snapshotNotebook();
    showNotebookPage(index);
    persistDraft();
  }, [finishActiveStroke, loadingNotebook, notebookError, notifyStrokeChange, persistDraft, showNotebookPage, snapshotNotebook]);

  const addPage = useCallback(() => {
    if (savingRef.current || loadingNotebook || notebookError || notebookRef.current.pages.length >= MAX_NOTEBOOK_PAGES) return;
    finishActiveStroke();
    snapshotNotebook();
    notebookRef.current.pages.push(createNotebookPage(sizeRef.current.w, sizeRef.current.h));
    showNotebookPage(notebookRef.current.pages.length - 1);
    notifyStrokeChange();
    persistDraft();
  }, [finishActiveStroke, loadingNotebook, notebookError, notifyStrokeChange, persistDraft, showNotebookPage, snapshotNotebook]);

  const addPetitionPages = useCallback(() => {
    if (savingRef.current || loadingNotebook || notebookError) return;
    if (finishActiveStroke()) notifyStrokeChange();
    const next = insertPetitionPaper(snapshotNotebook(), pageIndexRef.current, MAX_NOTEBOOK_PAGES, () => crypto.randomUUID());
    if (!next) {
      window.alert("The petition needs four pages. This notepad does not have enough room.");
      return;
    }
    notebookRef.current = next.notebook;
    showNotebookPage(next.index);
    notifyStrokeChange();
    persistDraft();
    dismissActions();
  }, [finishActiveStroke, loadingNotebook, notebookError, notifyStrokeChange, snapshotNotebook, showNotebookPage, persistDraft, dismissActions]);

  // Repaint when the paper style changes (background only; strokes stay).
  useEffect(() => {
    if (!open) return;
    flushRedraw();
  }, [paper, open, flushRedraw]);

  // Safari/iPadOS can still open text-selection or callout UI from long-press
  // gestures unless these native defaults are blocked with non-passive listeners.
  useEffect(() => {
    if (!open) return;
    const root = rootRef.current;
    // Only suppress native gestures on the paper, never on sibling controls.
    // Cancelling touchstart on the wrapper suppresses iPad Safari button clicks.
    const drawingSurfaces = [transformRef.current].filter(Boolean) as HTMLElement[];
    const preventDefault = (event: Event) => event.preventDefault();
    const nonPassive = { passive: false } as AddEventListenerOptions;

    root?.addEventListener("selectstart", preventDefault);
    root?.addEventListener("dragstart", preventDefault);
    root?.addEventListener("contextmenu", preventDefault);

    const preventSingleTouchScroll = (event: Event) => {
      if (!(event instanceof TouchEvent) || !event.touches || event.touches.length >= 2) return;
      event.preventDefault();
    };

    for (const surface of drawingSurfaces) {
      surface.addEventListener("touchstart", preventSingleTouchScroll, nonPassive);
      surface.addEventListener("touchmove", preventSingleTouchScroll, nonPassive);
      surface.addEventListener("gesturestart", preventDefault, nonPassive);
      surface.addEventListener("gesturechange", preventDefault, nonPassive);
      surface.addEventListener("gestureend", preventDefault, nonPassive);
    }

    return () => {
      root?.removeEventListener("selectstart", preventDefault);
      root?.removeEventListener("dragstart", preventDefault);
      root?.removeEventListener("contextmenu", preventDefault);

      for (const surface of drawingSurfaces) {
        surface.removeEventListener("touchstart", preventSingleTouchScroll, nonPassive);
        surface.removeEventListener("touchmove", preventSingleTouchScroll, nonPassive);
        surface.removeEventListener("gesturestart", preventDefault, nonPassive);
        surface.removeEventListener("gesturechange", preventDefault, nonPassive);
        surface.removeEventListener("gestureend", preventDefault, nonPassive);
      }
    };
  }, [open]);

  // Initial size + window resize
  useEffect(() => {
    if (!open) return;
    resizeCanvas();
    const onResize = () => resizeCanvas();
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
    };
  }, [open, resizeCanvas]);

  useEffect(() => {
    if (open) return;
    settledInkRef.current?.release();
    if (redrawFrameRef.current != null) {
      window.cancelAnimationFrame(redrawFrameRef.current);
      redrawFrameRef.current = null;
    }
  }, [open]);

  useEffect(() => () => {
    settledInkRef.current?.release();
    ++backgroundLoadRef.current;
  }, []);

  // Restore a local notebook draft first; otherwise read every editable page from
  // the saved PNG. Freeze drawing until loading completes so ink cannot be replaced.
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    let cancelled = false;
    const draft = draftKey ? loadSketchDraft(draftKey) : null;
    dirtyRef.current = false;
    savedViaButtonRef.current = false;
    setHasChanges(false);
    setNotebookError(null);
    setLoadingNotebook(false);
    setToolbarCollapsed(initialToolbarCollapsed);
    setActionsOpen(false);
    setTool(initialTool);
    setColor(initialColor);
    setSize(initialSize);
    lastDrawToolRef.current = initialTool === "eraser" ? JOURNAL_HANDWRITE_TOOL : initialTool;
    toolPreferencesRef.current = { [initialTool]: { color: initialColor, size: initialSize } };
    penSeenRef.current = strictPalmRejection && palmRejectionRef.current;
    setRulerVisible(false);
    setRulerAngle(0);
    const page = createNotebookPage(sizeRef.current.w || 768, sizeRef.current.h || 1024);
    if (draft && !draft.notebook) {
      page.strokes = draft.strokes.map((stroke) => ({ ...stroke, tool: normalizeInkDrawTool(stroke.tool) }));
      page.paper = draft.paper;
    }
    notebookRef.current = draft?.notebook ?? { version: 1, pages: [page] };
    const restoredIndex = Math.max(0, notebookRef.current.pages.findIndex((p) => p.id === notebookRef.current.activePageId));
    showNotebookPage(restoredIndex);
    if (draft) notifyStrokeChange();
    if (draft?.notebook || (draft?.strokes.length ?? 0) > 0 || !backgroundImageUrl) return () => { cancelled = true; controller.abort(); };

    setLoadingNotebook(true);
    void (async () => {
      try {
        const response = await fetch(backgroundImageUrl, { signal: controller.signal });
        if (!response.ok) throw new Error("The saved notepad could not be loaded. Close it and try again.");
        const blob = await response.blob();
        const notebook = await readNotebookPng(blob);
        if (cancelled) return;
        if (notebook) {
          notebookRef.current = notebook;
        } else {
          const dataUrl = await notebookBlobDataUrl(blob);
          const image = await loadNotebookImage(dataUrl);
          if (cancelled) return;
          const legacyPage = createNotebookPage(image.naturalWidth, image.naturalHeight);
          legacyPage.backgroundImageDataUrl = dataUrl;
          notebookRef.current = { version: 1, pages: [legacyPage] };
        }
        const index = Math.max(0, notebookRef.current.pages.findIndex((p) => p.id === notebookRef.current.activePageId));
        showNotebookPage(index);
      } catch (error) {
        if (!cancelled) setNotebookError(error instanceof Error ? error.message : "The notepad could not be opened.");
      } finally {
        if (!cancelled) setLoadingNotebook(false);
      }
    })();
    return () => { cancelled = true; controller.abort(); };
    // A refreshed preview URL after autosave must never reload an open notebook.
    // Read the source once per editing session, just like the initial pen defaults.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, draftKey, showNotebookPage]);

  useEffect(() => {
    if (!open) return;
    const onMove = (e: PointerEvent) => {
      const drag = rulerDragRef.current;
      if (!drag) return;
      const wrap = wrapperRef.current;
      if (!wrap) return;
      const rect = wrap.getBoundingClientRect();
      if (drag.mode === "move") {
        setRulerCenter({ x: e.clientX - rect.left, y: e.clientY - rect.top });
      } else if (drag.mode === "rotate" && drag.startAngle != null && drag.startPointerAngle != null) {
        const cx = rulerCenter.x + rect.left;
        const cy = rulerCenter.y + rect.top;
        const pointerAngle = (Math.atan2(e.clientY - cy, e.clientX - cx) * 180) / Math.PI;
        setRulerAngle(drag.startAngle + (pointerAngle - drag.startPointerAngle));
      }
    };
    const onUp = () => {
      rulerDragRef.current = null;
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [open, rulerCenter.x, rulerCenter.y]);

  const flushPendingPersistence = useCallback(() => {
    clearTimers();
    if (dirtyRef.current && !savedViaButtonRef.current) persistDraft();
  }, [clearTimers, persistDraft]);
  const flushPendingRef = useRef(flushPendingPersistence);
  flushPendingRef.current = flushPendingPersistence;

  useEffect(() => {
    if (!open) return;
    const onHide = () => flushPendingRef.current();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onHide);
      flushPendingRef.current();
    };
  }, [open]);

  const finalizeClose = useCallback(async () => {
    if (finishActiveStroke()) notifyStrokeChange();
    flushPendingPersistence();
    if (!savedViaButtonRef.current && dirtyRef.current) {
      try {
        await flushAutosave({ throwOnError: true });
        if (dirtyRef.current && onUnsavedExit) {
          const file = await exportPngFile();
          if (file) await onUnsavedExit(file);
        }
      } catch (error) {
        window.alert(`Your notepad is still open. Please try Save again. ${error instanceof Error ? error.message : "It could not be attached."}`);
        return;
      }
    }
    savedViaButtonRef.current = false;
    onClose();
  }, [exportPngFile, finishActiveStroke, flushAutosave, flushPendingPersistence, notifyStrokeChange, onClose, onUnsavedExit]);

  const requestClose = useCallback(() => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    void finalizeClose().finally(() => {
      savingRef.current = false;
      setSaving(false);
    });
  }, [finalizeClose]);

  // Esc to close
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) {
        if (actionsOpen) {
          e.preventDefault();
          dismissActions();
        } else requestClose();
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        if (e.shiftKey) handleRedo();
        else handleUndo();
        e.preventDefault();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, requestClose, actionsOpen, dismissActions]);

  const getPoint = (canvas: HTMLCanvasElement, e: React.PointerEvent | PointerEvent): Point => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / (pageScaleRef.current * viewScaleRef.current),
      y: (e.clientY - rect.top) / (pageScaleRef.current * viewScaleRef.current),
      p: normalizeInkPressure(e.pressure, e.pointerType),
      ...(e.pointerType === "pen" && Number.isFinite(e.tiltX) && Number.isFinite(e.tiltY)
        ? { tilt: Math.min(90, Math.hypot(e.tiltX, e.tiltY)) } : {}),
    };
  };

  const maybeSnapPoint = useCallback(
    (pt: Point): Point => {
      const next = !rulerVisible || !snapToRuler ? pt : { ...projectPointOntoRuler(pt.x, pt.y, rulerCenter.x / pageScaleRef.current, rulerCenter.y / pageScaleRef.current, rulerAngle), p: pt.p };
      const page = notebookRef.current.pages[pageIndexRef.current];
      return page.templateId ? { ...next, x: Math.min(page.width, Math.max(0, next.x)), y: Math.min(page.height, Math.max(0, next.y)) } : next;
    },
    [rulerVisible, snapToRuler, rulerCenter.x, rulerCenter.y, rulerAngle],
  );

  const resolveDrawTool = useCallback((): InkDrawTool => {
    if (tool === "ruler" || tool === "lasso") return lastDrawToolRef.current;
    return tool;
  }, [tool]);

  const handleToolChange = useCallback((next: InkTool) => {
    if (savingRef.current) return;
    if (tool !== "ruler" && tool !== "lasso") {
      toolPreferencesRef.current[tool] = { color, size };
    }
    if (next === "ruler") {
      setRulerVisible((visible) => !visible);
      setTool(rulerVisible ? lastDrawToolRef.current : "ruler");
      return;
    }
    setTool(next);
    if (next !== "lasso") {
      if (next !== "eraser") lastDrawToolRef.current = next;
      const remembered = toolPreferencesRef.current[next];
      const preset = INK_TOOL_PRESETS[next];
      setSize(remembered?.size ?? preset.defaultSize);
      setColor(remembered?.color ?? preset.defaultColor ?? color);
    }
  }, [color, rulerVisible, size, tool]);

  const handleColorChange = (next: string) => {
    if (savingRef.current) return;
    if (tool === "eraser" || tool === "lasso") handleToolChange(lastDrawToolRef.current);
    setColor(next);
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || loadingNotebook || notebookError || savingRef.current) return;
    if (e.pointerType === "pen") penSeenRef.current = true;

    if (palmRejectionRef.current && e.pointerType === "touch") {
      e.preventDefault();
      return;
    }

    const rawPoint = getPoint(canvas, e);
    const currentPage = notebookRef.current.pages[pageIndexRef.current];
    if (currentPage.templateId && (rawPoint.x < 0 || rawPoint.y < 0 || rawPoint.x > currentPage.width || rawPoint.y > currentPage.height)) return;
    const pt = maybeSnapPoint(rawPoint);

    if (tool === "ruler") {
      setRulerCenter({ x: pt.x, y: pt.y });
      setRulerVisible(true);
      e.preventDefault();
      return;
    }

    if (tool === "lasso") {
      lassoPointsRef.current = [pt];
      canvas.setPointerCapture(e.pointerId);
      activePointerIdRef.current = e.pointerId;
      e.preventDefault();
      return;
    }

    if (activePointerIdRef.current != null) {
      const takeover =
        e.pointerType === "pen" && activePointerTypeRef.current === "touch";
      if (!takeover) return;
      try {
        canvas.releasePointerCapture(activePointerIdRef.current);
      } catch {
        /* noop */
      }
      activeStrokeRef.current = null;
    }
    canvas.setPointerCapture(e.pointerId);
    activePointerIdRef.current = e.pointerId;
    activePointerTypeRef.current = e.pointerType;
    const drawTool = resolveDrawTool();
    clearPrediction();
    activeStrokeRef.current = {
      tool: drawTool,
      color: drawTool === "highlighter" ? color : color,
      size,
      points: [pt],
      ...(isRefinableTool(drawTool) ? { refinement: rulerVisible && snapToRuler ? "off" : refinement } : {}),
    };
    redoStackRef.current = [];
    setRedoCount(0);
    redraw();
    e.preventDefault();
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (tool === "lasso" && lassoPointsRef.current.length > 0) {
      const pt = maybeSnapPoint(getPoint(canvas, e));
      lassoPointsRef.current.push(pt);
      scheduleRedraw();
      e.preventDefault();
      return;
    }

    const stroke = activeStrokeRef.current;
    if (!stroke) return;
    const events = typeof e.nativeEvent.getCoalescedEvents === "function"
      ? e.nativeEvent.getCoalescedEvents()
      : [];

    if (events.length > 0) {
      for (const ev of events) {
        const point = maybeSnapPoint(getPoint(canvas, ev));
        if (Number.isFinite(point.x) && Number.isFinite(point.y)) stroke.points.push(point);
      }
    }
    const current = maybeSnapPoint(getPoint(canvas, e));
    const latest = stroke.points.at(-1);
    if (Number.isFinite(current.x) && Number.isFinite(current.y) &&
      (!latest || current.x !== latest.x || current.y !== latest.y || current.p !== latest.p || current.tilt !== latest.tilt)) {
      stroke.points.push(current);
    }
    clearPrediction();
    if (e.pointerType === "pen" && !rulerVisible && isRefinableTool(stroke.tool) &&
      typeof e.nativeEvent.getPredictedEvents === "function") {
      const points = previewPredictedInk(stroke, e.nativeEvent.getPredictedEvents(), e.nativeEvent.timeStamp,
        (event) => getPoint(canvas, event), 12 / (pageScaleRef.current * viewScaleRef.current));
      if (points.length) {
        predictedInkRef.current = { stroke, points };
        predictionTimerRef.current = window.setTimeout(() => {
          clearPrediction();
          if (activeStrokeRef.current === stroke) scheduleRedraw();
        }, 32);
      }
    }
    scheduleRedraw();
    e.preventDefault();
  };

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    clearPrediction();
    const canvas = canvasRef.current;
    if (canvas) {
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        /* noop */
      }
    }
    activePointerIdRef.current = null;
    activePointerTypeRef.current = null;
    if (tool === "lasso" && lassoPointsRef.current.length > 2) {
      const xs = lassoPointsRef.current.map((p) => p.x);
      const ys = lassoPointsRef.current.map((p) => p.y);
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const minY = Math.min(...ys);
      const maxY = Math.max(...ys);
      strokesRef.current = strokesRef.current.filter((s) => {
        const hit = s.points.some(
          (p) => p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY,
        );
        return !hit;
      });
      setHasStrokes(strokesRef.current.length > 0);
      lassoPointsRef.current = [];
      notifyStrokeChange();
      flushRedraw();
      e.preventDefault();
      return;
    }
    lassoPointsRef.current = [];

    const stroke = activeStrokeRef.current;
    if (stroke && canvas && e.type !== "pointercancel" && Number.isFinite(e.clientX) && Number.isFinite(e.clientY)) {
      const endpoint = maybeSnapPoint(getPoint(canvas, e));
      const last = stroke.points[stroke.points.length - 1];
      if (last && Math.hypot(endpoint.x - last.x, endpoint.y - last.y) > 0.05) {
        stroke.points.push({ ...endpoint, p: last.p });
      }
    }
    activeStrokeRef.current = null;
    if (stroke && stroke.points.length > 0) {
      strokesRef.current.push(alignCompletedHandwriting({ ...stroke, tool: normalizeInkDrawTool(stroke.tool) }, strokesRef.current));
      setHasStrokes(true);
      notifyStrokeChange();
    }
    flushRedraw();
    e.preventDefault();
  };

  const handleUndo = () => {
    if (savingRef.current) return;
    const popped = strokesRef.current.pop();
    if (popped) {
      redoStackRef.current.push(popped);
      setHasStrokes(strokesRef.current.length > 0);
      setRedoCount(redoStackRef.current.length);
      redraw();
      notifyStrokeChange();
    }
  };

  const handleRedo = () => {
    if (savingRef.current) return;
    const popped = redoStackRef.current.pop();
    if (popped) {
      strokesRef.current.push(popped);
      setHasStrokes(true);
      setRedoCount(redoStackRef.current.length);
      redraw();
      notifyStrokeChange();
    }
  };

  const handleClear = () => {
    if (savingRef.current) return;
    if (strokesRef.current.length === 0 && !backgroundImageRef.current) return;
    if (!window.confirm("Clear this notepad page? Your other pages will stay.")) return;
    delete notebookRef.current.pages[pageIndexRef.current].backgroundImageDataUrl;
    backgroundImageRef.current = null;
    strokesRef.current = [];
    redoStackRef.current = [];
    setHasStrokes(false);
    setRedoCount(0);
    redraw();
    notifyStrokeChange();
  };

  const handleSave = async () => {
    if (savingRef.current || loadingNotebook || notebookError || (!hasChanges && !notebookHasContent(snapshotNotebook()))) return;
    if (finishActiveStroke()) notifyStrokeChange();
    // Save the exact latest snapshot before marking it saved. Otherwise a
    // <400ms final stroke could leave a stale local draft ahead of the new file.
    persistDraft();
    savingRef.current = true;
    setSaving(true);
    clearTimers();
    try {
      await flushAutosave();
      const file = await exportPngFile();
      if (!file) throw new Error("Could not export notepad");
      savedViaButtonRef.current = true;
      await onSave(file);
      if (draftKey && clearDraftOnSave) clearSketchDraft(draftKey);
      await finalizeClose();
    } catch (err) {
      savedViaButtonRef.current = false;
      console.error("handwritten save error", err);
      window.alert(`Couldn't save handwritten note: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const touchDistance = (touches: React.TouchList | TouchList) => {
    const a = touches[0];
    const b = touches[1];
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  };

  const handleWrapTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (disableViewZoom) return;
    if (!e.touches || e.touches.length !== 2) return;
    if (activePointerTypeRef.current === "touch") {
      activeStrokeRef.current = null;
      activePointerIdRef.current = null;
      activePointerTypeRef.current = null;
      flushRedraw();
    }
    const dist = touchDistance(e.touches);
    pinchRef.current = {
      dist,
      scale: viewScaleRef.current,
      panX: viewPanRef.current.x,
      panY: viewPanRef.current.y,
      midX: (e.touches[0].clientX + e.touches[1].clientX) / 2,
      midY: (e.touches[0].clientY + e.touches[1].clientY) / 2,
    };
    e.preventDefault();
  };

  const handleWrapTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (disableViewZoom) return;
    const pinch = pinchRef.current;
    if (!pinch || !e.touches || e.touches.length !== 2) return;
    const dist = touchDistance(e.touches);
    const nextScale = clampViewScale(pinch.scale * (dist / pinch.dist));
    const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
    const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
    setViewScale(nextScale);
    setViewPan({
      x: pinch.panX + (midX - pinch.midX),
      y: pinch.panY + (midY - pinch.midY),
    });
    e.preventDefault();
  };

  const handleWrapTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (disableViewZoom) return;
    if (!e.touches || e.touches.length < 2) pinchRef.current = null;
  };

  if (!open) return null;

  const lastStroke = strokesRef.current.at(-1);
  const canRestoreLast = Boolean(lastStroke && isRefinableTool(lastStroke.tool) && lastStroke.refinement !== undefined && lastStroke.refinement !== "off");
  const canSave = !loadingNotebook && !notebookError && (hasChanges || hasStrokes || Boolean(activeStrokeRef.current?.points.length) || notebookHasContent(notebookRef.current));
  const inkToolsAvailable = !loadingNotebook && !notebookError;
  const pageActionsDisabled = saving || !inkToolsAvailable;
  const actionClass = "flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-35";
  const actionsTrigger = (
    <button
      ref={actionsButtonRef}
      type="button"
      aria-label="Notepad menu"
      aria-expanded={actionsOpen}
      aria-controls={actionsOpen ? actionsId : undefined}
      title="Notepad menu"
      onClick={() => {
        // Keep the menu above the compact dock, even when the full tools wrap.
        setToolbarCollapsed(true);
        setActionsOpen((value) => !value);
      }}
      className={cn(
        "pointer-events-auto grid h-12 w-12 shrink-0 place-items-center rounded-full border border-white/90 bg-white/85 text-slate-700 shadow-md backdrop-blur-[32px] transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
        actionsOpen && "ring-2 ring-[#3676B4]/70",
      )}
      style={{ touchAction: "manipulation" }}
    >
      <Menu className="h-5 w-5" aria-hidden />
    </button>
  );
  const surface = (
    <div
      ref={rootRef}
      role={isInline ? undefined : "dialog"}
      aria-modal={isInline ? undefined : true}
      aria-label={isInline ? undefined : "Handwritten"}
      tabIndex={-1}
      data-notepad=""
      className={cn("flex w-full select-none flex-col overflow-hidden outline-none text-slate-800", isInline ? "relative h-full min-h-0 flex-1" : "fixed inset-0 z-[80]")}
      style={{
        height: isInline ? undefined : "100dvh",
        background: canvasBackground(paper, false),
        WebkitUserSelect: "none",
        WebkitTouchCallout: "none",
        touchAction: "manipulation",
        overscrollBehavior: "none",
      }}
      onContextMenu={(event) => event.preventDefault()}
    >
      {!inkToolsAvailable ? (
        <div className="pointer-events-none absolute bottom-[calc(env(safe-area-inset-bottom,0px)+0.75rem)] left-[max(0.75rem,env(safe-area-inset-left,0px))] z-[55]">
          {actionsTrigger}
        </div>
      ) : null}
      {actionsOpen ? (
        <div
          className="pointer-events-none absolute inset-x-0 top-2 bottom-[calc(env(safe-area-inset-bottom,0px)+4.25rem)] z-[60] flex items-end px-[max(0.75rem,env(safe-area-inset-left,0px))]"
        >
          <div
            ref={actionsPanelRef}
            id={actionsId}
            role="region"
            aria-label="Notepad actions"
            className="pointer-events-auto max-h-full w-60 max-w-full overflow-y-auto rounded-2xl border border-white/90 bg-white/95 p-1.5 shadow-[0_12px_40px_rgba(0,0,0,0.16)] backdrop-blur-xl"
            style={{ touchAction: "pan-y" }}
          >
            <div className="px-3 py-2 text-xs font-medium text-slate-500" aria-live="polite">Page {pageIndex + 1} of {pageCount}</div>
            <button type="button" onClick={() => { changePage(pageIndex - 1); dismissActions(); }} disabled={pageIndex === 0 || pageActionsDisabled} className={actionClass}>
              <ChevronLeft className="h-5 w-5" aria-hidden /> Previous page
            </button>
            <button type="button" onClick={() => { changePage(pageIndex + 1); dismissActions(); }} disabled={pageIndex >= pageCount - 1 || pageActionsDisabled} className={actionClass}>
              <ChevronRight className="h-5 w-5" aria-hidden /> Next page
            </button>
            <button type="button" onClick={() => { addPage(); dismissActions(); }} disabled={pageCount >= MAX_NOTEBOOK_PAGES || pageActionsDisabled} className={cn(actionClass, "text-blue-600")}>
              <Plus className="h-5 w-5" aria-hidden /> Add page
            </button>
            <button type="button" onClick={addPetitionPages} disabled={pageActionsDisabled} className={cn(actionClass, "text-blue-600")}>
              <FileText className="h-5 w-5" aria-hidden /> Kingdom Faith Petition
            </button>
            {onInsertTimestamp ? (
              <button type="button" onClick={() => { onInsertTimestamp(); dismissActions(); }} disabled={saving} className={actionClass}>
                <Clock className="h-5 w-5" aria-hidden /> Timestamp
              </button>
            ) : null}
            <div className="my-1 border-t border-slate-200" />
            <div className="px-2 py-2" role="group" aria-label="Smart Handwriting">
              <div className="text-sm font-medium">Smart Handwriting</div>
              <p className="mt-0.5 text-xs text-slate-500">Smooth ink and gently align nearby letter shapes. Original strokes stay saved.</p>
              <div className="mt-2 grid grid-cols-2 gap-1">
                {HANDWRITING_LEVELS.map((level) => (
                  <button key={level} type="button" aria-pressed={refinement === level}
                    disabled={pageActionsDisabled}
                    className={cn("min-h-10 rounded-lg border text-xs capitalize", refinement === level ? "border-blue-300 bg-blue-50 text-blue-700" : "border-slate-200 bg-white")}
                    onClick={() => { setRefinement(level); saveHandwritingRefinement(level); }}>
                    {level[0].toUpperCase() + level.slice(1)}
                  </button>
                ))}
              </div>
              <button type="button" disabled={pageActionsDisabled || !canRestoreLast}
                className="mt-1 min-h-9 w-full rounded-lg text-left text-xs text-blue-700 disabled:opacity-35"
                onClick={() => {
                  const last = strokesRef.current.at(-1);
                  if (!last || savingRef.current || activeStrokeRef.current || !isRefinableTool(last.tool) || last.refinement === undefined) return;
                  strokesRef.current = [...strokesRef.current.slice(0, -1), { ...last, refinement: "off", handwritingAlignment: undefined }];
                  redoStackRef.current = [];
                  setRedoCount(0);
                  notifyStrokeChange();
                  flushRedraw();
                  dismissActions();
                }}>Restore last stroke shape</button>
            </div>
            <div className="my-1 border-t border-slate-200" />
            <button type="button" onClick={() => void handleSave()} disabled={!canSave || saving} className={cn(actionClass, "font-medium text-blue-600")}>
              {saving ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Save className="h-5 w-5" aria-hidden />} Save notepad
            </button>
            <button type="button" onClick={requestClose} disabled={saving} aria-label={isInline ? "Back to typed journal" : "Close handwritten"} className={actionClass}>
              {isInline ? <Keyboard className="h-5 w-5" aria-hidden /> : <X className="h-5 w-5" aria-hidden />}
              {isInline ? "Back to typed journal" : "Exit notepad"}
            </button>
          </div>
        </div>
      ) : null}
      {journalPageHeader || journalTimestampStrip ? <div className="shrink-0">{journalPageHeader}{journalTimestampStrip}</div> : null}
      {inlineTitle ? <span className="sr-only">{inlineTitle}</span> : null}
      <input ref={customColorRef} type="color" className="sr-only" value={color} onChange={(event) => handleColorChange(event.target.value)} aria-hidden tabIndex={-1} />
      <div
        ref={wrapperRef}
        className="relative min-h-0 w-full flex-1 overflow-hidden"
        style={{ WebkitUserSelect: "none", WebkitTouchCallout: "none" }}
      >
        <div
          ref={transformRef}
          className="relative h-full w-full"
          style={{ transform: `translate(${viewPan.x}px, ${viewPan.y}px) scale(${viewScale})`, transformOrigin: "0 0", touchAction: "none" }}
          onTouchStart={handleWrapTouchStart}
          onTouchMove={handleWrapTouchMove}
          onTouchEnd={handleWrapTouchEnd}
          onTouchCancel={handleWrapTouchEnd}
        >
          <SketchRulerOverlay
            visible={rulerVisible}
            centerX={rulerCenter.x}
            centerY={rulerCenter.y}
            angleDeg={rulerAngle}
            lengthPx={rulerLength}
            isNightMode={false}
            onPointerDown={(event) => {
              const rect = wrapperRef.current?.getBoundingClientRect();
              if (!rect) return;
              rulerDragRef.current = { mode: "move" };
              setRulerCenter({ x: event.clientX - rect.left, y: event.clientY - rect.top });
              event.preventDefault();
            }}
            onRotatePointerDown={(event) => {
              const rect = wrapperRef.current?.getBoundingClientRect();
              if (!rect) return;
              const angle = Math.atan2(event.clientY - rulerCenter.y - rect.top, event.clientX - rulerCenter.x - rect.left) * 180 / Math.PI;
              rulerDragRef.current = { mode: "rotate", startAngle: rulerAngle, startPointerAngle: angle };
              event.preventDefault();
            }}
          />
          <canvas
            ref={canvasRef}
            aria-label="Notepad writing surface"
            className="block h-full w-full touch-none select-none"
            style={{ touchAction: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none", cursor: tool === "eraser" ? "cell" : "crosshair" }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          />
        </div>
        {!loadingNotebook && !notebookError ? <fieldset disabled={saving} className="contents"><SketchInkToolbar
          isNightMode={false}
          collapsed={toolbarCollapsed}
          onCollapsedChange={(collapsed) => {
            setToolbarCollapsed(collapsed);
            if (!collapsed) setActionsOpen(false);
          }}
          tabletPortrait={tabletPortrait}
          collapsedAnchor="start"
          floatOverPaper
          placement={toolbarPlacement}
          tool={tool}
          quickPenTool={lastDrawToolRef.current}
          notepadActions={<div className="pointer-events-auto flex items-center gap-2">{actionsTrigger}<button type="button" aria-label="Add Kingdom Faith Petition template" title="Add Kingdom Faith Petition template" onClick={addPetitionPages} disabled={pageActionsDisabled} className="flex h-12 shrink-0 items-center gap-1.5 rounded-full border border-white/90 bg-white/90 px-3 text-xs font-semibold text-slate-700 shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-50"><FileText className="h-4 w-4" aria-hidden /> <span>Petition</span></button></div>}
          color={color}
          size={size}
          penColors={penColors}
          paper={paper}
          hasStrokes={hasStrokes || Boolean(backgroundImageRef.current)}
          redoCount={redoCount}
          drawWithFinger={drawWithFinger}
          rulerVisible={rulerVisible}
          snapToRuler={snapToRuler}
          onToolChange={handleToolChange}
          onColorChange={handleColorChange}
          onSizeChange={setSize}
          onPaperChange={handlePaperChange}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onClear={handleClear}
          onDrawWithFingerChange={(value) => setPalmRejection(!value)}
          onSnapToRulerChange={setSnapToRuler}
          customColorInputRef={customColorRef}
        /></fieldset> : null}
        {loadingNotebook ? <div role="status" className="absolute inset-0 grid place-items-center bg-[#fff9c4]/80"><span className="flex items-center gap-2 rounded-full bg-white/85 px-5 py-3 text-sm shadow-sm"><Loader2 className="h-4 w-4 animate-spin" />Opening notepad…</span></div> : null}
        {notebookError ? <div role="alert" className="absolute inset-x-4 top-20 mx-auto max-w-md rounded-2xl bg-white/95 p-4 text-sm shadow-lg">{notebookError}</div> : null}
      </div>
    </div>
  );
  return isInline ? surface : createPortal(surface, document.body);
}
