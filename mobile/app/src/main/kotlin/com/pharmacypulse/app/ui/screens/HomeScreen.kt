package com.pharmacypulse.app.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.pharmacypulse.app.ui.theme.PulseAmber
import com.pharmacypulse.app.ui.theme.PulseRed
import com.pharmacypulse.app.ui.theme.PulseTeal
import com.pharmacypulse.app.viewmodel.AppUiState
import com.pharmacypulse.app.viewmodel.PharmacyViewModel
import java.util.Locale

@Composable
fun HomeScreen(state: AppUiState, vm: PharmacyViewModel) {
  val d = state.dashboard
  val bs = state.branding.billingSettings

  Column(
    modifier = Modifier
      .fillMaxSize()
      .verticalScroll(rememberScrollState())
      .padding(14.dp),
    verticalArrangement = Arrangement.spacedBy(12.dp),
  ) {
    Surface(shape = RoundedCornerShape(16.dp), color = PulseTeal, modifier = Modifier.fillMaxWidth()) {
      Column(modifier = Modifier.padding(16.dp)) {
        Text(state.pharmacyName.ifBlank { state.branding.appName }, color = Color.White, fontSize = 18.sp, fontWeight = FontWeight.Bold)
        Text("${state.userName} (${state.userRole})", color = Color.White.copy(alpha = 0.85f), fontSize = 12.sp)
        Spacer(Modifier.height(6.dp))
        Surface(shape = RoundedCornerShape(8.dp), color = Color.White.copy(alpha = 0.2f)) {
          Text(
            if (bs.vatEnabled) "IRD VAT Mode (13%)" else "Estimate Mode (Non-IRD)",
            color = Color.White,
            fontSize = 11.sp,
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
          )
        }
      }
    }

    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
      KpiCard("Today Sales", "NPR ${String.format(Locale.US, "%.0f", d.today.revenue)}", PulseTeal, Modifier.weight(1f))
      KpiCard("Today Profit", "NPR ${String.format(Locale.US, "%.0f", d.today.profit)}", Color(0xFF047857), Modifier.weight(1f))
    }
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
      KpiCard("Pending Estimates", d.pendingEstimates.toString(), PulseAmber, Modifier.weight(1f))
      KpiCard("Udharo Due", "NPR ${String.format(Locale.US, "%.0f", d.udharo.totalReceivable)}", PulseAmber, Modifier.weight(1f))
    }
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
      KpiCard("Low Stock", d.alerts.lowStock.toString(), PulseRed, Modifier.weight(1f))
      KpiCard("Exp ≤30d / Expired", "${d.alerts.expiry.days30} / ${d.alerts.expiry.expired}", PulseRed, Modifier.weight(1f))
    }

    Surface(shape = RoundedCornerShape(12.dp), color = Color.White, tonalElevation = 1.dp, modifier = Modifier.fillMaxWidth()) {
      Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text("Estimate Slip Disclaimer", fontWeight = FontWeight.Bold, fontSize = 13.sp)
        Text(bs.estimateDisclaimer, fontSize = 11.sp, color = Color.Gray)
        Spacer(Modifier.height(4.dp))
        Text("API: ${state.serverUrl}", fontSize = 11.sp, color = Color.Gray)
      }
    }

    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
      OutlinedButton(onClick = { vm.refreshAll() }, modifier = Modifier.weight(1f), shape = RoundedCornerShape(12.dp)) {
        Icon(Icons.Filled.Refresh, contentDescription = null, modifier = Modifier.size(16.dp))
        Spacer(Modifier.width(6.dp))
        Text("Sync Now")
      }
      Button(
        onClick = { vm.logout() },
        colors = ButtonDefaults.buttonColors(containerColor = PulseRed),
        modifier = Modifier.weight(1f),
        shape = RoundedCornerShape(12.dp),
      ) {
        Icon(Icons.AutoMirrored.Filled.Logout, contentDescription = null, modifier = Modifier.size(16.dp))
        Spacer(Modifier.width(6.dp))
        Text("Logout")
      }
    }
  }
}

@Composable
private fun KpiCard(title: String, value: String, accent: Color, modifier: Modifier = Modifier) {
  Surface(shape = RoundedCornerShape(12.dp), color = Color.White, tonalElevation = 1.dp, modifier = modifier) {
    Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
      Text(title, fontSize = 11.sp, color = Color.Gray)
      Text(value, fontSize = 17.sp, fontWeight = FontWeight.ExtraBold, color = accent)
    }
  }
}
