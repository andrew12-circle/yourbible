import { beforeEach, describe, expect, it, vi } from "vitest";
import { getOrCreateSceneNarration } from "./sceneNarration";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { functions: { invoke } } }));

describe("scene narration", () => {
  beforeEach(() => invoke.mockReset());
  it("preserves saved narration and cache metadata", async () => {
    invoke.mockResolvedValue({ data: { audio_url: "signed", storage_path: "private/scene.mp3", fingerprint: "hash", cached: true }, error: null });
    await expect(getOrCreateSceneNarration({ sceneId: "scene", text: "Story" })).resolves.toMatchObject({ audioUrl: "signed", cached: true });
  });
  it("surfaces the real provider error instead of the generic Edge Function error", async () => {
    invoke.mockResolvedValue({ data: null, error: { message: "Edge Function returned a non-2xx status code", context: new Response(JSON.stringify({ error: "ElevenLabs narration quota is exhausted." }), { status: 502 }) } });
    await expect(getOrCreateSceneNarration({ sceneId: "scene", text: "Story" })).rejects.toThrow("ElevenLabs narration quota is exhausted.");
  });
  it("handles network failures without assuming a response", async () => {
    invoke.mockResolvedValue({ data: null, error: new Error("network") });
    await expect(getOrCreateSceneNarration({ sceneId: "scene", text: "Story" })).rejects.toThrow("Narration service is unavailable");
  });
});
