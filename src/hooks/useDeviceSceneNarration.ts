import { useCallback, useEffect, useRef, useState } from "react";

export function splitSceneSpeech(text: string): string[] {
  const chunks: string[] = [];
  let current = "";
  for (const word of text.trim().split(/\s+/).filter(Boolean)) {
    if (current && current.length + word.length + 1 > 240) {
      chunks.push(current);
      current = "";
    }
    current += (current ? " " : "") + word;
  }
  if (current) chunks.push(current);
  return chunks;
}

/** Explicit fallback using an installed local voice, not a second paid service. */
export function useDeviceSceneNarration() {
  const [active, setActive] = useState(false);
  const [error, setError] = useState("");
  const generation = useRef(0);
  const ownsSpeech = useRef(false);
  const current = useRef<SpeechSynthesisUtterance | null>(null);
  const supported = typeof window !== "undefined" && "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
  const stop = useCallback(() => {
    generation.current++;
    if (ownsSpeech.current) window.speechSynthesis.cancel();
    ownsSpeech.current = false;
    current.current = null;
    setActive(false);
  }, []);
  useEffect(() => stop, [stop]);
  const start = useCallback((text: string) => {
    stop();
    setError("");
    if (!supported) {
      setError("Device narration is unavailable in this browser. You can still read the scene.");
      return;
    }
    const voice = window.speechSynthesis.getVoices().find(v => v.localService && v.lang.toLowerCase().startsWith("en"));
    if (!voice) {
      setError("No installed English voice is available. You can still read the scene.");
      return;
    }
    const chunks = splitSceneSpeech(text);
    if (!chunks.length) return;
    const id = generation.current;
    ownsSpeech.current = true;
    setActive(true);
    const fail = () => {
      if (generation.current !== id) return;
      stop();
      setError("Device narration could not play. You can still read the scene.");
    };
    const speak = (index: number) => {
      if (generation.current !== id) return;
      if (index === chunks.length) {
        ownsSpeech.current = false;
        current.current = null;
        setActive(false);
        return;
      }
      const utterance = new SpeechSynthesisUtterance(chunks[index]);
      current.current = utterance;
      utterance.voice = voice;
      utterance.lang = voice.lang;
      utterance.rate = 0.93;
      utterance.onend = () => speak(index + 1);
      utterance.onerror = fail;
      try { window.speechSynthesis.speak(utterance); } catch { fail(); }
    };
    speak(0);
  }, [stop, supported]);
  return { active, error, supported, start, stop };
}
