package com.pharmacypulse.app.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.pharmacypulse.app.model.*
import com.pharmacypulse.app.ui.theme.PulseAmber
import com.pharmacypulse.app.ui.theme.PulseRed
import com.pharmacypulse.app.ui.theme.PulseTeal
import com.pharmacypulse.app.viewmodel.AppUiState
import com.pharmacypulse.app.viewmodel.PharmacyViewModel

@Composable
fun StockScreen(state: AppUiState, vm: PharmacyViewModel) {
  var filter by remember { mutableStateOf("all") }
  var showAddMed by remember { mutableStateOf(false) }
  var stockInTarget by remember { mutableStateOf<MedicineDto?>(null) }
  var damageTarget by remember { mutableStateOf<BatchDto?>(null) }

  val displayed = remember(state.medicines, filter) {
    when (filter) {
      "low" -> state.medicines.filter { it.stockStatus.status in setOf("low", "critical", "out_of_stock") }
      "expired" -> state.medicines.filter { it.expiredStock > 0.0 }
      else -> state.medicines
    }
  }

  Column(modifier = Modifier.fillMaxSize().padding(horizontal = 12.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
      Text("Inventory & Expiry", fontSize = 18.sp, fontWeight = FontWeight.Bold)
      FilledTonalButton(onClick = { showAddMed = true }) {
        Icon(Icons.Filled.Add, contentDescription = null, modifier = Modifier.size(16.dp))
        Spacer(Modifier.width(4.dp))
        Text("Medicine", fontSize = 12.sp)
      }
    }

    LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
      item { FilterChip(selected = filter == "all", onClick = { filter = "all" }, label = { Text("All (${state.medicines.size})") }) }
      item { FilterChip(selected = filter == "low", onClick = { filter = "low" }, label = { Text("Low Stock") }) }
      item { FilterChip(selected = filter == "expiring", onClick = { filter = "expiring" }, label = { Text("Expiring (${state.expiringBatches.size})") }) }
      item { FilterChip(selected = filter == "expired", onClick = { filter = "expired" }, label = { Text("Expired") }) }
    }

    if (filter == "expiring") {
      LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.weight(1f)) {
        items(state.expiringBatches, key = { it.id }) { batch ->
          Surface(shape = RoundedCornerShape(12.dp), color = Color.White, tonalElevation = 1.dp, modifier = Modifier.fillMaxWidth()) {
            Row(modifier = Modifier.padding(12.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
              Column(modifier = Modifier.weight(1f)) {
                Text(batch.medicineId?.name ?: "Medicine", fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
                Text("Batch: ${batch.batchNumber} • Qty: ${batch.quantity.toInt()}", fontSize = 11.sp, color = Color.Gray)
                Text("Exp: ${batch.expiryDate.take(10)}", fontSize = 11.sp, color = PulseAmber)
              }
              OutlinedButton(onClick = { damageTarget = batch }) {
                Icon(Icons.Filled.Warning, contentDescription = null, tint = PulseRed, modifier = Modifier.size(14.dp))
                Spacer(Modifier.width(4.dp))
                Text("Write Off", fontSize = 11.sp)
              }
            }
          }
        }
      }
    } else {
      LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.weight(1f)) {
        items(displayed, key = { it.id }) { med ->
          Surface(shape = RoundedCornerShape(12.dp), color = Color.White, tonalElevation = 1.dp, modifier = Modifier.fillMaxWidth()) {
            Row(modifier = Modifier.padding(12.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
              Column(modifier = Modifier.weight(1f)) {
                Text(med.name, fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
                Text("Stock: ${med.currentStock.toInt()} ${med.unit} • NPR ${med.sellingPrice}", fontSize = 11.sp, color = if (med.currentStock <= 0) PulseRed else PulseTeal)
              }
              Button(onClick = { stockInTarget = med }, shape = RoundedCornerShape(8.dp), contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)) {
                Text("+ Stock", fontSize = 12.sp)
              }
            }
          }
        }
      }
    }
  }

  if (showAddMed) {
    var name by remember { mutableStateOf("") }
    var generic by remember { mutableStateOf("") }
    var barcode by remember { mutableStateOf("") }
    var price by remember { mutableStateOf("") }
    AlertDialog(
      onDismissRequest = { showAddMed = false },
      title = { Text("Add Medicine") },
      text = {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
          OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Name *") }, singleLine = true)
          OutlinedTextField(value = generic, onValueChange = { generic = it }, label = { Text("Generic Name") }, singleLine = true)
          OutlinedTextField(value = barcode, onValueChange = { barcode = it }, label = { Text("Barcode") }, singleLine = true)
          OutlinedTextField(value = price, onValueChange = { price = it }, label = { Text("Selling Price (NPR)") }, singleLine = true)
        }
      },
      confirmButton = {
        Button(
          onClick = {
            vm.createMedicine(CreateMedicineRequestDto(name = name.trim(), genericName = generic.trim(), barcode = barcode.trim(), sellingPrice = price.toDoubleOrNull() ?: 0.0))
            showAddMed = false
          },
          enabled = name.isNotBlank(),
        ) { Text("Save") }
      },
      dismissButton = { TextButton(onClick = { showAddMed = false }) { Text("Cancel") } },
    )
  }

  stockInTarget?.let { med ->
    var batchNo by remember { mutableStateOf("") }
    var expiry by remember { mutableStateOf("12/2027") }
    var qty by remember { mutableStateOf("") }
    var cost by remember { mutableStateOf("") }
    var sell by remember { mutableStateOf(med.sellingPrice.toString()) }
    AlertDialog(
      onDismissRequest = { stockInTarget = null },
      title = { Text("Stock In: ${med.name}") },
      text = {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
          OutlinedTextField(value = batchNo, onValueChange = { batchNo = it }, label = { Text("Batch Number *") }, singleLine = true)
          OutlinedTextField(value = expiry, onValueChange = { expiry = it }, label = { Text("Expiry (MM/YYYY) *") }, singleLine = true)
          OutlinedTextField(value = qty, onValueChange = { qty = it }, label = { Text("Quantity *") }, singleLine = true)
          OutlinedTextField(value = cost, onValueChange = { cost = it }, label = { Text("Purchase Price *") }, singleLine = true)
          OutlinedTextField(value = sell, onValueChange = { sell = it }, label = { Text("Selling Price") }, singleLine = true)
        }
      },
      confirmButton = {
        Button(
          onClick = {
            vm.stockIn(
              StockInRequestDto(
                medicineId = med.id,
                batchNumber = batchNo.trim(),
                expiryDate = expiry.trim(),
                quantity = qty.toDoubleOrNull() ?: 0.0,
                purchasePrice = cost.toDoubleOrNull() ?: 0.0,
                sellingPrice = sell.toDoubleOrNull(),
              ),
            )
            stockInTarget = null
          },
          enabled = batchNo.isNotBlank() && (qty.toDoubleOrNull() ?: 0.0) > 0.0,
        ) { Text("Add Batch") }
      },
      dismissButton = { TextButton(onClick = { stockInTarget = null }) { Text("Cancel") } },
    )
  }

  damageTarget?.let { batch ->
    var qty by remember { mutableStateOf(batch.quantity.toInt().toString()) }
    var reason by remember { mutableStateOf("expired") }
    AlertDialog(
      onDismissRequest = { damageTarget = null },
      title = { Text("Write Off ${batch.batchNumber}") },
      text = {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
          OutlinedTextField(value = qty, onValueChange = { qty = it }, label = { Text("Qty (max ${batch.quantity.toInt()})") }, singleLine = true)
          OutlinedTextField(value = reason, onValueChange = { reason = it }, label = { Text("Reason (expired/damaged)") }, singleLine = true)
        }
      },
      confirmButton = {
        Button(
          onClick = {
            vm.logDamage(DamageRequestDto(batch.id, qty.toDoubleOrNull() ?: 0.0, reason.trim()))
            damageTarget = null
          },
          enabled = (qty.toDoubleOrNull() ?: 0.0) > 0.0,
        ) { Text("Confirm") }
      },
      dismissButton = { TextButton(onClick = { damageTarget = null }) { Text("Cancel") } },
    )
  }
}
