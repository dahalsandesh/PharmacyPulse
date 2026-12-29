package com.pharmacypulse.app.util

import android.content.Context
import android.content.Intent
import android.print.PrintAttributes
import android.print.PrintManager
import android.text.Html
import android.webkit.WebView
import android.webkit.WebViewClient
import com.pharmacypulse.app.model.BrandingDto
import com.pharmacypulse.app.model.ReceiptPreview
import java.util.Locale

/**
 * Generates an 80mm-ready HTML thermal receipt / estimate slip (with the small non-IRD
 * note below) for Android's PrintManager, plus plain-text WhatsApp / system share export.
 */
object ThermalPrintHelper {
  private fun esc(text: String): String = Html.escapeHtml(text)

  fun buildShareText(receipt: ReceiptPreview, branding: BrandingDto): String {
    val shop = branding.appName.ifBlank { branding.pharmacyName.ifBlank { "PharmacyPulse" } }
    val label = if (receipt.isEstimate || !receipt.vatEnabled) "Estimate Slip" else "Tax Invoice"
    return buildString {
      appendLine("*$shop* — $label #${receipt.docNumber}")
      if (receipt.customerName.isNotBlank()) appendLine("Customer: ${receipt.customerName}")
      appendLine()
      receipt.items.forEach { item ->
        appendLine("- ${item.medicineName} x${item.quantity} = NPR ${String.format(Locale.US, "%.2f", item.lineTotal)}")
      }
      appendLine()
      if (receipt.discount > 0.0) appendLine("Discount: -NPR ${String.format(Locale.US, "%.2f", receipt.discount)}")
      if (receipt.vatEnabled && receipt.taxAmount > 0.0) appendLine("VAT (13%): NPR ${String.format(Locale.US, "%.2f", receipt.taxAmount)}")
      appendLine("*Total: NPR ${String.format(Locale.US, "%.2f", receipt.totalAmount)}*")
      if (receipt.paymentMethod.isNotBlank()) appendLine("Payment: ${receipt.paymentMethod.uppercase()}")
      appendLine()
      appendLine(branding.billingSettings.receiptFooter)
      append("_${receipt.disclaimer.ifBlank { BillingMath.DEFAULT_ESTIMATE_DISCLAIMER }}_")
    }
  }

  fun shareReceipt(context: Context, receipt: ReceiptPreview, branding: BrandingDto) {
    val sendIntent = Intent(Intent.ACTION_SEND).apply {
      type = "text/plain"
      putExtra(Intent.EXTRA_TEXT, buildShareText(receipt, branding))
    }
    context.startActivity(Intent.createChooser(sendIntent, "Share ${receipt.docNumber}"))
  }

  fun buildThermalHtml(receipt: ReceiptPreview, branding: BrandingDto): String {
    val shop = branding.appName.ifBlank { branding.pharmacyName.ifBlank { "PharmacyPulse" } }
    val docTitle = if (receipt.isEstimate || !receipt.vatEnabled) "ESTIMATE SLIP" else "TAX INVOICE"
    val rows = receipt.items.joinToString("") { item ->
      "<tr><td>${esc(item.medicineName)}<br/><small>${item.quantity} x ${String.format(Locale.US, "%.2f", item.unitPrice)}</small></td>" +
        "<td style='text-align:right;vertical-align:top'>${String.format(Locale.US, "%.2f", item.lineTotal)}</td></tr>"
    }
    val meta = listOfNotNull(
      branding.address.takeIf { it.isNotBlank() },
      branding.phone.takeIf { it.isNotBlank() }?.let { "Tel: $it" },
      branding.pan.takeIf { it.isNotBlank() }?.let { if (receipt.vatEnabled) "PAN/VAT: $it" else "PAN: $it" },
    ).joinToString("<br/>") { esc(it) }
    val disclaimer = receipt.disclaimer.ifBlank { BillingMath.DEFAULT_ESTIMATE_DISCLAIMER }

    return """
      <!doctype html>
      <html>
        <head>
          <meta charset="utf-8"/>
          <style>
            @page { margin: 4mm; }
            body { font-family: monospace; width: 72mm; margin: 0 auto; color: #111; font-size: 11px; }
            .center { text-align: center; }
            .line { border-top: 1px dashed #444; margin: 6px 0; }
            table { width: 100%; border-collapse: collapse; }
            td { padding: 3px 0; }
            .note { font-size: 9px; color: #555; margin-top: 6px; }
          </style>
        </head>
        <body>
          <div class="center" style="font-size:14px;font-weight:bold">${esc(shop)}</div>
          ${if (meta.isNotEmpty()) "<div class='center' style='font-size:10px'>$meta</div>" else ""}
          <div class="center" style="margin-top:4px"><b>$docTitle #${esc(receipt.docNumber)}</b></div>
          ${if (receipt.customerName.isNotBlank()) "<div class='center'>Customer: ${esc(receipt.customerName)}</div>" else ""}
          ${if (receipt.paymentMethod.isNotBlank()) "<div class='center'>Payment: ${esc(receipt.paymentMethod.uppercase())}</div>" else ""}
          <div class="line"></div>
          <table>$rows</table>
          <div class="line"></div>
          <table>
            <tr><td>Subtotal</td><td style="text-align:right">${String.format(Locale.US, "%.2f", receipt.subtotal)}</td></tr>
            ${if (receipt.discount > 0.0) "<tr><td>Discount</td><td style='text-align:right'>-${String.format(Locale.US, "%.2f", receipt.discount)}</td></tr>" else ""}
            ${if (receipt.vatEnabled && receipt.taxAmount > 0.0) "<tr><td>VAT (13%)</td><td style='text-align:right'>${String.format(Locale.US, "%.2f", receipt.taxAmount)}</td></tr>" else ""}
            <tr><td style="font-size:13px;font-weight:bold">TOTAL</td><td style="text-align:right;font-size:13px;font-weight:bold">NPR ${String.format(Locale.US, "%.2f", receipt.totalAmount)}</td></tr>
          </table>
          <div class="line"></div>
          <div class="center">${esc(branding.billingSettings.receiptFooter)}</div>
          <div class="center note">${esc(disclaimer)}</div>
          <div class="center note">Powered by PharmacyPulse</div>
        </body>
      </html>
    """.trimIndent()
  }

  fun printReceipt(context: Context, receipt: ReceiptPreview, branding: BrandingDto) {
    val html = buildThermalHtml(receipt, branding)
    val webView = WebView(context).apply { settings.javaScriptEnabled = false }
    webView.webViewClient = object : WebViewClient() {
      override fun onPageFinished(view: WebView?, url: String?) {
        val manager = context.getSystemService(Context.PRINT_SERVICE) as? PrintManager ?: return
        val jobName = "PharmacyPulse-${receipt.docNumber}"
        manager.print(jobName, webView.createPrintDocumentAdapter(jobName), PrintAttributes.Builder().build())
      }
    }
    webView.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null)
  }
}
