package com.pharmacypulse.app.util

import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToLong

/**
 * Pure integer-paisa cart, optional Nepal VAT (13%, OFF by default),
 * non-IRD estimate disclaimer, and split tender validation helpers.
 */
object BillingMath {
  const val DEFAULT_ESTIMATE_DISCLAIMER =
    "Estimate bill only — not an IRD-registered VAT/tax invoice."
  const val DEFAULT_TAX_DISCLAIMER =
    "Computer-generated VAT invoice issued as per Nepal IRD rules."

  private val essentialKeywords = listOf(
    "paracetamol", "ibuprofen", "aspirin", "amoxicillin", "azithromycin",
    "cetirizine", "cetrizine", "dextromethorphan", "salbutamol", "metformin",
    "atenolol", "ors", "insulin", "adrenaline", "epinephrine", "heparin",
    "warfarin", "digoxin", "nitroglycerin", "morphine",
  )

  fun toPaisa(amount: Double): Long = (amount * 100.0).roundToLong()

  fun fromPaisa(paisa: Long): Double = paisa / 100.0

  fun isVatExempt(name: String, category: String = "", taxExempt: Boolean? = null): Boolean {
    if (taxExempt != null) return taxExempt
    val cat = category.lowercase()
    if (cat == "essential" || cat == "life-saving" || cat == "exempt") return true
    val lower = name.lowercase()
    return essentialKeywords.any { lower.contains(it) }
  }

  data class LineInput(
    val name: String,
    val unitPrice: Double,
    val quantity: Double,
    val category: String = "",
    val taxExempt: Boolean? = null,
  )

  data class Totals(
    val subtotal: Double,
    val discount: Double,
    val taxAmount: Double,
    val total: Double,
  )

  fun computeTotals(
    lines: List<LineInput>,
    discount: Double = 0.0,
    vatEnabled: Boolean = false,
  ): Totals {
    var subtotalPaisa = 0L
    var taxablePaisa = 0L
    var taxPaisa = 0L

    for (line in lines) {
      val qty = max(0.0, line.quantity)
      val unitPaisa = max(0L, toPaisa(line.unitPrice))
      val linePaisa = (unitPaisa * qty).roundToLong()
      val exempt = !vatEnabled || isVatExempt(line.name, line.category, line.taxExempt)
      subtotalPaisa += linePaisa
      if (!exempt) {
        taxablePaisa += linePaisa
        taxPaisa += (linePaisa * 0.13).roundToLong()
      }
    }

    val clampedDiscountPaisa = min(max(0L, toPaisa(discount)), subtotalPaisa)
    val adjustedTaxPaisa = if (vatEnabled && clampedDiscountPaisa > 0L && subtotalPaisa > 0L && taxablePaisa > 0L) {
      val taxableAfter = max(0L, taxablePaisa - (clampedDiscountPaisa * taxablePaisa) / subtotalPaisa)
      (taxableAfter * 0.13).roundToLong()
    } else {
      taxPaisa
    }

    val totalPaisa = subtotalPaisa - clampedDiscountPaisa + adjustedTaxPaisa
    return Totals(
      subtotal = fromPaisa(subtotalPaisa),
      discount = fromPaisa(clampedDiscountPaisa),
      taxAmount = fromPaisa(adjustedTaxPaisa),
      total = fromPaisa(totalPaisa),
    )
  }

  fun isSplitTenderValid(total: Double, cash: Double, digital: Double, credit: Double): Boolean {
    if (cash < 0.0 || digital < 0.0 || credit < 0.0) return false
    val diff = kotlin.math.abs(toPaisa(total) - (toPaisa(cash) + toPaisa(digital) + toPaisa(credit)))
    return diff <= 1L
  }

  fun activeDisclaimer(vatEnabled: Boolean, estimateDisclaimer: String, isEstimate: Boolean): String {
    if (vatEnabled && !isEstimate) return DEFAULT_TAX_DISCLAIMER
    return estimateDisclaimer.ifBlank { DEFAULT_ESTIMATE_DISCLAIMER }
  }
}
