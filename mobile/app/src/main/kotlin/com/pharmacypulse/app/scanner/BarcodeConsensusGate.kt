package com.pharmacypulse.app.scanner

/**
 * Requires N consecutive matching barcode frames within a short window before accepting
 * a read, preventing blurry/partial ghost barcodes from adding wrong medicines to the cart.
 */
class BarcodeConsensusGate(
  private val requiredHits: Int = 2,
  private val windowMs: Long = 1_200L,
) {
  private var candidate: String? = null
  private var hits: Int = 0
  private var lastSeenMs: Long = 0L

  fun register(rawValue: String, nowMs: Long): Boolean {
    val value = rawValue.trim()
    if (value.isEmpty()) return false

    if (candidate == value && nowMs - lastSeenMs <= windowMs) {
      hits += 1
    } else {
      candidate = value
      hits = 1
    }
    lastSeenMs = nowMs

    if (hits >= requiredHits) {
      reset()
      return true
    }
    return false
  }

  fun reset() {
    candidate = null
    hits = 0
    lastSeenMs = 0L
  }
}
