// Narration. To use recorded audio, save one file per line as voice/<line id>.mp3 and set RECORDED to true.
// Until then, the viewer's own browser reads the script aloud.
const RECORDED = false;

const rank = (voice) => {
  if (!/^en/i.test(voice.lang)) return -1;
  let points = /^en[-_](US|GB)/i.test(voice.lang) ? 2 : 1;
  if (/natural|neural|premium|enhanced/i.test(voice.name)) points += 8;
  if (/Andrew|Brian|Guy|Ryan/i.test(voice.name)) points += 2;
  if (/google|samantha|daniel/i.test(voice.name)) points += 4;
  return points;
};

export class Narrator {
  constructor() {
    this.on = false;
    this.active = null;
    this.synth = window.speechSynthesis;
    this.pickVoice();
    this.synth?.addEventListener?.("voiceschanged", () => this.pickVoice());
  }

  pickVoice() {
    this.voice = (this.synth?.getVoices() ?? []).filter((v) => rank(v) >= 0).sort((a, b) => rank(b) - rank(a))[0] ?? null;
  }

  get available() { return RECORDED || Boolean(this.synth && this.voice); }

  say(id, text) {
    this.stop();
    const line = { id, state: "waiting", since: performance.now() };
    this.active = line;
    const set = (state) => { line.state = state; };
    if (RECORDED) {
      line.audio = new Audio(`voice/${id}.mp3`);
      line.audio.onplaying = () => set("speaking");
      line.audio.onended = line.audio.onerror = () => set("done");
      line.audio.play().catch(() => set("done"));
      return;
    }
    if (!this.available) { set("done"); return; }
    const speech = new SpeechSynthesisUtterance(text);
    speech.voice = this.voice; speech.lang = this.voice.lang; speech.rate = 1;
    speech.onstart = () => set("speaking");
    speech.onend = speech.onerror = () => set("done");
    line.speech = speech;
    this.synth.speak(speech);
  }

  // The film waits for a line to finish, but never for long if a voice fails to start or end.
  busy(id) {
    const line = this.active;
    if (!this.on || line?.id !== id || line.state === "done") return false;
    const waited = performance.now() - line.since;
    return line.state === "waiting" ? waited < 4000 : waited < 30000;
  }

  stop() {
    const line = this.active;
    this.active = null;
    if (!line) return;
    line.state = "done";
    line.audio?.pause();
    if (line.speech) this.synth.cancel();
  }
}
