import type { JournalCaptionPreview } from "@/lib/journal/journalCaptionPreview";
import { Ear, Loader2, Trash2, X } from "lucide-react";
import { JournalSketchInline, type JournalSketchPhoto } from "@/components/journal/JournalSketchInline";
import InlineJournalChatTranscript from "@/components/journal/InlineJournalChatTranscript";
import JournalLiveChatCollapsible from "@/components/journal/JournalLiveChatCollapsible";
import { DictInterimPreview } from "@/components/journal/DictInterimPreview";
import { PolishedTextarea } from "@/components/writing/PolishedTextarea";
import { Label } from "@/components/ui/label";
import { ENTRY_KIND_META } from "@/lib/journal/entryKinds";
import { SpiritListeningQuestionBank } from "@/components/journal/SpiritListeningQuestionBank";
import { JournalEntrySummaryBlock } from "@/components/journal/JournalEntrySummaryBlock";
import JournalBodyWithVideos from "@/components/journal/JournalBodyWithVideos";
import type { JournalVideoRow } from "@/lib/journal/videos";
import { LISTENING_SECTIONS, type ListeningSectionKey, type ListeningSections } from "@/lib/journal/listeningEntry";
import type { InlineChatTurn } from "@/lib/journal/inlineJournalChat";
import type { ActiveInlineMarker } from "@/lib/journal/inlineMarkers";
import type { JournalMarkerSuggestion } from "@/hooks/useJournalBodyMarkers";
import {
  useEffect,
  useMemo,
  useRef,
  useLayoutEffect,
  type MutableRefObject,
  type RefObject,
} from "react";
import { useJournalEntryTextareaAutosize, resizeJournalTextarea } from "@/hooks/useJournalEntryTextareaAutosize";
import { useJournalPrivacyBlurStore } from "@/lib/journal/journalPrivacyBlurStore";
import { NewJournalEntryPhotoSuggestion } from "@/components/journal/new-entry/NewJournalEntryPhotoSuggestion";
import { JournalMarkerMenu } from "@/components/journal/JournalMarkerMenu";
import { cn } from "@/lib/utils";

type PhotoItem = { id: string; storage_path: string; url?: string };

function useFilePreviewUrls(files: File[]): Map<File, string> {
  const urls = useMemo(
    () => new Map(files.map((file) => [file, URL.createObjectURL(file)])),
    [files],
  );
  useEffect(
    () => () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
    },
    [urls],
  );
  return urls;
}

interface NewJournalEntryBodyEditorProps {
  editId?: string;
  isListening: boolean;
  inlineChatMode: boolean;
  bodyFocused?: boolean;
  showLocationMap?: boolean;
  body: string;
  videoCaptionPreview?: JournalCaptionPreview | null;
  onBodyChange: (value: string, cursor?: number) => void;
  summary?: string;
  onSummaryChange?: (value: string) => void;
  videoSummarizing?: boolean;
  onBodyKeyDown?: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  onBodySelect?: (e: React.SyntheticEvent<HTMLTextAreaElement>) => void;
  bodyPlaceholder: string;
  markerMenu?: {
    marker: ActiveInlineMarker | null;
    suggestions: JournalMarkerSuggestion[];
    activeIndex: number;
    setActiveIndex: (index: number) => void;
    dismiss: () => void;
  };
  onMarkerPick?: (suggestion: JournalMarkerSuggestion) => void;
  listeningSections: ListeningSections;
  setListeningSection: (key: ListeningSectionKey, value: string) => void;
  onUseSpiritQuestion?: (question: string) => void;
  chatScrollRef: RefObject<HTMLDivElement | null>;
  chatBottomRef: RefObject<HTMLDivElement | null>;
  chatTurns: InlineChatTurn[];
  aiBusy: boolean;
  streamingAssistantId?: string | null;
  dictInterim: string;
  dictationFormatting?: boolean;
  existingSketches: PhotoItem[];
  existingAttachments: PhotoItem[];
  pendingSketches: File[];
  pendingAttachments: File[];
  bodyTextareaRef?: MutableRefObject<HTMLTextAreaElement | null>;
  onBodyFocus?: () => void;
  onBodyBlur?: () => void;
  onOpenSketch: (sketch?: JournalSketchPhoto) => void;
  onRemoveExistingPhoto: (photoId: string, storage_path: string) => void;
  onRemovePendingFile: (file: File) => void;
  showPhotoSuggestion?: boolean;
  onAddPhotos?: () => void;
  onTakePhoto?: () => void;
  onDismissPhotoSuggestion?: () => void;
  videos?: JournalVideoRow[];
  onRemoveVideo?: (id: string, storagePath: string) => void;
  onCaretChange?: (offset: number) => void;
}

export function NewJournalEntryBodyEditor({
  editId,
  isListening,
  inlineChatMode,
  bodyFocused = false,
  showLocationMap = false,
  body,
  videoCaptionPreview,
  onBodyChange,
  summary = "",
  onSummaryChange,
  videoSummarizing = false,
  onBodyKeyDown,
  onBodySelect,
  bodyPlaceholder,
  markerMenu,
  onMarkerPick,
  listeningSections,
  setListeningSection,
  onUseSpiritQuestion,
  chatScrollRef,
  chatBottomRef,
  chatTurns,
  aiBusy,
  streamingAssistantId = null,
  dictInterim,
  dictationFormatting = false,
  existingSketches,
  existingAttachments,
  pendingSketches,
  pendingAttachments,
  bodyTextareaRef,
  onBodyFocus,
  onBodyBlur,
  onOpenSketch,
  onRemoveExistingPhoto,
  onRemovePendingFile,
  showPhotoSuggestion = false,
  onAddPhotos,
  onTakePhoto,
  onDismissPhotoSuggestion,
  videos = [],
  onRemoveVideo,
  onCaretChange,
}: NewJournalEntryBodyEditorProps) {
  const localBodyRef = useRef<HTMLTextAreaElement>(null);
  const bodyRef = bodyTextareaRef ?? localBodyRef;
  const privacyBlurEnabled = useJournalPrivacyBlurStore((s) => s.journalPrivacyBlurEnabled);
  const previewFiles = useMemo(
    () => [...pendingSketches, ...pendingAttachments],
    [pendingAttachments, pendingSketches],
  );
  const previewUrls = useFilePreviewUrls(previewFiles);
  useJournalEntryTextareaAutosize(bodyRef, body);

  useLayoutEffect(() => {
    const el = bodyRef.current;
    if (el) resizeJournalTextarea(el);
  }, [body, bodyFocused, privacyBlurEnabled, bodyRef]);

  if (isListening) {
    return (
      <section
        className="mt-2 rounded-xl border border-amber-200/70 bg-amber-50/70 p-3 dark:border-amber-700/40 dark:bg-amber-900/20"
        aria-label="Listening entry"
      >
        <div className="mb-3 flex items-start gap-3">
          <div className="rounded-full border border-amber-300 bg-amber-100/80 p-2 text-amber-700 dark:border-amber-600 dark:bg-amber-800/40 dark:text-amber-200">
            <Ear className="h-4 w-4" aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-medium leading-tight">Listening — heard from God</div>
            <p className="mt-0.5 text-xs leading-snug text-muted-foreground">
              {ENTRY_KIND_META.listening.shortHint}
            </p>
          </div>
        </div>
        {onUseSpiritQuestion ? (
          <SpiritListeningQuestionBank onUseQuestion={onUseSpiritQuestion} className="mb-4" />
        ) : null}
        <div className="space-y-4">
          {LISTENING_SECTIONS.map((section) => (
            <div key={section.key} className="rounded-lg border border-border bg-background/80 p-3">
              <Label
                htmlFor={`listening-${section.key}`}
                className="text-[11px] uppercase tracking-wider text-muted-foreground"
              >
                {section.label}
              </Label>
              <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground/85">{section.hint}</p>
              <PolishedTextarea
                polishResetKey={section.key}
                id={`listening-${section.key}`}
                value={listeningSections[section.key]}
                onChange={(e) => setListeningSection(section.key, e.target.value)}
                onFocus={onBodyFocus}
                onBlur={onBodyBlur}
                rows={section.rows}
                placeholder={section.placeholder}
                className="mt-2 font-sans text-base leading-relaxed md:text-[15px]"
              />
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (inlineChatMode) {
    return (
      <InlineJournalChatTranscript
        scrollRef={chatScrollRef}
        bottomRef={chatBottomRef}
        turns={chatTurns}
        aiBusy={aiBusy}
        streamingAssistantId={streamingAssistantId}
        seedUserText={body}
        dictInterim={dictInterim}
        className="flex-1 -mx-3 sm:-mx-5 px-3 sm:px-5 overflow-y-auto"
      />
    );
  }

  return (
    <>
      <JournalEntrySummaryBlock
        summary={summary}
        onSummaryChange={onSummaryChange}
        summarizing={videoSummarizing}
        alwaysShow={videos.length > 0}
        showFullTextLabel={Boolean(summary.trim())}
        className="mb-3"
      />
      <div
        className={cn(
          "relative",
          !videoCaptionPreview && !body.trim() && !bodyFocused && !showLocationMap && "min-h-[32dvh]",
        )}
      >
        {!videoCaptionPreview && !body.trim() && !videos.length ? (
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-3 z-0 text-[16px] leading-relaxed text-muted-foreground/55"
          >
            {bodyPlaceholder}
          </span>
        ) : null}
        {videos.length > 0 || videoCaptionPreview ? (
          <JournalBodyWithVideos
            body={body}
            videos={videos}
            captionPreview={videoCaptionPreview}
            polishResetKey={editId ?? "journal-new"}
            bodyClassName="relative z-[1] mt-1 block min-h-0 resize-none overflow-hidden border-0 bg-transparent px-0 py-2 font-sans text-[16px] leading-relaxed whitespace-pre-wrap shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
            onBodyChange={(next, cursor) => onBodyChange(next, cursor)}
            onCaretChange={onCaretChange}
            onBodyFocus={onBodyFocus}
            onBodyBlur={() => {
              markerMenu?.dismiss();
              onBodyBlur?.();
            }}
            onRemoveVideo={onRemoveVideo}
          />
        ) : (
          <PolishedTextarea
            ref={bodyRef}
            polishResetKey={editId ?? "journal-new"}
            value={body}
            onChange={(e) =>
              onBodyChange(e.target.value, e.target.selectionStart ?? e.target.value.length)
            }
            onKeyDown={onBodyKeyDown}
            onSelect={onBodySelect}
            onFocus={() => {
              requestAnimationFrame(() => {
                const el = bodyRef.current;
                if (el) resizeJournalTextarea(el);
              });
              onBodyFocus?.();
            }}
            onBlur={() => {
              markerMenu?.dismiss();
              onBodyBlur?.();
            }}
            aria-label="Journal entry"
            className={cn(
              "relative z-[1] mt-1 block min-h-0 resize-none overflow-hidden border-0 bg-transparent px-0 py-2 font-sans text-[16px] leading-relaxed shadow-none focus-visible:ring-0 focus-visible:ring-offset-0",
            )}
          />
        )}
        {!videoCaptionPreview && videos.length === 0 && markerMenu ? (
          <JournalMarkerMenu
            marker={markerMenu.marker}
            suggestions={markerMenu.suggestions}
            activeIndex={markerMenu.activeIndex}
            onPick={(suggestion) => onMarkerPick?.(suggestion)}
            onHover={markerMenu.setActiveIndex}
            className="absolute left-0 top-full mt-1 w-full max-w-sm"
          />
        ) : null}
      </div>
      <DictInterimPreview
        text={dictInterim}
        className="text-sm italic leading-relaxed text-muted-foreground/80"
      />
      {dictationFormatting ? (
        <p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          Formatting dictation…
        </p>
      ) : null}
      {showPhotoSuggestion && onAddPhotos && onTakePhoto && onDismissPhotoSuggestion ? (
        <NewJournalEntryPhotoSuggestion
          className="mt-3"
          onAddPhotos={onAddPhotos}
          onTakePhoto={onTakePhoto}
          onDismiss={onDismissPhotoSuggestion}
        />
      ) : null}
      {chatTurns.length > 0 ? (
        <JournalLiveChatCollapsible turns={chatTurns} className="mt-4" />
      ) : null}
      {existingSketches.length > 0 ? (
        <JournalSketchInline
          sketches={existingSketches}
          className="mt-4"
          onOpenSketch={onOpenSketch}
          onRemove={onRemoveExistingPhoto}
        />
      ) : null}
      {pendingSketches.length > 0 ? (
        <div className="mt-4 space-y-3">
          {pendingSketches.map((f, i) => (
            <div
              key={`${f.name}-${i}`}
              className="group relative overflow-hidden rounded-xl border border-border/60 bg-white shadow-sm"
            >
              <button type="button" onClick={() => onOpenSketch()} className="block w-full" aria-label="Open notepad">
                <img
                  src={previewUrls.get(f)}
                  alt="Notepad page preview"
                  className="w-full max-h-[min(72vh,640px)] object-contain bg-[#fff4b8]"
                />
              </button>
              <button
                type="button"
                onClick={() => onRemovePendingFile(f)}
                className="absolute top-2 right-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white"
                aria-label="Remove handwritten note"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      ) : null}
      {(existingAttachments.length > 0 || pendingAttachments.length > 0) && (
        <div className="mt-3 flex flex-wrap gap-2">
          {existingAttachments.map((p) => (
            <div key={p.id} className="relative w-20 h-20 rounded-lg overflow-hidden border border-border group">
              {p.url ? (
                <img src={p.url} alt="" className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full bg-muted" />
              )}
              <button
                type="button"
                onClick={() => onRemoveExistingPhoto(p.id, p.storage_path)}
                className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/60 text-white flex items-center justify-center"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
          {pendingAttachments.map((f, i) => (
            <div key={i} className="relative w-20 h-20 rounded-lg overflow-hidden border border-border group">
              <img src={previewUrls.get(f)} alt="" className="w-full h-full object-cover" />
              <button
                type="button"
                onClick={() => onRemovePendingFile(f)}
                className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/60 text-white flex items-center justify-center"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
