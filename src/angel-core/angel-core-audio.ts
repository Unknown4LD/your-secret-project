import { setVoiceAmplitude } from "./angel-core-state";

/**
 * Connects any Web Audio source (microphone stream, TTS playback node, ...) to the
 * core's amplitude input. Real voice data can be wired in later without touching
 * the visual layer.
 */
export function connectAudioSource(source: AudioNode, context: BaseAudioContext) {
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  analyser.smoothingTimeConstant = 0.75;
  source.connect(analyser);

  const buf = new Uint8Array(analyser.frequencyBinCount);
  let raf = 0;
  let smoothed = 0;

  const tick = () => {
    analyser.getByteTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) {
      const v = ((buf[i] ?? 128) - 128) / 128;
      sum += v * v;
    }
    const rms = Math.sqrt(sum / buf.length);
    const level = Math.min(1, rms * 3.2);
    smoothed += (level - smoothed) * 0.15;
    setVoiceAmplitude(smoothed);
    raf = requestAnimationFrame(tick);
  };
  tick();

  return () => {
    cancelAnimationFrame(raf);
    try {
      source.disconnect(analyser);
    } catch {
      /* already disconnected */
    }
    setVoiceAmplitude(0);
  };
}

/** Convenience helper for microphone input. */
export async function connectMicrophone() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const ctx = new AudioContext();
  const src = ctx.createMediaStreamSource(stream);
  const stop = connectAudioSource(src, ctx);
  return () => {
    stop();
    stream.getTracks().forEach((t) => t.stop());
    void ctx.close();
  };
}
