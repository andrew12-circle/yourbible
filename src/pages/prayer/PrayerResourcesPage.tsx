import { useRef, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { BookOpen, Check, ChevronLeft, ChevronRight, Copy, Shield, Upload } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import PrayerShell from "@/components/prayer/PrayerShell";
import { PrayerScriptureReviewList } from "@/components/prayer/PrayerScriptureReviewCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  FINANCIAL_SCRIPTURE_COLLECTIONS,
  KINGDOM_FINANCE_STUDY,
  MAX_PRAYER_IMPORT_BYTES,
  parsePrivatePrayerPack,
  WARFARE_PRAYERS,
  WARFARE_TOPICS,
  type WarfarePrayer,
  type WarfareTopic,
} from "@/lib/prayer/warfareLibrary";

export default function PrayerResourcesPage({ section }: { section: "warfare" | "provision" }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/auth" replace />;
  return section === "warfare" ? <WarfareLibrary key={user.id} userId={user.id} /> : <ProvisionLibrary />;
}

function storageKey(userId: string) {
  return "yb.private-prayer-pack.v1." + userId;
}

function readPrivatePrayers(userId: string): WarfarePrayer[] {
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    return raw ? parsePrivatePrayerPack(raw) : [];
  } catch {
    return [];
  }
}

function WarfareLibrary({ userId }: { userId: string }) {
  const [privatePrayers, setPrivatePrayers] = useState(() => readPrivatePrayers(userId));
  const [source, setSource] = useState<"guided" | "personal">("guided");
  const [topic, setTopic] = useState<WarfareTopic | "all">("all");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const collection = source === "personal" ? privatePrayers : WARFARE_PRAYERS;
  const normalizedQuery = query.trim().toLowerCase();
  const filtered = collection.filter((entry) =>
    (topic === "all" || entry.topic === topic) &&
    (!normalizedQuery || [entry.title, entry.prayer, ...entry.refs].join(" ").toLowerCase().includes(normalizedQuery))
  );
  const activeIndex = Math.max(0, filtered.findIndex((entry) => entry.id === selectedId));
  const active = filtered[activeIndex];

  function selectPrayer(id: string) {
    setSelectedId(id);
    setCopied(false);
  }

  function changeSource(next: "guided" | "personal") {
    setSource(next);
    setSelectedId(null);
    setTopic("all");
    setQuery("");
    setCopied(false);
  }

  async function importPack(file: File) {
    setMessage("");
    try {
      if (file.size > MAX_PRAYER_IMPORT_BYTES) throw new Error("Prayer pack is too large.");
      const entries = parsePrivatePrayerPack(await file.text());
      try {
        window.localStorage.setItem(storageKey(userId), JSON.stringify({ version: 1, prayers: entries }));
        setMessage("Imported " + entries.length + " prayers on this device.");
      } catch {
        setMessage("Imported for this session only. Device storage is unavailable.");
      }
      setPrivatePrayers(entries);
      changeSource("personal");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not import this prayer pack.");
    }
  }

  function removePack() {
    try {
      window.localStorage.removeItem(storageKey(userId));
    } catch {
      setMessage("Could not clear device storage. Try again.");
      return;
    }
    setPrivatePrayers([]);
    changeSource("guided");
    setConfirmRemove(false);
    setMessage("Personal prayer pack removed from this device.");
  }

  async function copyPrayer() {
    if (!active) return;
    try {
      await navigator.clipboard.writeText(active.prayer);
      setCopied(true);
    } catch {
      setMessage("Clipboard is unavailable. Select and copy the prayer text instead.");
    }
  }

  return (
    <PrayerShell title="Warfare prayer" wide>
      <section className="mb-5 rounded-2xl border border-border bg-card p-5 sm:p-7">
        <div className="mb-3 flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Shield className="h-6 w-6" aria-hidden /></div>
          <div>
            <h2 className="text-xl font-semibold tracking-tight">Warrior prayers</h2>
            <p className="text-sm text-muted-foreground">Stand firm in Christ. Pray with Scripture.</p>
          </div>
        </div>
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">A guided prayer collection for protection, spiritual strength, family, provision and peace. Read each prayer aloud at your own pace.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button asChild variant="outline"><Link to="/living-hope/review?step=covering">Morning covering</Link></Button>
          <Button asChild variant="outline"><Link to="/prayer?view=provision">Provision Scriptures</Link></Button>
        </div>
      </section>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button type="button" variant={source === "guided" ? "default" : "outline"} aria-pressed={source === "guided"} onClick={() => changeSource("guided")}>Guided prayers ({WARFARE_PRAYERS.length})</Button>
        <Button type="button" variant={source === "personal" ? "default" : "outline"} aria-pressed={source === "personal"} onClick={() => changeSource("personal")}>My prayers ({privatePrayers.length})</Button>
      </div>
      <div className="mb-4 rounded-xl border border-border/60 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" onClick={() => fileInput.current?.click()}><Upload className="mr-2 h-4 w-4" aria-hidden /> {privatePrayers.length ? "Replace my prayer pack" : "Import my prayer pack"}</Button>
          <input ref={fileInput} type="file" accept=".json,application/json" className="hidden" aria-label="Choose prayer pack JSON file" onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) void importPack(file);
          }} />
          {privatePrayers.length > 0 && !confirmRemove && <Button type="button" variant="ghost" onClick={() => setConfirmRemove(true)}>Remove pack</Button>}
          {confirmRemove && <><Button type="button" variant="destructive" onClick={removePack}>Confirm remove</Button><Button type="button" variant="ghost" onClick={() => setConfirmRemove(false)}>Cancel</Button></>}
        </div>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">Your imported text stays in this browser for your account. It is not uploaded or synced and is not encrypted on this device. Keep your original file as a backup.</p>
        {message && <p role="status" className="mt-2 text-sm">{message}</p>}
      </div>
      <div className="mb-4 space-y-3">
        <Input aria-label="Search prayers" value={query} onChange={(event) => { setQuery(event.target.value); setSelectedId(null); setCopied(false); }} placeholder="Search prayer, topic or Scripture…" />
        <div className="flex flex-wrap gap-2" aria-label="Prayer topics">
          {[{ id: "all" as const, label: "All" }, ...WARFARE_TOPICS].map((item) => (
            <button key={item.id} type="button" aria-pressed={topic === item.id} onClick={() => { setTopic(item.id); setSelectedId(null); setCopied(false); }} className={cn("min-h-10 rounded-full px-3 text-xs font-medium transition", topic === item.id ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-muted/80")}>{item.label}</button>
          ))}
        </div>
      </div>
      {active ? (
        <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <aside aria-label="Choose a prayer" className="max-h-[30rem] space-y-1 overflow-y-auto rounded-2xl border border-border/60 p-2">
            {filtered.map((entry, index) => (
              <button key={entry.id} type="button" aria-pressed={entry.id === active.id} onClick={() => selectPrayer(entry.id)} className={cn("flex min-h-12 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm", entry.id === active.id ? "bg-primary/10 font-semibold text-primary" : "hover:bg-muted")}>
                <span className="w-6 shrink-0 text-xs tabular-nums text-muted-foreground">{index + 1}</span>
                <span>{entry.title}</span>
              </button>
            ))}
          </aside>
          <article className="min-w-0 space-y-4 rounded-2xl border border-border bg-card p-5 sm:p-7">
            <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>Prayer {activeIndex + 1} of {filtered.length}</span>
              <Button type="button" variant="ghost" size="sm" onClick={() => void copyPrayer()}>{copied ? <Check className="mr-1 h-4 w-4" aria-hidden /> : <Copy className="mr-1 h-4 w-4" aria-hidden />}{copied ? "Copied" : "Copy"}</Button>
            </div>
            <h3 className="font-sans text-xl font-semibold">{active.title}</h3>
            <p className="whitespace-pre-wrap break-words font-serif text-[20px] leading-[1.8]">{active.prayer}</p>
            <p className="text-xs leading-relaxed text-muted-foreground">{source === "personal" ? "Personal imported devotional text, not Scripture. Its claims are not verified facts or guarantees." : "Original devotional prayer, not Scripture. Pray in trust and submit the outcome to God."}</p>
            {active.refs.length > 0 && <div><h4 className="mb-2 flex items-center gap-2 text-sm font-semibold"><BookOpen className="h-4 w-4" aria-hidden /> Scripture for reflection</h4><PrayerScriptureReviewList key={active.id} refs={active.refs} /></div>}
            <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-3">
              <Button type="button" variant="outline" disabled={activeIndex === 0} onClick={() => selectPrayer(filtered[activeIndex - 1].id)}><ChevronLeft className="mr-1 h-4 w-4" aria-hidden /> Previous</Button>
              <Button type="button" disabled={activeIndex === filtered.length - 1} onClick={() => selectPrayer(filtered[activeIndex + 1].id)}>Next prayer <ChevronRight className="ml-1 h-4 w-4" aria-hidden /></Button>
            </div>
          </article>
        </div>
      ) : <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">{source === "personal" && !privatePrayers.length ? "Import a prayer pack to read your own prayers here." : "No prayers match this search."}</p>}
    </PrayerShell>
  );
}

function ProvisionLibrary() {
  const [view, setView] = useState<"scriptures" | "study">("scriptures");
  const groups = view === "scriptures" ? FINANCIAL_SCRIPTURE_COLLECTIONS : KINGDOM_FINANCE_STUDY;
  return (
    <PrayerShell title="Kingdom provision" wide>
      <section className="mb-5 rounded-2xl border border-border bg-card p-5 sm:p-7">
        <h2 className="text-xl font-semibold tracking-tight">Provision, wisdom & stewardship</h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">Study Scripture in context, pray for daily bread, seek direction and steward your resources. Giving is voluntary, not a payment for an answer to prayer.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button asChild><Link to="/prayer/requests/new">Write a prayer request</Link></Button>
          <Button asChild variant="outline"><Link to="/prayer">Prayer ledger</Link></Button>
        </div>
      </section>
      <div className="mb-4 flex flex-wrap gap-2">
        <Button type="button" variant={view === "scriptures" ? "default" : "outline"} aria-pressed={view === "scriptures"} onClick={() => setView("scriptures")}>Financial Scriptures</Button>
        <Button type="button" variant={view === "study" ? "default" : "outline"} aria-pressed={view === "study"} onClick={() => setView("study")}>Kingdom Finance study</Button>
      </div>
      <p className="mb-4 text-xs leading-relaxed text-muted-foreground">{view === "scriptures" ? "22 references across the six sections of the supplied financial Scripture handout. Expand a card to read in your selected Bible translation." : "Independent study notes organized around Curry R. Blake's 2014 Kingdom Finance manual. Page numbers refer to the printed manual; the original copyrighted text is not included."}</p>
      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        {groups.map((group) => (
          <section key={group.title} className="min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-5">
            <h3 className="text-base font-semibold">{group.title}</h3>
            {"page" in group && <p className="mt-1 text-xs text-muted-foreground">Source study begins on printed page {String(group.page)}</p>}
            {group.note && <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{group.note}</p>}
            <PrayerScriptureReviewList refs={group.refs} className="mt-3" />
          </section>
        ))}
      </div>
    </PrayerShell>
  );
}
