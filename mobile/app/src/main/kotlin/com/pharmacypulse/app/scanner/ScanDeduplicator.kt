package com.pharmacypulse.app.scanner

/**
 * Suppresses accidental duplicate scans of the same medicine box while a cashier
 * moves it away from the camera lens.
 */
class ScanDeduplicator(
  private val cooldownMs: Long = 1_800L,
) {
  private var lastCode: String? = null
  private var lastAcceptedMs: Long = 0L

  fun shouldAccept(rawValue: String, nowMs: Long): Boolean {
    val code = rawValue.trim()
    if (code.isEmpty()) return false
    if (code == lastCode && nowMs - lastAcceptedMs < cooldownMs) {
      return false
    }
    lastCode = code
    lastAcceptedMs = nowMs
    return true
  }

  fun reset() {
    lastCode = null
    lastAcceptedMs = 0L
  }
}
