/**
 * Pure Web Audio API celebratory sound effects.
 * Zero external audio files required — works offline and inside standalone HTML exports.
 */

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startTime: number,
  duration: number,
  volume: number,
  type: OscillatorType = 'triangle'
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, startTime);

  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.025);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(startTime);
  osc.stop(startTime + duration + 0.03);
}

/**
 * Plays a cheerful congratulatory fanfare matching the student's achievement tier.
 */
export function playCelebrationSound(tier: 'gold' | 'silver' | 'encouraging' = 'gold') {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime + 0.02;

  if (tier === 'gold') {
    // Triumphant major fanfare + sparkling chord shimmer
    const melody = [
      { f: 523.25, t: 0.0, d: 0.18 }, // C5
      { f: 659.25, t: 0.14, d: 0.18 }, // E5
      { f: 783.99, t: 0.28, d: 0.2 }, // G5
      { f: 1046.5, t: 0.44, d: 0.55 }, // C6
      { f: 783.99, t: 0.44, d: 0.55 }, // G5 harmony
      { f: 659.25, t: 0.44, d: 0.55 }, // E5 harmony
    ];
    melody.forEach((n) => playTone(ctx, n.f, now + n.t, n.d, 0.14, 'triangle'));

    // Sparkle arpeggio tail
    [1046.5, 1318.5, 1567.98, 2093.0].forEach((f, i) => {
      playTone(ctx, f, now + 0.62 + i * 0.08, 0.35, 0.07, 'sine');
    });

    // Soft celebratory applause bursts (filtered noise)
    try {
      const bufferSize = ctx.sampleRate * 0.9;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = (Math.random() * 2 - 1) * Math.sin((i / bufferSize) * Math.PI);
      }
      const whiteNoise = ctx.createBufferSource();
      whiteNoise.buffer = noiseBuffer;
      const bandpass = ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.setValueAtTime(1400, now + 0.5);
      bandpass.Q.setValueAtTime(0.8, now + 0.5);
      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.0001, now + 0.48);
      noiseGain.gain.exponentialRampToValueAtTime(0.08, now + 0.62);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.38);

      whiteNoise.connect(bandpass);
      bandpass.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      whiteNoise.start(now + 0.48);
      whiteNoise.stop(now + 1.4);
    } catch {
      // Ignore if audio noise node fails
    }
  } else if (tier === 'silver') {
    const notes = [
      { f: 440.0, t: 0.0, d: 0.16 }, // A4
      { f: 554.37, t: 0.14, d: 0.16 }, // C#5
      { f: 659.25, t: 0.28, d: 0.22 }, // E5
      { f: 880.0, t: 0.46, d: 0.5 }, // A5
    ];
    notes.forEach((n) => playTone(ctx, n.f, now + n.t, n.d, 0.12, 'triangle'));
  } else {
    // Warm encouraging chime
    const notes = [
      { f: 392.0, t: 0.0, d: 0.2 }, // G4
      { f: 493.88, t: 0.18, d: 0.2 }, // B4
      { f: 587.33, t: 0.36, d: 0.45 }, // D5
    ];
    notes.forEach((n) => playTone(ctx, n.f, now + n.t, n.d, 0.11, 'sine'));
  }
}

/**
 * Crisp joyful pop sound when tapping stickers or opening the certificate.
 */
export function playStickerPopSound() {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(520, now);
  osc.frequency.exponentialRampToValueAtTime(980, now + 0.08);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.14, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.14);
}
