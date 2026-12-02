import { lazy, Suspense, useEffect, useState } from "react";
import { earthSceneUrl, GEOGRAPHY_CREDIT, GEOGRAPHY_LICENSE, type PassageGeography } from "@/data/visualBible/geography";
import { getGoogleMapsApiKey, openInGoogleMapsUrl } from "@/lib/maps/googleMaps";
import { buildOsmEmbedMapUrl } from "@/lib/maps/mapViewport";
const GooglePassageMap = lazy(() => import("./GooglePassageMap"));
const button = "min-h-11 rounded-lg border px-3 text-xs disabled:opacity-50";
export default function PassageGeographyView({ scene }: { scene: PassageGeography }) {
  const apiKey = getGoogleMapsApiKey();
  const allow3D = import.meta.env.VITE_BIBLE_GOOGLE_3D_ENABLED === "true";
  const [online, setOnline] = useState(() => typeof navigator === "undefined" || navigator.onLine);
  const [loaded, setLoaded] = useState(false);
  const [mode, setMode] = useState<"satellite" | "3d">("satellite");
  const [showSites, setShowSites] = useState(true);
  const [siteId, setSiteId] = useState("");
  const site = scene.sites.find(candidate => candidate.id === siteId);
  const osmUrl = buildOsmEmbedMapUrl(scene.sites.length ? scene.sites : [scene.center], { marker: showSites ? site ?? scene.sites[0] ?? scene.center : null });
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    window.addEventListener("online", sync); window.addEventListener("offline", sync);
    return () => { window.removeEventListener("online", sync); window.removeEventListener("offline", sync); };
  }, []);
  return <div className="flex h-full min-h-0 flex-col gap-2" data-testid="passage-geography">
    <p className="text-xs font-medium">Modern terrain · not a view of the first century</p>
    <div className="flex shrink-0 flex-wrap items-center gap-2">
      {apiKey ? <>
        <button type="button" className={button} aria-pressed={mode === "satellite"} onClick={() => setMode("satellite")}>Satellite</button>
        <button type="button" className={button} disabled={!allow3D} title={allow3D ? "Explore modern terrain in 3D" : "3D needs Google Maps 3D configuration"} aria-pressed={mode === "3d"} onClick={() => setMode("3d")}>3D terrain</button>
      </> : <span className="text-xs font-medium">OpenStreetMap</span>}
      <label className="flex min-h-11 items-center gap-2 text-xs"><input type="checkbox" checked={showSites} onChange={e => setShowSites(e.target.checked)} />Reference places</label>
      {!apiKey && showSites && scene.sites.length > 1 && <select aria-label="Reference place" className={button} value={site?.id ?? scene.sites[0].id} onChange={event => setSiteId(event.target.value)}>{scene.sites.map(place => <option key={place.id} value={place.id}>{place.label}</option>)}</select>}
    </div>
    <div className="relative min-h-[200px] flex-1 overflow-hidden rounded-lg border bg-muted/20">
      {!online ? <p role="status" className="p-5 text-sm">Interactive maps need internet. Previously cached licensed images and atlas pages can still be viewed.</p> : !loaded ?
          <div className="flex h-full flex-col items-center justify-center gap-3 p-4 text-center text-xs"><p>Loading this view connects to {apiKey ? "Google" : "OpenStreetMap"}. Its attribution stays visible; map tiles are not saved in the Bible’s offline library.</p><button type="button" className={button} onClick={() => setLoaded(true)}>{apiKey ? "Load Google map" : "Load map"}</button></div> :
          apiKey ? <Suspense fallback={<p role="status" className="p-4 text-sm">Loading map…</p>}><GooglePassageMap key={mode} apiKey={apiKey} scene={scene} mode={mode} showSites={showSites} /></Suspense> :
          osmUrl ? <iframe title="Passage geography map" src={osmUrl} className="absolute inset-0 h-full w-full border-0" loading="lazy" /> : null}
    </div>
    <div className="max-h-40 shrink-0 overflow-y-auto text-[11px] leading-relaxed">
      <div className="flex flex-wrap gap-x-4">
        <a className="inline-flex min-h-11 items-center underline" href={`https://www.openstreetmap.org/?mlat=${scene.center.lat}&mlon=${scene.center.lng}#map=${scene.zoom}/${scene.center.lat}/${scene.center.lng}`} target="_blank" rel="noopener noreferrer">Open OpenStreetMap ↗</a>
        <a className="inline-flex min-h-11 items-center underline" href={earthSceneUrl(scene)} target="_blank" rel="noopener noreferrer">Open Google Earth ↗</a>
        <a className="inline-flex min-h-11 items-center underline" href={openInGoogleMapsUrl(scene.center.lat, scene.center.lng)} target="_blank" rel="noopener noreferrer">Open Google Maps ↗</a>
      </div>
      <details><summary className="min-h-11 cursor-pointer py-3">Sources and historical context</summary>
        <p>{scene.caution}</p>
        {scene.sites.map(site => <p key={site.id} className="mt-2"><a className="underline" href={site.sourceUrl} target="_blank" rel="noopener noreferrer">{site.label}</a> · {site.precision}. {site.note}</p>)}
        <p className="mt-2">{GEOGRAPHY_CREDIT} <a className="underline" href={GEOGRAPHY_LICENSE} target="_blank" rel="noopener noreferrer">CC BY 4.0</a> · <a className="underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap attribution</a></p>
        <p className="mt-2"><a className="underline" href="https://www.openbible.info/geo/overlays/" target="_blank" rel="noopener noreferrer">Explore historical Jerusalem overlays at their source ↗</a>. Their image permissions are separate; this app links to them rather than copying them. Google Earth’s historical imagery is not a reconstruction of biblical times.</p>
      </details>
    </div>
  </div>;
}
