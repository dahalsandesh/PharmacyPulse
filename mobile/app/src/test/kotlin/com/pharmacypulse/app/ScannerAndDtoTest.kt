package com.pharmacypulse.app

import com.pharmacypulse.app.model.ApiEnvelope
import com.pharmacypulse.app.model.MedicineDto
import com.pharmacypulse.app.model.SaleResultDto
import com.pharmacypulse.app.scanner.BarcodeConsensusGate
import com.pharmacypulse.app.scanner.ScanDeduplicator
import kotlinx.serialization.json.Json
import org.junit.Assert.*
import org.junit.Test

class ScannerAndDtoTest {
  private val json = Json { ignoreUnknownKeys = true }

  @Test
  fun consensusGateRejectsGhostReadsAndAcceptsStableReads() {
    val gate = BarcodeConsensusGate(requiredHits = 2, windowMs = 1_000L)
    assertFalse(gate.register("8901234567890", 100L))
    assertFalse(gate.register("9999999999999", 250L)) // changed value resets
    assertTrue(gate.register("9999999999999", 500L))
    // After accepting, gate resets cleanly
    assertFalse(gate.register("9999999999999", 600L))
  }

  @Test
  fun deduplicatorSuppressesRapidDuplicateWithinCooldown() {
    val dedup = ScanDeduplicator(cooldownMs = 1_500L)
    assertTrue(dedup.shouldAccept("890123", 100L))
    assertFalse(dedup.shouldAccept("890123", 900L))
    assertTrue(dedup.shouldAccept("456789", 950L))
    assertTrue(dedup.shouldAccept("890123", 2_000L))
  }

  @Test
  fun parsesPharmacyPulseEnvelopesWithNullableFields() {
    val medPayload = """
      {"success":true,"data":[{"_id":"m1","name":"Cetirizine 10mg","barcode":null,"sellingPrice":15,"currentStock":40,"stockStatus":{"status":"normal","color":"green","label":"Normal"}}]}
    """.trimIndent()
    val meds = json.decodeFromString<ApiEnvelope<List<MedicineDto>>>(medPayload)
    assertTrue(meds.success)
    assertEquals("Cetirizine 10mg", meds.data?.first()?.name)
    assertNull(meds.data?.first()?.barcode)

    val salePayload = """
      {"success":true,"data":{"sale":{"_id":"s1","invoiceNumber":"INV-0001","billType":"estimate","totalAmount":30,"taxDisclaimer":"Estimate bill only — not an IRD-registered VAT/tax invoice."},"saleItems":[{"medicineName":"Cetirizine 10mg","quantity":2,"unitPrice":15,"lineTotal":30}]}}
    """.trimIndent()
    val sale = json.decodeFromString<ApiEnvelope<SaleResultDto>>(salePayload)
    assertEquals("INV-0001", sale.data?.sale?.invoiceNumber)
    assertEquals("estimate", sale.data?.sale?.billType)
    assertEquals(30.0, sale.data?.saleItems?.first()?.lineTotal ?: 0.0, 0.001)
  }
}
