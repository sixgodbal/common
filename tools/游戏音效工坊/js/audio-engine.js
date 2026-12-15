/*!
 * 声匠 · 音频引擎
 * 纯 JS 实现：WAV 编解码、音频剪辑基础运算、多轨混音、混响 / 延迟、重采样。
 * 不依赖 DOM，可在浏览器和 Node.js 中运行（用于自动化测试）。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./synth-engine.js'));
  } else {
    root.SFXAudio = factory(root.SFXSynth);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Synth) {
  'use strict';

  const SR = 44100;
  const TAU = Math.PI * 2;

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function dbToGain(db) { return Math.pow(10, db / 20); }
  function gainToDb(g) { return 20 * Math.log10(Math.max(g, 1e-9)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function midiToFreq(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  /* ------------------------------------------------------------------ *
   * 基础 Buffer
   * ------------------------------------------------------------------ */
  function createBuffer(channelCount, length, sampleRate) {
    const channels = [];
    for (let c = 0; c < channelCount; c++) channels.push(new Float32Array(length));
    return { sampleRate: sampleRate || SR, channels };
  }

  function bufferLength(buf) {
    return buf && buf.channels && buf.channels.length ? buf.channels[0].length : 0;
  }

  function bufferDuration(buf) {
    return bufferLength(buf) / (buf.sampleRate || SR);
  }

  function cloneChannels(channels) {
    return channels.map(function (ch) { return new Float32Array(ch); });
  }

  function cloneBuffer(buf) {
    return { sampleRate: buf.sampleRate || SR, channels: cloneChannels(buf.channels) };
  }

  function bufferFromChannels(channels, sampleRate) {
    return { sampleRate: sampleRate || SR, channels };
  }

  function sliceChannels(channels, start, end) {
    const s = clamp(Math.round(start), 0, channels[0].length);
    const e = clamp(Math.round(end), s, channels[0].length);
    return channels.map(function (ch) { return ch.slice(s, e); });
  }

  /* ------------------------------------------------------------------ *
   * WAV 解码 / 编码
   * ------------------------------------------------------------------ */
  function readTag(dv, off) {
    return String.fromCharCode(dv.getUint8(off), dv.getUint8(off + 1), dv.getUint8(off + 2), dv.getUint8(off + 3));
  }

  function decodeWav(arrayBuffer) {
    const dv = new DataView(arrayBuffer);
    if (dv.byteLength < 12 || readTag(dv, 0) !== 'RIFF' || readTag(dv, 8) !== 'WAVE') {
      throw new Error('不是有效的 WAV 文件（缺少 RIFF/WAVE 头）');
    }
    let fmt = null;
    let dataOff = -1;
    let dataLen = 0;
    let pos = 12;
    while (pos + 8 <= dv.byteLength) {
      const id = readTag(dv, pos);
      const size = dv.getUint32(pos + 4, true);
      const body = pos + 8;
      if (id === 'fmt ') {
        let format = dv.getUint16(body, true);
        const channels = dv.getUint16(body + 2, true);
        const sampleRate = dv.getUint32(body + 4, true);
        const blockAlign = dv.getUint16(body + 12, true);
        const bits = dv.getUint16(body + 14, true);
        if (format === 0xFFFE && size >= 40) {
          format = dv.getUint16(body + 24, true); // SubFormat GUID 前两位
        }
        fmt = { format, channels, sampleRate, blockAlign, bits };
      } else if (id === 'data') {
        dataOff = body;
        dataLen = Math.min(size, dv.byteLength - body);
        if (size === 0xFFFFFFFF || size === 0) dataLen = dv.byteLength - body;
      }
      pos = body + size + (size & 1);
    }
    if (!fmt || dataOff < 0) throw new Error('WAV 文件缺少 fmt 或 data 块');
    if (![1, 3].includes(fmt.format)) throw new Error('仅支持 PCM 或 IEEE Float 编码的 WAV');
    if (fmt.channels < 1 || fmt.channels > 2) throw new Error('仅支持单声道或立体声 WAV');
    const bytes = fmt.bits / 8;
    if (![8, 16, 24, 32].includes(fmt.bits)) throw new Error('不支持的 WAV 位深：' + fmt.bits);
    const blockAlign = fmt.blockAlign || bytes * fmt.channels;
    const frames = Math.floor(dataLen / blockAlign);
    const channels = [];
    for (let c = 0; c < fmt.channels; c++) channels.push(new Float32Array(frames));
    for (let i = 0; i < frames; i++) {
      const frameOff = dataOff + i * blockAlign;
      for (let c = 0; c < fmt.channels; c++) {
        const o = frameOff + c * bytes;
        let v = 0;
        if (fmt.format === 3) {
          v = fmt.bits === 32 ? dv.getFloat32(o, true) : dv.getFloat64(o, true);
        } else if (fmt.bits === 8) {
          v = (dv.getUint8(o) - 128) / 128;
        } else if (fmt.bits === 16) {
          v = dv.getInt16(o, true) / 32768;
        } else if (fmt.bits === 24) {
          let x = dv.getUint8(o) | (dv.getUint8(o + 1) << 8) | (dv.getUint8(o + 2) << 16);
          if (x & 0x800000) x -= 0x1000000;
          v = x / 8388608;
        } else {
          v = dv.getInt32(o, true) / 2147483648;
        }
        channels[c][i] = Number.isFinite(v) ? clamp(v, -1, 1) : 0;
      }
    }
    return { sampleRate: fmt.sampleRate, channels };
  }

  function encodeWav(buffer, bitDepth) {
    const depth = [16, 24, 32].includes(bitDepth) ? bitDepth : 16;
    const channels = buffer.channels;
    const chCount = channels.length;
    const frames = channels[0].length;
    const bytesPer = depth / 8;
    const blockAlign = chCount * bytesPer;
    const dataSize = frames * blockAlign;
    const ab = new ArrayBuffer(44 + dataSize);
    const dv = new DataView(ab);
    function writeStr(off, s) { for (let i = 0; i < s.length; i++) dv.setUint8(off + i, s.charCodeAt(i)); }
    writeStr(0, 'RIFF');
    dv.setUint32(4, 36 + dataSize, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    dv.setUint32(16, 16, true);
    dv.setUint16(20, 1, true);
    dv.setUint16(22, chCount, true);
    dv.setUint32(24, buffer.sampleRate || SR, true);
    dv.setUint32(28, (buffer.sampleRate || SR) * blockAlign, true);
    dv.setUint16(32, blockAlign, true);
    dv.setUint16(34, depth, true);
    writeStr(36, 'data');
    dv.setUint32(40, dataSize, true);
    let off = 44;
    for (let i = 0; i < frames; i++) {
      for (let c = 0; c < chCount; c++) {
        let x = channels[c][i];
        if (!Number.isFinite(x)) x = 0;
        x = clamp(x, -1, 1);
        if (depth === 16) {
          dv.setInt16(off, x < 0 ? Math.round(x * 32768) : Math.round(x * 32767), true);
        } else if (depth === 24) {
          let v = Math.round(x * 8388607);
          if (v < 0) v += 0x1000000;
          dv.setUint8(off, v & 0xFF);
          dv.setUint8(off + 1, (v >> 8) & 0xFF);
          dv.setUint8(off + 2, (v >> 16) & 0xFF);
        } else {
          dv.setInt32(off, x < 0 ? Math.round(x * 2147483648) : Math.round(x * 2147483647), true);
        }
        off += bytesPer;
      }
    }
    return ab;
  }

  /* ------------------------------------------------------------------ *
   * Base64 工具（工程保存 / 内嵌示例音频）
   * ------------------------------------------------------------------ */
  function arrayBufferToBase64(ab) {
    const bytes = new Uint8Array(ab);
    const chunk = 0x8000;
    let bin = '';
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  function base64ToArrayBuffer(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }

  function channelsToPcm16Base64(channels) {
    const frames = channels[0].length;
    const chCount = channels.length;
    const ab = new ArrayBuffer(frames * chCount * 2);
    const dv = new DataView(ab);
    let o = 0;
    for (let i = 0; i < frames; i++) {
      for (let c = 0; c < chCount; c++) {
        const x = clamp(channels[c][i], -1, 1);
        dv.setInt16(o, x < 0 ? Math.round(x * 32768) : Math.round(x * 32767), true);
        o += 2;
      }
    }
    return arrayBufferToBase64(ab);
  }

  function pcm16Base64ToChannels(b64, frames, chCount) {
    const ab = base64ToArrayBuffer(b64);
    const dv = new DataView(ab);
    const channels = [];
    for (let c = 0; c < chCount; c++) channels.push(new Float32Array(frames));
    let o = 0;
    for (let i = 0; i < frames; i++) {
      for (let c = 0; c < chCount; c++) {
        if (o + 2 <= ab.byteLength) channels[c][i] = dv.getInt16(o, true) / 32768;
        o += 2;
      }
    }
    return channels;
  }

  /* ------------------------------------------------------------------ *
   * 区域编辑辅助（不直接改工程，供 UI 调用）
   * ------------------------------------------------------------------ */
  function fadeRegion(channels, start, end, dir) {
    const s = clamp(Math.round(start), 0, channels[0].length);
    const e = clamp(Math.round(end), s, channels[0].length);
    const n = e - s;
    if (n < 2) return;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      const g = dir === 'in' ? Math.sin(Math.PI * 0.5 * u) : Math.cos(Math.PI * 0.5 * u);
      for (let c = 0; c < channels.length; c++) channels[c][s + i] *= g;
    }
  }

  function regionPeak(channels, start, end) {
    const s = clamp(Math.round(start), 0, channels[0].length);
    const e = clamp(Math.round(end), s, channels[0].length);
    let peak = 0;
    for (let c = 0; c < channels.length; c++) {
      const ch = channels[c];
      for (let i = s; i < e; i++) {
        const a = ch[i] < 0 ? -ch[i] : ch[i];
        if (a > peak) peak = a;
      }
    }
    return peak;
  }

  function normalizeRegion(channels, start, end, targetPeak) {
    const peak = regionPeak(channels, start, end);
    if (peak < 1e-5) return 0;
    const target = targetPeak || dbToGain(-1);
    const gain = target / peak;
    const s = clamp(Math.round(start), 0, channels[0].length);
    const e = clamp(Math.round(end), s, channels[0].length);
    for (let c = 0; c < channels.length; c++) {
      for (let i = s; i < e; i++) channels[c][i] = clamp(channels[c][i] * gain, -1, 1);
    }
    return gain;
  }

  function reverseRegion(channels, start, end) {
    const s = clamp(Math.round(start), 0, channels[0].length);
    const e = clamp(Math.round(end), s, channels[0].length);
    for (let c = 0; c < channels.length; c++) {
      const ch = channels[c];
      let i = s, j = e - 1;
      while (i < j) { const tmp = ch[i]; ch[i] = ch[j]; ch[j] = tmp; i++; j--; }
    }
  }

  function gainRegion(channels, start, end, gain) {
    const s = clamp(Math.round(start), 0, channels[0].length);
    const e = clamp(Math.round(end), s, channels[0].length);
    for (let c = 0; c < channels.length; c++) {
      for (let i = s; i < e; i++) channels[c][i] = clamp(channels[c][i] * gain, -1, 1);
    }
  }

  /* ------------------------------------------------------------------ *
   * 重采样 / 统计
   * ------------------------------------------------------------------ */
  function resampleChannels(channels, inRate, outRate) {
    if (inRate === outRate) return cloneChannels(channels);
    const inFrames = channels[0].length;
    const outFrames = Math.max(1, Math.round(inFrames * outRate / inRate));
    const ratio = inRate / outRate;
    return channels.map(function (ch) {
      const out = new Float32Array(outFrames);
      for (let i = 0; i < outFrames; i++) {
        const pos = i * ratio;
        const i0 = Math.floor(pos);
        if (i0 >= inFrames - 1) { out[i] = ch[Math.min(i0, inFrames - 1)] || 0; continue; }
        const frac = pos - i0;
        out[i] = ch[i0] + (ch[i0 + 1] - ch[i0]) * frac;
      }
      return out;
    });
  }

  function measureChannels(channels) {
    let peak = 0;
    let sumSq = 0;
    let count = 0;
    for (let c = 0; c < channels.length; c++) {
      const ch = channels[c];
      for (let i = 0; i < ch.length; i++) {
        const a = ch[i] < 0 ? -ch[i] : ch[i];
        if (a > peak) peak = a;
        sumSq += ch[i] * ch[i];
        count++;
      }
    }
    return { peak, rms: count ? Math.sqrt(sumSq / count) : 0 };
  }

  /* ------------------------------------------------------------------ *
   * 母带效果：Freeverb 风格混响 + 乒乓延迟
   * ------------------------------------------------------------------ */
  function softLimit(x) {
    const a = x < 0 ? -x : x;
    if (a <= 0.75) return x;
    const y = 0.75 + 0.25 * Math.tanh((a - 0.75) / 0.25);
    return x < 0 ? -y : y;
  }

  function applyReverb(L, R, sr, wetMix) {
    if (wetMix <= 0) return;
    const combTunings = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
    const allpassTunings = [556, 441, 341, 225];
    const spread = 23;
    const feedback = 0.80;
    const damp = 0.32;
    const scale = sr / 44100;
    const n = L.length;
    const wetL = new Float32Array(n);
    const wetR = new Float32Array(n);
    const input = [L, R];
    const wets = [wetL, wetR];
    for (let ch = 0; ch < 2; ch++) {
      const src = input[ch];
      const dst = wets[ch];
      const accum = new Float32Array(n);
      for (let k = 0; k < combTunings.length; k++) {
        const len = Math.max(1, Math.round(combTunings[k] * scale)) + (ch ? spread : 0);
        const buf = new Float32Array(len);
        let idx = 0, store = 0;
        for (let i = 0; i < n; i++) {
          const out = buf[idx];
          store = out * (1 - damp) + store * damp;
          buf[idx] = src[i] * 0.015 + store * feedback;
          accum[i] += out;
          idx++;
          if (idx >= len) idx = 0;
        }
      }
      // 串联 4 个全通滤波器
      let cur = accum;
      for (let k = 0; k < allpassTunings.length; k++) {
        const len = Math.max(1, Math.round(allpassTunings[k] * scale));
        const buf = new Float32Array(len);
        const next = new Float32Array(n);
        let idx = 0;
        for (let i = 0; i < n; i++) {
          const bufOut = buf[idx];
          const inp = cur[i];
          next[i] = bufOut - inp;
          buf[idx] = inp + bufOut * 0.5;
          idx++;
          if (idx >= len) idx = 0;
        }
        cur = next;
      }
      for (let i = 0; i < n; i++) dst[i] = cur[i] * wetMix * 3.1;
    }
    for (let i = 0; i < n; i++) { L[i] += wetL[i]; R[i] += wetR[i]; }
  }

  function applyDelay(L, R, sr, delaySec, feedback, wetMix) {
    if (wetMix <= 0) return;
    const d = Math.max(1, Math.round(delaySec * sr));
    if (d >= L.length) return;
    const bufL = new Float32Array(d);
    const bufR = new Float32Array(d);
    const fb = clamp(feedback, 0, 0.85);
    for (let i = 0; i < L.length; i++) {
      const idx = i % d;
      const outL = bufL[idx];
      const outR = bufR[idx];
      const inL = L[i];
      const inR = R[i];
      bufL[idx] = inL + outR * fb;
      bufR[idx] = inR + outL * fb;
      L[i] = inL + outL * wetMix * 0.85;
      R[i] = inR + outR * wetMix * 0.85;
    }
  }

  /* ------------------------------------------------------------------ *
   * 工程混音
   *   opts: { normalize, trimTail, sampleRate, softClip }
   * ------------------------------------------------------------------ */
  function projectContentEnd(project) {
    let end = 0;
    const tracks = project.tracks || [];
    const solo = tracks.some(function (t) { return t.solo; });
    tracks.forEach(function (track) {
      if (track.muted || (solo && !track.solo)) return;
      (track.clips || []).forEach(function (clip) {
        if (track.type === 'audio') {
          end = Math.max(end, (clip.start || 0) + bufferDuration(clip.buffer));
        } else {
          const notes = clip.notes || [];
          const clipEnd = (clip.start || 0) + (clip.duration || 0);
          notes.forEach(function (n) {
            const noteStart = (clip.start || 0) + (n.start || 0);
            if (noteStart >= clipEnd - 1e-6) return; // 起点已在片段右边界之外的音符不发声
            const noteEnd = Math.min(clipEnd, noteStart + Math.max(0.03, n.dur || 0.1));
            end = Math.max(end, noteEnd);
          });
        }
      });
    });
    return end;
  }

  function renderMix(project, opts) {
    opts = opts || {};
    const sr = SR;
    const tracks = project.tracks || [];
    const master = project.master || {};
    const norm = !!opts.normalize;
    const trimTail = !!opts.trimTail;
    const doSoftClip = opts.softClip !== false;
    const reverbMix = clamp((master.reverb || 0) / 100, 0, 1);
    const delayMix = clamp((master.delayMix || 0) / 100, 0, 1);
    const delayFb = clamp((master.delayFeedback || 0) / 100, 0, 0.85);
    const beat = 60 / (project.bpm || 120);
    const delayDiv = master.delayDiv || 1;
    const delayTime = clamp(beat * delayDiv, 0.02, 4);

    const solo = tracks.some(function (t) { return t.solo; });
    let contentEnd = 0;
    tracks.forEach(function (track) {
      if (track.muted || (solo && !track.solo)) return;
      (track.clips || []).forEach(function (clip) {
        if (track.type === 'audio') {
          contentEnd = Math.max(contentEnd, (clip.start || 0) + bufferDuration(clip.buffer));
        } else {
          const clipEnd = (clip.start || 0) + (clip.duration || 0);
          (clip.notes || []).forEach(function (n) {
            const noteStart = (clip.start || 0) + (n.start || 0);
            if (noteStart >= clipEnd - 1e-6) return;
            const noteEnd = Math.min(clipEnd, noteStart + Math.max(0.03, n.dur || 0.1));
            contentEnd = Math.max(contentEnd, noteEnd);
          });
        }
      });
    });

    let fxTail = 0;
    if (reverbMix > 0) fxTail = Math.max(fxTail, 2.2);
    if (delayMix > 0) fxTail = Math.max(fxTail, Math.min(3.2, delayTime * 4.5 + 0.25));
    const totalFrames = Math.max(256, Math.ceil((Math.max(contentEnd, 0.02) + 0.05 + fxTail) * sr));
    const L = new Float32Array(totalFrames);
    const R = new Float32Array(totalFrames);

    tracks.forEach(function (track) {
      if (track.muted || (solo && !track.solo)) return;
      const vol = track.volume == null ? 1 : track.volume;
      if (vol === 0) return;
      const pan = clamp(track.pan || 0, -1, 1);
      const panL = pan <= 0 ? 1 : 1 - pan;
      const panR = pan >= 0 ? 1 : 1 + pan;

      (track.clips || []).forEach(function (clip) {
        if (track.type === 'audio') {
          const buf = clip.buffer;
          if (!buf || !buf.channels || !buf.channels.length) return;
          const bufSr = buf.sampleRate || sr;
          const ch0 = buf.channels[0];
          const ch1 = buf.channels.length > 1 ? buf.channels[1] : null;
          const len = ch0.length;
          const bufDur = len / bufSr;
          const startSample = Math.round((clip.start || 0) * sr);
          if (startSample >= totalFrames) return;
          const clipGain = clip.gain == null ? 1 : clip.gain;
          const fadeIn = Math.max(0, clip.fadeIn || 0);
          const fadeOut = Math.max(0, clip.fadeOut || 0);
          const fadeInSamples = Math.min(len, Math.round(fadeIn * bufSr));
          const fadeOutSamples = Math.min(len, Math.round(fadeOut * bufSr));
          const step = bufSr / sr;
          const maxN = Math.min(totalFrames - startSample, Math.ceil(len / step));
          for (let n = 0; n < maxN; n++) {
            const pos = n * step;
            const i0 = Math.floor(pos);
            if (i0 >= len) break;
            const i1 = i0 + 1 < len ? i0 + 1 : i0;
            const frac = pos - i0;
            let env = clipGain;
            if (fadeInSamples > 0 && n < fadeInSamples) env *= Math.sin(Math.PI * 0.5 * n / fadeInSamples);
            if (fadeOutSamples > 0 && n > (bufDur * sr - fadeOutSamples)) {
              const t = (n - (bufDur * sr - fadeOutSamples)) / fadeOutSamples;
              if (t >= 1) break;
              env *= Math.cos(Math.PI * 0.5 * clamp(t, 0, 1));
            }
            let sl, sr_;
            if (ch1) {
              sl = ch0[i0] + (ch0[i1] - ch0[i0]) * frac;
              sr_ = ch1[i0] + (ch1[i1] - ch1[i0]) * frac;
            } else {
              sl = sr_ = ch0[i0] + (ch0[i1] - ch0[i0]) * frac;
            }
            const g = env * vol;
            L[startSample + n] += sl * g * panL;
            R[startSample + n] += sr_ * g * panR;
          }
        } else {
          const notes = clip.notes || [];
          if (!notes.length) return;
          const clipGain = clip.gain == null ? 1 : clip.gain;
          for (let ni = 0; ni < notes.length; ni++) {
            const note = notes[ni];
            const remainingSec = (clip.duration || 0) - (note.start || 0);
            if (remainingSec <= 0.001) continue; // 超出片段长度的音符不发声
            const gateSec = Math.min(note.dur || 0.1, remainingSec);
            const startSample = Math.round(((clip.start || 0) + (note.start || 0)) * sr);
            if (startSample >= totalFrames) continue;
            let data;
            try {
              data = Synth.renderNote(track.instrument, note.midi, gateSec, note.vel == null ? 0.85 : note.vel, sr);
            } catch (err) {
              continue;
            }
            // 允许释放尾音自然响起，但不会超过片段右边界
            const maxAllowed = Math.max(1, Math.ceil(remainingSec * sr));
            const g = vol * clipGain;
            const gl = g * panL;
            const gr = g * panR;
            const maxN = Math.min(data.length, totalFrames - startSample, maxAllowed);
            for (let n = 0; n < maxN; n++) {
              const s = data[n];
              L[startSample + n] += s * gl;
              R[startSample + n] += s * gr;
            }
          }
        }
      });
    });

    const mg = master.gain == null ? 1 : master.gain;
    if (mg !== 1) {
      for (let i = 0; i < totalFrames; i++) { L[i] *= mg; R[i] *= mg; }
    }
    if (reverbMix > 0) {
      const inL = new Float32Array(L), inR = new Float32Array(R);
      applyReverb(inL, inR, sr, reverbMix);
      for (let i = 0; i < totalFrames; i++) { L[i] = inL[i]; R[i] = inR[i]; }
    }
    if (delayMix > 0) applyDelay(L, R, sr, delayTime, delayFb, delayMix);

    // 透明软限幅（0.75 以下完全不改变）
    if (doSoftClip) {
      for (let i = 0; i < totalFrames; i++) { L[i] = softLimit(L[i]); R[i] = softLimit(R[i]); }
    }

    let frames = totalFrames;
    if (trimTail) {
      let last = -1;
      for (let i = totalFrames - 1; i >= 0; i--) {
        if (Math.abs(L[i]) > 0.00035 || Math.abs(R[i]) > 0.00035) { last = i; break; }
      }
      frames = last < 0 ? Math.min(totalFrames, Math.round(0.05 * sr)) : Math.min(totalFrames, last + 1 + Math.round(0.02 * sr));
    }

    let chans = [L.slice(0, frames), R.slice(0, frames)];
    const targetRate = opts.sampleRate || sr;
    if (opts.channels === 'mono' || opts.mono) {
      const m = new Float32Array(frames);
      for (let i = 0; i < frames; i++) m[i] = (chans[0][i] + chans[1][i]) * 0.5;
      chans = [m];
    }
    let outRate = sr;
    if (targetRate !== sr) {
      chans = resampleChannels(chans, sr, targetRate);
      outRate = targetRate;
    }
    const stats = measureChannels(chans);
    if (norm && stats.peak > 1e-6) {
      const target = dbToGain(-1);
      const g = target / stats.peak;
      for (let c = 0; c < chans.length; c++) {
        for (let i = 0; i < chans[c].length; i++) chans[c][i] *= g;
      }
    }
    const finalStats = measureChannels(chans);
    return {
      buffer: { sampleRate: outRate, channels: chans },
      peak: finalStats.peak,
      rms: finalStats.rms,
      duration: chans[0].length / outRate,
      contentEnd: contentEnd
    };
  }

  return {
    SR, clamp, dbToGain, gainToDb, lerp, midiToFreq,
    createBuffer, bufferLength, bufferDuration, cloneChannels, cloneBuffer, bufferFromChannels, sliceChannels,
    decodeWav, encodeWav,
    arrayBufferToBase64, base64ToArrayBuffer, channelsToPcm16Base64, pcm16Base64ToChannels,
    fadeRegion, regionPeak, normalizeRegion, reverseRegion, gainRegion,
    resampleChannels, measureChannels,
    applyReverb, applyDelay, renderMix, projectContentEnd, softLimit
  };
});
