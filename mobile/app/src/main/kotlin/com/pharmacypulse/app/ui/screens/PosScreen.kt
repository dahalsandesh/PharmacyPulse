package com.pharmacypulse.app.ui.screens

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.pharmacypulse.app.model.MedicineDto
import com.pharmacypulse.app.scanner.CameraScannerView
import com.pharmacypulse.app.ui.theme.PulseAmber
import com.pharmacypulse.app.ui.theme.PulseRed
import com.pharmacypulse.app.ui.theme.PulseTeal
import com.pharmacypulse.app.viewmodel.AppUiState
import com.pharmacypulse.app.viewmodel.PharmacyViewModel
import java.util.Locale

private val PAYMENT_OPTIONS = listOf(
  "cash" to "Cash",
  "qr" to "QR",
  "esewa" to "eSewa",
  "khalti" to "Khalti",
  "credit" to "Udharo",
  "split" to "Split",
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PosScreen(state: AppUiState, vm: PharmacyViewModel) {
  val context = LocalContext.current
  var query by remember { mutableStateOf("") }
  var camEnabled by remember { mutableStateOf(false) }
  var showCartSheet by remember { mutableStateOf(false) }

  val permLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
    camEnabled = granted
  }

  val filtered = remember(state.medicines, query) {
    val q = query.trim().lowercase()
    if (q.isEmpty()) state.medicines
    else state.medicines.filter {
      it.name.lowercase().contains(q) ||
        it.genericName.orEmpty().lowercase().contains(q) ||
        it.barcode.orEmpty().contains(q)
    }
  }

  val totals = vm.cartTotals()

  Column(modifier = Modifier.fillMaxSize().padding(horizontal = 12.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
      OutlinedTextField(
        value = query,
        onValueChange = { query = it },
        placeholder = { Text("Search medicine or barcode...", fontSize = 13.sp) },
        leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null) },
        singleLine = true,
        shape = RoundedCornerShape(12.dp),
        modifier = Modifier.weight(1f),
      )
      FilledTonalIconButton(
        onClick = {
          if (camEnabled) {
            camEnabled = false
          } else {
            val ok = ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
            if (ok) camEnabled = true else permLauncher.launch(Manifest.permission.CAMERA)
          }
        },
        colors = IconButtonDefaults.filledTonalIconButtonColors(
          containerColor = if (camEnabled) PulseTeal else MaterialTheme.colorScheme.primaryContainer,
          contentColor = if (camEnabled) Color.White else MaterialTheme.colorScheme.onPrimaryContainer,
        ),
      ) {
        Icon(if (camEnabled) Icons.Filled.VideocamOff else Icons.Filled.QrCodeScanner, contentDescription = "Toggle Camera Scanner")
      }
    }

    if (camEnabled) {
      CameraScannerView(
        modifier = Modifier.fillMaxWidth().height(150.dp),
        onBarcodeAccepted = { code -> vm.scanBarcodeForPos(code) },
      )
    }

    LazyColumn(
      modifier = Modifier.weight(1f),
      verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
      items(filtered, key = { it.id }) { med ->
        MedicinePosRow(med = med, onAdd = { vm.addToCart(med) })
      }
      if (filtered.isEmpty()) {
        item {
          Box(modifier = Modifier.fillMaxWidth().padding(32.dp), contentAlignment = Alignment.Center) {
            Text("No medicines match \"$query\"", color = Color.Gray)
          }
        }
      }
    }

    if (state.cart.isNotEmpty()) {
      Surface(
        shape = RoundedCornerShape(14.dp),
        color = PulseTeal,
        modifier = Modifier.fillMaxWidth().clickable { showCartSheet = true },
      ) {
        Row(
          modifier = Modifier.padding(horizontal = 16.dp, vertical = 12.dp),
          horizontalArrangement = Arrangement.SpaceBetween,
          verticalAlignment = Alignment.CenterVertically,
        ) {
          Column {
            Text("${state.cart.size} item(s) in bill", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 14.sp)
            Text(
              if (state.branding.billingSettings.vatEnabled) "Tap to checkout (VAT)" else "Tap for Estimate / Checkout",
              color = Color.White.copy(alpha = 0.85f),
              fontSize = 11.sp,
            )
          }
          Text(
            "NPR ${String.format(Locale.US, "%.2f", totals.total)}",
            color = Color.White,
            fontWeight = FontWeight.ExtraBold,
            fontSize = 17.sp,
          )
        }
      }
    }
  }

  if (showCartSheet) {
    ModalBottomSheet(onDismissRequest = { showCartSheet = false }) {
      Column(modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp).padding(bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
          Text("Active Bill", fontSize = 18.sp, fontWeight = FontWeight.Bold)
          TextButton(onClick = { vm.clearCart(); showCartSheet = false }) {
            Text("Clear", color = PulseRed)
          }
        }

        LazyColumn(modifier = Modifier.heightIn(max = 220.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
          items(state.cart, key = { it.medicine.id }) { line ->
            Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
              Column(modifier = Modifier.weight(1f)) {
                Text(line.medicine.name, fontWeight = FontWeight.SemiBold, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text("NPR ${line.medicine.sellingPrice} • ${line.medicine.currentStock.toInt()} avail", fontSize = 11.sp, color = Color.Gray)
              }
              Row(verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = { vm.updateCartQty(line.medicine.id, line.quantity - 1.0) }) {
                  Icon(Icons.Filled.RemoveCircleOutline, contentDescription = "Decrease")
                }
                Text(if (line.quantity % 1.0 == 0.0) line.quantity.toInt().toString() else line.quantity.toString(), fontWeight = FontWeight.Bold)
                IconButton(onClick = { vm.updateCartQty(line.medicine.id, line.quantity + 1.0) }) {
                  Icon(Icons.Filled.AddCircleOutline, contentDescription = "Increase")
                }
              }
            }
          }
        }

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
          OutlinedTextField(
            value = state.discountInput,
            onValueChange = { vm.setDiscount(it) },
            label = { Text("Discount (NPR)", fontSize = 12.sp) },
            singleLine = true,
            modifier = Modifier.weight(1f),
          )
          var custMenu by remember { mutableStateOf(false) }
          Box(modifier = Modifier.weight(1f)) {
            val selectedName = state.customers.find { it.id == state.selectedCustomerId }?.name ?: "Walk-in"
            OutlinedButton(onClick = { custMenu = true }, modifier = Modifier.fillMaxWidth().height(54.dp), shape = RoundedCornerShape(8.dp)) {
              Text(selectedName, maxLines = 1, overflow = TextOverflow.Ellipsis, fontSize = 12.sp)
            }
            DropdownMenu(expanded = custMenu, onDismissRequest = { custMenu = false }) {
              DropdownMenuItem(text = { Text("Walk-in") }, onClick = { vm.setSelectedCustomer(null); custMenu = false })
              state.customers.forEach { c ->
                DropdownMenuItem(text = { Text("${c.name} (${c.phone})") }, onClick = { vm.setSelectedCustomer(c.id); custMenu = false })
              }
            }
          }
        }

        LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
          items(PAYMENT_OPTIONS) { (id, label) ->
            FilterChip(
              selected = state.paymentMethod == id,
              onClick = { vm.setPaymentMethod(id) },
              label = { Text(label, fontSize = 12.sp) },
            )
          }
        }

        if (state.paymentMethod == "split") {
          Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(value = state.splitCash, onValueChange = { vm.setSplitCash(it) }, label = { Text("Cash") }, singleLine = true, modifier = Modifier.weight(1f))
            OutlinedTextField(value = state.splitDigital, onValueChange = { vm.setSplitDigital(it) }, label = { Text("QR") }, singleLine = true, modifier = Modifier.weight(1f))
          }
        }

        HorizontalDivider()
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
          Text(if (state.branding.billingSettings.vatEnabled) "Grand Total" else "Total (Estimate)", fontWeight = FontWeight.Bold)
          Text("NPR ${String.format(Locale.US, "%.2f", totals.total)}", fontWeight = FontWeight.ExtraBold, fontSize = 18.sp, color = PulseTeal)
        }

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
          OutlinedButton(
            onClick = { showCartSheet = false; vm.saveEstimate() },
            enabled = !state.busy,
            modifier = Modifier.weight(1f).height(46.dp),
            shape = RoundedCornerShape(12.dp),
          ) {
            Text("Estimate")
          }
          Button(
            onClick = {
              showCartSheet = false
              if (state.paymentMethod == "qr") vm.openQr(totals.total)
              else vm.completeSale()
            },
            enabled = !state.busy,
            modifier = Modifier.weight(1f).height(46.dp),
            shape = RoundedCornerShape(12.dp),
          ) {
            Text(if (state.paymentMethod == "qr") "Show QR" else "Complete Sale")
          }
        }

        if (!state.branding.billingSettings.vatEnabled) {
          Text(
            state.branding.billingSettings.estimateDisclaimer,
            fontSize = 10.sp,
            color = Color.Gray,
          )
        }
      }
    }
  }
}

@Composable
private fun MedicinePosRow(med: MedicineDto, onAdd: () -> Unit) {
  val out = med.currentStock <= 0.0
  Surface(
    shape = RoundedCornerShape(12.dp),
    color = if (out) Color(0xFFF1F5F9) else Color.White,
    tonalElevation = 1.dp,
    modifier = Modifier.fillMaxWidth().clickable(enabled = !out) { onAdd() },
  ) {
    Row(
      modifier = Modifier.padding(12.dp),
      verticalAlignment = Alignment.CenterVertically,
      horizontalArrangement = Arrangement.SpaceBetween,
    ) {
      Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
        Text(med.name, fontWeight = FontWeight.SemiBold, fontSize = 14.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
        if (!med.genericName.isNullOrBlank()) {
          Text(med.genericName, fontSize = 11.sp, color = Color.Gray, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
          Text(
            if (out) "Out of stock" else "${med.currentStock.toInt()} ${med.unit}",
            fontSize = 11.sp,
            color = if (out) PulseRed else PulseTeal,
          )
          if (med.expiredStock > 0.0) {
            Text("${med.expiredStock.toInt()} expired", fontSize = 11.sp, color = PulseAmber)
          }
        }
      }
      Text(
        "NPR ${String.format(Locale.US, "%.2f", med.sellingPrice)}",
        fontWeight = FontWeight.Bold,
        fontSize = 14.sp,
        color = PulseTeal,
      )
    }
  }
}
