export interface MidiNoteEvent {
  startSec: number;
  durationSec: number;
  midiNote: number;
  velocity: number; // 0..1
  channel: number;
}

export interface ParsedMidiSequence {
  notes: MidiNoteEvent[];
  totalDurationSec: number;
  bpm: number;
}

interface RawMidiNote {
  startTick: number;
  endTick: number;
  midiNote: number;
  velocity: number;
  channel: number;
}

interface TempoEvent {
  tick: number;
  usPerBeat: number;
}

function readUint16BE(view: DataView, offset: number): number {
  return view.getUint16(offset, false);
}

function readUint32BE(view: DataView, offset: number): number {
  return view.getUint32(offset, false);
}

function readAscii(bytes: Uint8Array, offset: number, length: number): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += String.fromCharCode(bytes[offset + i]);
  }
  return out;
}

function readVarLen(bytes: Uint8Array, posRef: { pos: number }, end: number): number {
  let value = 0;
  while (posRef.pos < end) {
    const b = bytes[posRef.pos++];
    value = (value << 7) | (b & 0x7f);
    if ((b & 0x80) === 0) break;
  }
  return value;
}

export function parseMidiBuffer(buffer: ArrayBuffer): ParsedMidiSequence | null {
  if (buffer.byteLength < 14) return null;
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);

  if (readAscii(bytes, 0, 4) !== 'MThd') return null;
  const headerLen = readUint32BE(view, 4);
  if (headerLen < 6 || 8 + headerLen > bytes.length) return null;

  const numTracks = readUint16BE(view, 10);
  const division = readUint16BE(view, 12);
  if (division <= 0 || (division & 0x8000) !== 0) {
    // SMPTE timecode not expected for standard MIDI music files
    return null;
  }

  let offset = 8 + headerLen;
  const rawNotes: RawMidiNote[] = [];
  const tempoEvents: TempoEvent[] = [{ tick: 0, usPerBeat: 500000 }];
  let maxTick = 0;

  for (let t = 0; t < numTracks && offset + 8 <= bytes.length; t++) {
    const chunkId = readAscii(bytes, offset, 4);
    const chunkLen = readUint32BE(view, offset + 4);
    offset += 8;
    const chunkEnd = Math.min(bytes.length, offset + chunkLen);

    if (chunkId !== 'MTrk') {
      offset = chunkEnd;
      continue;
    }

    const posRef = { pos: offset };
    let tick = 0;
    let runningStatus = 0;
    const openNotes = new Map<number, { startTick: number; velocity: number }[]>();

    while (posRef.pos < chunkEnd) {
      const delta = readVarLen(bytes, posRef, chunkEnd);
      tick += delta;
      if (posRef.pos >= chunkEnd) break;

      let status = bytes[posRef.pos];
      if (status < 0x80) {
        status = runningStatus;
      } else {
        posRef.pos++;
        if (status < 0xf0) {
          runningStatus = status;
        }
      }

      if (status === 0xff) {
        if (posRef.pos >= chunkEnd) break;
        const metaType = bytes[posRef.pos++];
        const metaLen = readVarLen(bytes, posRef, chunkEnd);
        if (metaType === 0x51 && metaLen === 3 && posRef.pos + 3 <= chunkEnd) {
          const usPerBeat =
            (bytes[posRef.pos] << 16) |
            (bytes[posRef.pos + 1] << 8) |
            bytes[posRef.pos + 2];
          if (usPerBeat > 0) {
            tempoEvents.push({ tick, usPerBeat });
          }
        }
        posRef.pos = Math.min(chunkEnd, posRef.pos + metaLen);
      } else if (status === 0xf0 || status === 0xf7) {
        const sysexLen = readVarLen(bytes, posRef, chunkEnd);
        posRef.pos = Math.min(chunkEnd, posRef.pos + sysexLen);
      } else {
        const cmd = status & 0xf0;
        const ch = status & 0x0f;
        if (posRef.pos >= chunkEnd) break;
        const d1 = bytes[posRef.pos++];
        const hasTwoBytes = cmd !== 0xc0 && cmd !== 0xd0;
        const d2 = hasTwoBytes && posRef.pos < chunkEnd ? bytes[posRef.pos++] : 0;

        if (cmd === 0x90 && d2 > 0) {
          const key = (ch << 8) | d1;
          let stack = openNotes.get(key);
          if (!stack) {
            stack = [];
            openNotes.set(key, stack);
          }
          stack.push({ startTick: tick, velocity: d2 / 127 });
        } else if (cmd === 0x80 || (cmd === 0x90 && d2 === 0)) {
          const key = (ch << 8) | d1;
          const stack = openNotes.get(key);
          const started = stack?.shift();
          if (started) {
            rawNotes.push({
              startTick: started.startTick,
              endTick: Math.max(started.startTick + 1, tick),
              midiNote: d1,
              velocity: started.velocity,
              channel: ch,
            });
          }
        }
      }
    }

    maxTick = Math.max(maxTick, tick);
    for (const [key, stack] of openNotes.entries()) {
      const ch = (key >> 8) & 0x0f;
      const midiNote = key & 0xff;
      for (const item of stack) {
        rawNotes.push({
          startTick: item.startTick,
          endTick: Math.max(item.startTick + 1, tick),
          midiNote,
          velocity: item.velocity,
          channel: ch,
        });
      }
    }

    offset = chunkEnd;
  }

  // Collapse duplicate tick tempo events (keep last at each tick)
  tempoEvents.sort((a, b) => a.tick - b.tick);
  const compactTempo: { tick: number; usPerBeat: number; secAtTick: number }[] = [];
  for (const ev of tempoEvents) {
    const prev = compactTempo[compactTempo.length - 1];
    if (prev && prev.tick === ev.tick) {
      prev.usPerBeat = ev.usPerBeat;
    } else {
      const secAtTick = prev
        ? prev.secAtTick + ((ev.tick - prev.tick) / division) * (prev.usPerBeat / 1_000_000)
        : 0;
      compactTempo.push({ tick: ev.tick, usPerBeat: ev.usPerBeat, secAtTick });
    }
  }

  const tickToSec = (targetTick: number): number => {
    let seg = compactTempo[0];
    for (let i = 1; i < compactTempo.length; i++) {
      if (compactTempo[i].tick <= targetTick) seg = compactTempo[i];
      else break;
    }
    return seg.secAtTick + ((targetTick - seg.tick) / division) * (seg.usPerBeat / 1_000_000);
  };

  const notes: MidiNoteEvent[] = rawNotes
    .map((n) => {
      const startSec = tickToSec(n.startTick);
      const endSec = tickToSec(n.endTick);
      return {
        startSec,
        durationSec: Math.max(0.04, endSec - startSec),
        midiNote: n.midiNote,
        velocity: n.velocity,
        channel: n.channel,
      };
    })
    .sort((a, b) => a.startSec - b.startSec || a.midiNote - b.midiNote);

  const totalDurationSec = Math.max(0.5, tickToSec(maxTick));
  const initialUs = compactTempo[0]?.usPerBeat ?? 500000;

  return {
    notes,
    totalDurationSec,
    bpm: 60_000_000 / initialUs,
  };
}
