function defaultNow() {
  return globalThis.performance?.now?.() ?? Date.now()
}

function percentile(sorted, fraction) {
  if (sorted.length === 0) return null
  const index = (sorted.length - 1) * fraction
  const lower = Math.floor(index)
  const upper = Math.ceil(index)
  if (lower === upper) return sorted[lower]
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (index - lower)
}

export function isBenchmarkEnabled(search = globalThis.location?.search ?? '') {
  return new URLSearchParams(search).get('bench') === '1'
}

export class FrameBenchmark {
  constructor({ enabled = false, maxSamples = 36000, now = defaultNow } = {}) {
    if (!Number.isInteger(maxSamples) || maxSamples < 1) {
      throw new RangeError('maxSamples must be a positive integer')
    }

    this.enabled = enabled
    this.maxSamples = maxSamples
    this.now = now
    this.sampleBuffer = new Float64Array(maxSamples)
    this.sampleCount = 0
    this.nextSampleIndex = 0
    this.startedAtMs = null
    this.lastFrameAtMs = null
  }

  get samples() {
    const samples = new Array(this.sampleCount)
    const oldestIndex =
      this.sampleCount === this.maxSamples ? this.nextSampleIndex : 0
    for (let index = 0; index < this.sampleCount; index += 1) {
      samples[index] = this.sampleBuffer[(oldestIndex + index) % this.maxSamples]
    }
    return samples
  }

  recordFrame(timeMs = this.now()) {
    if (!this.enabled) return
    if (this.startedAtMs == null) this.startedAtMs = timeMs
    if (this.lastFrameAtMs != null) {
      const interval = timeMs - this.lastFrameAtMs
      if (Number.isFinite(interval) && interval >= 0) {
        this.sampleBuffer[this.nextSampleIndex] = interval
        this.nextSampleIndex = (this.nextSampleIndex + 1) % this.maxSamples
        this.sampleCount = Math.min(this.sampleCount + 1, this.maxSamples)
      }
    }
    this.lastFrameAtMs = timeMs
  }

  snapshot(timeMs = this.now()) {
    if (!this.enabled) {
      return Object.freeze({ enabled: false })
    }

    const samples = this.samples
    const sorted = samples.sort((a, b) => a - b)
    let total = 0
    let longFramesOver33Ms = 0
    for (const value of samples) {
      total += value
      if (value > 33) longFramesOver33Ms += 1
    }
    const meanFrameMs = samples.length === 0 ? null : total / samples.length
    const elapsedMs =
      this.startedAtMs == null ? 0 : Math.max(0, timeMs - this.startedAtMs)
    const heap = globalThis.performance?.memory

    return {
      enabled: true,
      sampleCount: samples.length,
      elapsedMs,
      meanFrameMs,
      averageFps: meanFrameMs == null || meanFrameMs === 0 ? null : 1000 / meanFrameMs,
      p50FrameMs: percentile(sorted, 0.5),
      p95FrameMs: percentile(sorted, 0.95),
      p99FrameMs: percentile(sorted, 0.99),
      longFramesOver33Ms,
      jsHeapUsedBytes: Number.isFinite(heap?.usedJSHeapSize)
        ? heap.usedJSHeapSize
        : null
    }
  }
}

export function formatBenchmarkSnapshot(snapshot) {
  if (!snapshot.enabled) return ''
  const format = value => (value == null ? 'n/a' : value.toFixed(2))
  return [
    `samples ${snapshot.sampleCount}`,
    `fps ${format(snapshot.averageFps)}`,
    `p50 ${format(snapshot.p50FrameMs)} ms`,
    `p95 ${format(snapshot.p95FrameMs)} ms`,
    `p99 ${format(snapshot.p99FrameMs)} ms`,
    `>33 ms ${snapshot.longFramesOver33Ms}`,
    `JS heap ${snapshot.jsHeapUsedBytes ?? 'unsupported'}`
  ].join('\n')
}
