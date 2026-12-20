/*!
 * 声匠 · 引擎自检（不依赖任何第三方包）
 * 运行：node tests/engine-test.js
 * 覆盖：39 种音色合成、WAV 编解码往返、波形编辑基础运算、混音 / FX / 归一化 / 重采样 / 多轨。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const jsDir = path.join(__dirname, '..', 'js');
const A = require(path.join(jsDir, 'audio-engine.js'));
const S = require(path.join(jsDir, 'synth-engine.js'));
const PRESETS = require(path.join(jsDir, 'sfx-presets.js'));
const assetsDir = path.join(__dirname, '..', 'assets');

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok  ' + name); }
  catch (err) { console.error('FAIL  ' + name + '\n', err); process.exitCode = 1; }
}
function stats(data) {
  let peak = 0, sum = 0, bad = 0;
  for (let i = 0; i < data.length; i++) {
    const x = data[i];
    if (!Number.isFinite(x)) { bad++; continue; }
    const a = Math.abs(x); if (a > peak) peak = a; sum += x * x;
  }
  return { peak, rms: Math.sqrt(sum / data.length), bad, len: data.length };
}

console.log('\n[1] 音色库与合成器');
test('124 个音效（39 原有 + 85 扩展），元数据与分类完整', () => {
  assert.strictEqual(S.INSTRUMENTS.length, 124);
  assert.strictEqual(PRESETS.LIST.length, 85);
  assert.strictEqual(S.CATEGORIES.length, 12);
  const ids = new Set();
  S.INSTRUMENTS.forEach(m => {
    assert.ok(!ids.has(m.id), '重复 id: ' + m.id); ids.add(m.id);
    assert.ok(S.CATEGORIES.some(c => c.id === m.cat), '未知分类: ' + m.id + ' (' + m.cat + ')');
    assert.ok(S._internals.SYNTHS[m.id] || m.layers, '缺少合成方式: ' + m.id);
    assert.ok(m.dur > 0 && m.midi >= 0 && m.midi <= 127);
  });
  S.CATEGORIES.forEach(c => assert.ok(S.INSTRUMENTS.some(m => m.cat === c.id), '分类为空: ' + c.id));
});
test('全部音色默认参数输出有限、峰值安全、有声音', () => {
  S.INSTRUMENTS.forEach(m => {
    const st = stats(S.renderNote(m.id, m.midi, m.dur, 0.85, 44100));
    assert.ok(st.bad === 0, m.id + ' 存在非法采样');
    assert.ok(st.peak <= 0.971, m.id + ' 峰值过大: ' + st.peak);
    assert.ok(st.rms > 0.01, m.id + ' 几乎无声: ' + st.rms);
    if (m.oneShot) assert.ok(Math.abs(st.len / 44100 - S.renderNote(m.id, m.midi, 5, 0.85, 44100).length / 44100) < 1e-9, m.id + ' 单发音色时长应固定');
  });
});
test('极端音高（24~108）不产生 NaN / 不超峰值', () => {
  S.INSTRUMENTS.forEach(m => {
    [24, 36, 60, 84, 108].forEach(midi => {
      const st = stats(S.renderNote(m.id, midi, m.oneShot ? m.dur : 0.25, 0.85, 44100));
      assert.strictEqual(st.bad, 0, m.id + '@' + midi);
      assert.ok(st.peak <= 0.971, m.id + '@' + midi + ' peak=' + st.peak);
    });
  });
});
test('长音（3 秒）对可延音音色生效，单发音色保持固定长度', () => {
  S.INSTRUMENTS.forEach(m => {
    const long = stats(S.renderNote(m.id, m.midi, 3, 0.85, 44100));
    assert.strictEqual(long.bad, 0, m.id);
    if (m.oneShot) assert.ok(long.len / 44100 < m.dur + 0.6, m.id + ' 单发音色不应被拉长');
    else assert.ok(long.len / 44100 >= 3, m.id + ' 可延音音色长音过短');
  });
});
test('相同输入波形完全一致（确定性）', () => {
  ['teleport', 'laser', 'explosion', 'magic', 'chip_noise', 'wind'].forEach(id => {
    const meta = S.MAP[id];
    const a = S.renderNote(id, meta.midi, meta.dur, 0.8, 44100);
    const b = S.renderNote(id, meta.midi, meta.dur, 0.8, 44100);
    assert.deepStrictEqual(Array.from(a.slice(0, 2000)), Array.from(b.slice(0, 2000)), id);
  });
});

console.log('\n[2] WAV 编解码');
const wavPath = path.join(assetsDir, 'audio_bianhua.wav');
const wavBytes = fs.readFileSync(wavPath);
const wavAB = wavBytes.buffer.slice(wavBytes.byteOffset, wavBytes.byteOffset + wavBytes.byteLength);
const original = A.decodeWav(wavAB);
test('示例音频解析为 44.1k / 单声道 / 1.8s', () => {
  assert.strictEqual(original.sampleRate, 44100);
  assert.strictEqual(original.channels.length, 1);
  assert.strictEqual(A.bufferLength(original), 79380);
  assert.ok(Math.abs(A.bufferDuration(original) - 1.8) < 1e-9);
});
test('16-bit WAV 编码→解码最大误差 < 1/30000', () => {
  const enc = A.encodeWav(original, 16);
  assert.strictEqual(enc.byteLength, 44 + 79380 * 2);
  const dec = A.decodeWav(enc);
  let md = 0;
  for (let i = 0; i < 79380; i++) md = Math.max(md, Math.abs(dec.channels[0][i] - original.channels[0][i]));
  assert.ok(md < 1 / 30000, 'max diff ' + md);
});
test('24-bit WAV 编码→解码可用', () => {
  const short = { sampleRate: 48000, channels: [new Float32Array([0, 0.5, -0.5, 0.999, -0.999])] };
  const enc = A.encodeWav(short, 24);
  assert.strictEqual(enc.byteLength, 44 + 5 * 3);
  const dec = A.decodeWav(enc);
  [0, 0.5, -0.5].forEach((v, i) => assert.ok(Math.abs(dec.channels[0][i] - v) < 1e-4));
});
test('PCM16 Base64 存取往返', () => {
  const b64 = A.channelsToPcm16Base64(original.channels);
  const back = A.pcm16Base64ToChannels(b64, 79380, 1);
  let md = 0;
  for (let i = 0; i < 79380; i++) md = Math.max(md, Math.abs(back[0][i] - original.channels[0][i]));
  assert.ok(md < 1 / 30000);
});

console.log('\n[3] 波形编辑基础运算');
test('淡入：开头为 0，中段上升，结尾接近原值', () => {
  const ch = A.cloneChannels(original.channels);
  const before = ch[0][4409];
  A.fadeRegion(ch, 0, 4410, 'in');
  assert.ok(Math.abs(ch[0][0]) < 1e-6);
  assert.ok(Math.abs(ch[0][4409]) > Math.abs(before) * 0.95);
});
test('归一化到 -1 dBFS', () => {
  const ch = A.cloneChannels(original.channels);
  A.normalizeRegion(ch, 0, ch[0].length);
  assert.ok(Math.abs(A.regionPeak(ch, 0, ch[0].length) - A.dbToGain(-1)) < 1e-4);
});
test('区域反向', () => {
  const ch = [Float32Array.from([1, 2, 3, 4, 5])];
  A.reverseRegion(ch, 1, 4);
  assert.deepStrictEqual(Array.from(ch[0]), [1, 4, 3, 2, 5]);
});

console.log('\n[4] 多轨混音 / FX / 导出');
const audioTrack = {
  id: 't1', type: 'audio', name: 'orig', volume: 1, pan: 0, muted: false, solo: false,
  clips: [{ id: 'c1', type: 'audio', start: 0, gain: 1, fadeIn: 0, fadeOut: 0, buffer: original }]
};
const instTrack = {
  id: 't2', type: 'instrument', name: 'teleport', instrument: 'teleport', volume: 0.9, pan: -0.25, muted: false, solo: false,
  clips: [{ id: 'c2', type: 'instrument', start: 0, duration: 2, gain: 1, notes: [{ id: 'n1', start: 0, dur: 1.2, midi: 60, vel: 0.85 }] }]
};
function mkProject(master, tracks) {
  return { name: 'test', bpm: 120, master: master || { gain: 1, reverb: 0, delayMix: 0, delayFeedback: 35, delayDiv: 1 }, tracks: tracks || [audioTrack] };
}
test('干声混音：裁尾后保留全部有效波形（约 1.8s），峰值与原始一致', () => {
  const r = A.renderMix(mkProject(), { trimTail: true, normalize: false });
  assert.ok(Math.abs(r.peak - 0.845) < 0.01, 'peak ' + r.peak);
  assert.ok(r.duration > 1.78 && r.duration < 1.9, 'dur ' + r.duration);
});
test('归一化开启时峰值为 -1 dBFS', () => {
  const r = A.renderMix(mkProject(), { trimTail: true, normalize: true });
  assert.ok(Math.abs(r.peak - A.dbToGain(-1)) < 1e-3, 'peak ' + r.peak);
});
test('音轨静音 / 独奏逻辑', () => {
  const p = mkProject(null, [audioTrack, instTrack]);
  p.tracks[0].muted = true;
  const r1 = A.renderMix(p, { trimTail: true });
  assert.ok(r1.duration < 1.7 && r1.peak > 0.2, 'muted orig');
  p.tracks[0].muted = false; p.tracks[1].solo = true;
  const r2 = A.renderMix(p, { trimTail: true });
  assert.ok(r2.duration < 1.7 && Math.abs(r2.peak - r1.peak) < 0.02, 'solo inst');
});
test('混响 / 延迟增加尾音且归一化后不削波', () => {
  [['reverb', { gain: 1, reverb: 45, delayMix: 0, delayFeedback: 35, delayDiv: 1 }],
   ['delay', { gain: 1, reverb: 0, delayMix: 45, delayFeedback: 35, delayDiv: 0.75 }],
   ['both+loud', { gain: 2.2, reverb: 45, delayMix: 40, delayFeedback: 40, delayDiv: 1 }]].forEach(([label, m]) => {
    const r = A.renderMix(mkProject(m, [audioTrack, instTrack]), { trimTail: true, normalize: true });
    const minDur = label === 'delay' ? 2.5 : 1.9;
    assert.ok(r.duration > minDur, label + ' 尾音过短: ' + r.duration);
    assert.ok(r.peak <= 1.0 && Math.abs(r.peak - A.dbToGain(-1)) < 0.01, label + ' peak ' + r.peak);
    assert.strictEqual(stats(r.buffer.channels[0]).bad + stats(r.buffer.channels[1]).bad, 0, label);
  });
});
test('48 kHz / 单声道 / 24-bit 导出格式正确', () => {
  const r = A.renderMix(mkProject({ gain: 1, reverb: 20, delayMix: 0, delayFeedback: 35, delayDiv: 1 }, [audioTrack, instTrack]),
    { normalize: true, trimTail: true, sampleRate: 48000, channels: 'mono' });
  assert.strictEqual(r.buffer.sampleRate, 48000);
  assert.strictEqual(r.buffer.channels.length, 1);
  assert.ok(Math.abs(r.buffer.channels[0].length / 48000 - r.duration) < 0.001);
  const enc = A.encodeWav(r.buffer, 24);
  const dec = A.decodeWav(enc);
  assert.strictEqual(dec.sampleRate, 48000);
  assert.strictEqual(dec.channels.length, 1);
});
test('片段右边界会截断超出的音符', () => {
  const p = mkProject({ gain: 1, reverb: 0, delayMix: 0 }, [{
    id: 't3', type: 'instrument', name: 'late', instrument: 'teleport', volume: 1, pan: 0, muted: false, solo: false,
    clips: [{ id: 'c3', type: 'instrument', start: 0, duration: 0.5, gain: 1, notes: [{ id: 'n3', start: 0.6, dur: 1.2, midi: 60, vel: 0.85 }] }]
  }]);
  assert.strictEqual(A.projectContentEnd(p), 0);
  const r = A.renderMix(p, { trimTail: true });
  assert.ok(r.peak < 1e-4, 'peak ' + r.peak);
});

console.log('\n引擎测试完成：' + passed + ' 项通过' + (process.exitCode ? '（存在失败）' : '') + '\n');
