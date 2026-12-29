package com.pharmacypulse.app

import com.pharmacypulse.app.util.BillingMath
import org.junit.Assert.*
import org.junit.Test

class BillingMathTest {
  @Test
  fun avoidsFloatingPointDriftAndClampsDiscount() {
    val totals = BillingMath.computeTotals(
      lines = listOf(
        BillingMath.LineInput("ORS", unitPrice = 0.1, quantity = 3.0),
        BillingMath.LineInput("Bandage", unitPrice = 19.99, quantity = 1.0),
      ),
      discount = 999.0,
      vatEnabled = false,
    )
    assertEquals(20.29, totals.subtotal, 0.001)
    assertEquals(20.29, totals.discount, 0.001)
    assertEquals(0.0, totals.taxAmount, 0.001)
    assertEquals(0.0, totals.total, 0.001)
  }

  @Test
  fun appliesVatOnlyWhenEnabledAndSkipsEssentialMedicines() {
    val totals = BillingMath.computeTotals(
      lines = listOf(
        BillingMath.LineInput("Paracetamol 500mg", 100.0, 1.0, category = "essential"),
        BillingMath.LineInput("BP Monitor", 1000.0, 1.0, category = "medical-device"),
      ),
      discount = 0.0,
      vatEnabled = true,
    )
    assertEquals(1100.0, totals.subtotal, 0.001)
    assertEquals(130.0, totals.taxAmount, 0.001)
    assertEquals(1230.0, totals.total, 0.001)
  }

  @Test
  fun validatesSplitTenderAndEstimateDisclaimer() {
    assertTrue(BillingMath.isSplitTenderValid(200.0, 50.0, 70.0, 80.0))
    assertFalse(BillingMath.isSplitTenderValid(200.0, 50.0, 70.0, 70.0))
    assertFalse(BillingMath.isSplitTenderValid(200.0, -10.0, 110.0, 100.0))
    assertTrue(BillingMath.activeDisclaimer(false, "", false).contains("not an IRD", ignoreCase = true))
    assertTrue(BillingMath.activeDisclaimer(true, "", true).contains("not an IRD", ignoreCase = true))
  }
}
