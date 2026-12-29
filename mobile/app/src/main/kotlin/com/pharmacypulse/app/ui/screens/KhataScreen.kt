package com.pharmacypulse.app.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.pharmacypulse.app.model.CustomerDto
import com.pharmacypulse.app.model.ReceiptPreview
import com.pharmacypulse.app.ui.theme.PulseAmber
import com.pharmacypulse.app.ui.theme.PulseRed
import com.pharmacypulse.app.ui.theme.PulseTeal
import com.pharmacypulse.app.viewmodel.AppUiState
import com.pharmacypulse.app.viewmodel.PharmacyViewModel
import java.util.Locale

@Composable
fun KhataScreen(state: AppUiState, vm: PharmacyViewModel) {
  var tab by remember { mutableStateOf("customers") }
  var showAddCustomer by remember { mutableStateOf(false) }
  var settleTarget by remember { mutableStateOf<CustomerDto?>(null) }

  Column(modifier = Modifier.fillMaxSize().padding(horizontal = 12.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
      FilterChip(selected = tab == "customers", onClick = { tab = "customers" }, label = { Text("Udharo (${state.customers.size})") })
      FilterChip(selected = tab == "estimates", onClick = { tab = "estimates" }, label = { Text("Estimates (${state.estimates.size})") })
      FilterChip(selected = tab == "sales", onClick = { tab = "sales" }, label = { Text("Sales (${state.sales.size})") })
    }

    when (tab) {
      "customers" -> {
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
          Text("Customer Udharo", fontWeight = FontWeight.Bold, fontSize = 16.sp)
          FilledTonalButton(onClick = { showAddCustomer = true }) {
            Icon(Icons.Filled.Add, contentDescription = null, modifier = Modifier.size(16.dp))
            Spacer(Modifier.width(4.dp))
            Text("Add", fontSize = 12.sp)
          }
        }
        LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.weight(1f)) {
          items(state.customers, key = { it.id }) { c ->
            Surface(shape = RoundedCornerShape(12.dp), color = Color.White, tonalElevation = 1.dp, modifier = Modifier.fillMaxWidth()) {
              Row(modifier = Modifier.padding(12.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Column(modifier = Modifier.weight(1f)) {
                  Text(c.name, fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
                  Text(c.phone, fontSize = 11.sp, color = Color.Gray)
                  Text(
                    "Due: NPR ${String.format(Locale.US, "%.2f", c.udharoBalance)}",
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Bold,
                    color = if (c.udharoBalance > 0) PulseAmber else PulseTeal,
                  )
                }
                if (c.udharoBalance > 0) {
                  Button(onClick = { settleTarget = c }, shape = RoundedCornerShape(8.dp)) {
                    Text("Settle", fontSize = 12.sp)
                  }
                }
              }
            }
          }
        }
      }

      "estimates" -> {
        LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.weight(1f)) {
          items(state.estimates, key = { it.id }) { est ->
            Surface(shape = RoundedCornerShape(12.dp), color = Color.White, tonalElevation = 1.dp, modifier = Modifier.fillMaxWidth()) {
              Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                  Text("${est.estimateNumber} (${est.status.uppercase()})", fontWeight = FontWeight.Bold, fontSize = 13.sp)
                  Text("NPR ${String.format(Locale.US, "%.2f", est.totalAmount)}", fontWeight = FontWeight.Bold, color = PulseTeal)
                }
                Text("${est.items.size} item(s) ${if (est.customerName.isNotBlank()) "• ${est.customerName}" else ""}", fontSize = 11.sp, color = Color.Gray)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                  OutlinedButton(
                    onClick = {
                      vm.showReceipt(
                        ReceiptPreview(
                          isEstimate = true,
                          docNumber = est.estimateNumber,
                          paymentMethod = "ESTIMATE",
                          customerName = est.customerName,
                          items = est.items,
                          subtotal = est.subtotal,
                          discount = est.discount,
                          taxAmount = est.taxAmount,
                          vatEnabled = est.vatEnabled,
                          totalAmount = est.totalAmount,
                          disclaimer = est.taxDisclaimer,
                        ),
                      )
                    },
                  ) { Text("Slip", fontSize = 12.sp) }
                  if (est.status == "draft") {
                    Button(onClick = { vm.convertEstimate(est) }) { Text("Convert", fontSize = 12.sp) }
                    TextButton(onClick = { vm.cancelEstimate(est.id) }) { Text("Cancel", color = PulseRed, fontSize = 12.sp) }
                  }
                }
              }
            }
          }
        }
      }

      else -> {
        LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.weight(1f)) {
          items(state.sales, key = { it.id }) { sale ->
            Surface(shape = RoundedCornerShape(12.dp), color = Color.White, tonalElevation = 1.dp, modifier = Modifier.fillMaxWidth()) {
              Row(modifier = Modifier.padding(12.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Column(modifier = Modifier.weight(1f)) {
                  Text(sale.invoiceNumber, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                  Text(
                    "${sale.paymentMethod.uppercase()} • ${if (sale.isVoided) "VOIDED" else sale.billType.uppercase()}",
                    fontSize = 11.sp,
                    color = if (sale.isVoided) PulseRed else Color.Gray,
                  )
                }
                Text("NPR ${String.format(Locale.US, "%.2f", sale.totalAmount)}", fontWeight = FontWeight.Bold, color = PulseTeal)
              }
            }
          }
        }
      }
    }
  }

  if (showAddCustomer) {
    var name by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    var addr by remember { mutableStateOf("") }
    AlertDialog(
      onDismissRequest = { showAddCustomer = false },
      title = { Text("Add Customer") },
      text = {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
          OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Name *") }, singleLine = true)
          OutlinedTextField(value = phone, onValueChange = { phone = it }, label = { Text("Phone *") }, singleLine = true)
          OutlinedTextField(value = addr, onValueChange = { addr = it }, label = { Text("Address") }, singleLine = true)
        }
      },
      confirmButton = {
        Button(
          onClick = { vm.createCustomer(name.trim(), phone.trim(), addr.trim()); showAddCustomer = false },
          enabled = name.isNotBlank() && phone.isNotBlank(),
        ) { Text("Save") }
      },
      dismissButton = { TextButton(onClick = { showAddCustomer = false }) { Text("Cancel") } },
    )
  }

  settleTarget?.let { c ->
    var amount by remember { mutableStateOf(c.udharoBalance.toString()) }
    var method by remember { mutableStateOf("cash") }
    AlertDialog(
      onDismissRequest = { settleTarget = null },
      title = { Text("Settle Udharo: ${c.name}") },
      text = {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
          Text("Pending: NPR ${String.format(Locale.US, "%.2f", c.udharoBalance)}", fontWeight = FontWeight.Bold)
          OutlinedTextField(value = amount, onValueChange = { amount = it }, label = { Text("Amount Received (NPR)") }, singleLine = true)
          Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf("cash", "qr", "esewa", "khalti").forEach { m ->
              FilterChip(selected = method == m, onClick = { method = m }, label = { Text(m.uppercase(), fontSize = 11.sp) })
            }
          }
        }
      },
      confirmButton = {
        Button(
          onClick = { vm.settleUdharo(c.id, amount.toDoubleOrNull() ?: 0.0, method); settleTarget = null },
          enabled = (amount.toDoubleOrNull() ?: 0.0) > 0.0,
        ) { Text("Record") }
      },
      dismissButton = { TextButton(onClick = { settleTarget = null }) { Text("Cancel") } },
    )
  }
}
