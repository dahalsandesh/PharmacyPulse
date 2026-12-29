package com.pharmacypulse.app.ui.components

import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Print
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.pharmacypulse.app.model.BrandingDto
import com.pharmacypulse.app.model.ReceiptPreview
import com.pharmacypulse.app.util.BillingMath
import com.pharmacypulse.app.util.EmvQrBuilder
import com.pharmacypulse.app.util.ThermalPrintHelper
import java.util.Locale

@Composable
fun DynamicQrDialog(
  branding: BrandingDto,
  amountNpr: Double,
  reference: String,
  busy: Boolean,
  onConfirmPaid: () -> Unit,
  onDismiss: () -> Unit,
) {
  val bs = branding.billingSettings
  val bitmap = remember(amountNpr, reference, bs.qrMerchantCode, bs.bankAccountNumber) {
    val payload = EmvQrBuilder.buildDynamicQrPayload(
      storeName = bs.bankAccountName.ifBlank { branding.appName },
      merchantCode = bs.qrMerchantCode,
      providerLabel = bs.qrProviderLabel,
      bankAccountNumber = bs.bankAccountNumber,
      autoFillRemarks = bs.qrAutoFillRemarks,
      amountNpr = amountNpr,
      reference = reference,
    )
    EmvQrBuilder.renderQrBitmap(payload, 460)
  }

  AlertDialog(
    onDismissRequest = onDismiss,
    title = { Text(bs.qrProviderLabel.ifBlank { "Fonepay / NepalQR" }, fontWeight = FontWeight.Bold) },
    text = {
      Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("NPR ${String.format(Locale.US, "%.2f", amountNpr)}", fontSize = 24.sp, fontWeight = FontWeight.ExtraBold)
        Image(bitmap = bitmap, contentDescription = "Payment QR", modifier = Modifier.size(210.dp))
        Text("Scan with Fonepay / eSewa / Khalti / Mobile Banking\nRef: $reference", fontSize = 11.sp, textAlign = TextAlign.Center, color = Color.Gray)
      }
    },
    confirmButton = {
      Button(onClick = onConfirmPaid, enabled = !busy) { Text("Payment Received") }
    },
    dismissButton = {
      TextButton(onClick = onDismiss, enabled = !busy) { Text("Cancel") }
    },
  )
}

@Composable
fun ReceiptPreviewDialog(
  receipt: ReceiptPreview,
  branding: BrandingDto,
  onDismiss: () -> Unit,
) {
  val context = LocalContext.current
  val docLabel = if (receipt.isEstimate || !receipt.vatEnabled) "ESTIMATE SLIP" else "TAX INVOICE"
  val disclaimer = receipt.disclaimer.ifBlank { BillingMath.DEFAULT_ESTIMATE_DISCLAIMER }

  AlertDialog(
    onDismissRequest = onDismiss,
    title = {
      Column {
        Text("$docLabel #${receipt.docNumber}", fontWeight = FontWeight.Bold, fontSize = 16.sp)
        Text(branding.appName.ifBlank { "PharmacyPulse" }, fontSize = 12.sp, color = Color.Gray)
      }
    },
    text = {
      Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        if (receipt.customerName.isNotBlank()) {
          Text("Customer: ${receipt.customerName}", fontSize = 12.sp)
        }
        HorizontalDivider()
        LazyColumn(modifier = Modifier.heightIn(max = 200.dp)) {
          items(receipt.items) { line ->
            Row(modifier = Modifier.fillMaxWidth().padding(vertical = 2.dp), horizontalArrangement = Arrangement.SpaceBetween) {
              Text("${line.medicineName} x${line.quantity}", fontSize = 12.sp, modifier = Modifier.weight(1f))
              Text(String.format(Locale.US, "%.2f", line.lineTotal), fontSize = 12.sp, fontFamily = FontFamily.Monospace)
            }
          }
        }
        HorizontalDivider()
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
          Text("Subtotal", fontSize = 12.sp)
          Text(String.format(Locale.US, "%.2f", receipt.subtotal), fontSize = 12.sp, fontFamily = FontFamily.Monospace)
        }
        if (receipt.discount > 0.0) {
          Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text("Discount", fontSize = 12.sp, color = Color(0xFFDC2626))
            Text("-${String.format(Locale.US, "%.2f", receipt.discount)}", fontSize = 12.sp, color = Color(0xFFDC2626), fontFamily = FontFamily.Monospace)
          }
        }
        if (receipt.vatEnabled && receipt.taxAmount > 0.0) {
          Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text("VAT (13%)", fontSize = 12.sp)
            Text(String.format(Locale.US, "%.2f", receipt.taxAmount), fontSize = 12.sp, fontFamily = FontFamily.Monospace)
          }
        }
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
          Text("TOTAL", fontWeight = FontWeight.Bold)
          Text("NPR ${String.format(Locale.US, "%.2f", receipt.totalAmount)}", fontWeight = FontWeight.ExtraBold, fontFamily = FontFamily.Monospace)
        }
        Spacer(Modifier.height(4.dp))
        Text(
          disclaimer,
          fontSize = 10.sp,
          lineHeight = 13.sp,
          color = Color(0xFF64748B),
          textAlign = TextAlign.Center,
          modifier = Modifier.fillMaxWidth(),
        )
        Spacer(Modifier.height(4.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
          OutlinedButton(
            onClick = { ThermalPrintHelper.shareReceipt(context, receipt, branding) },
            modifier = Modifier.weight(1f),
            shape = RoundedCornerShape(10.dp),
          ) {
            Icon(Icons.Filled.Share, contentDescription = null, modifier = Modifier.size(16.dp))
            Spacer(Modifier.width(4.dp))
            Text("Share", fontSize = 12.sp)
          }
          Button(
            onClick = { ThermalPrintHelper.printReceipt(context, receipt, branding) },
            modifier = Modifier.weight(1f),
            shape = RoundedCornerShape(10.dp),
          ) {
            Icon(Icons.Filled.Print, contentDescription = null, modifier = Modifier.size(16.dp))
            Spacer(Modifier.width(4.dp))
            Text("Print", fontSize = 12.sp)
          }
        }
      }
    },
    confirmButton = {
      TextButton(onClick = onDismiss) { Text("Done") }
    },
  )
}
