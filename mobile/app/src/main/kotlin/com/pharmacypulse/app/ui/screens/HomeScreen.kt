package com.pharmacypulse.app.ui.screens

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.pharmacypulse.app.BuildConfig
import com.pharmacypulse.app.ui.theme.PulseAmber
import com.pharmacypulse.app.ui.theme.PulseRed
import com.pharmacypulse.app.ui.theme.PulseTeal
import com.pharmacypulse.app.util.LocationHelper
import com.pharmacypulse.app.viewmodel.AppUiState
import com.pharmacypulse.app.viewmodel.PharmacyViewModel
import kotlinx.coroutines.launch
import java.util.Locale

@Composable
fun HomeScreen(state: AppUiState, vm: PharmacyViewModel) {
  val d = state.dashboard
  val bs = state.branding.billingSettings
  val att = state.attendance
  val context = LocalContext.current
  val scope = rememberCoroutineScope()
  var pendingPunchIsClockIn by remember { mutableStateOf<Boolean?>(null) }
  var locating by remember { mutableStateOf(false) }

  val runPunchWithLocation: (Boolean) -> Unit = { isClockIn ->
    scope.launch {
      locating = true
      val reading = LocationHelper.getCurrentPreciseLocation(context)
      locating = false
      if (reading == null) {
        vm.showErrorMessage("Could not get precise GPS lock. Turn on Location and move near a window.")
      } else if (reading.isMock) {
        vm.showErrorMessage("Mock GPS detected. Disable fake location apps to record attendance.")
      } else {
        vm.submitAttendance(isClockIn, reading.lat, reading.lng, reading.accuracyMeters, reading.isMock)
      }
    }
  }

  val permLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { granted ->
    val fine = granted[Manifest.permission.ACCESS_FINE_LOCATION] == true
    val target = pendingPunchIsClockIn
    pendingPunchIsClockIn = null
    if (fine && target != null) {
      runPunchWithLocation(target)
    } else if (!fine) {
      vm.showErrorMessage("Precise location permission is required for attendance.")
    }
  }

  val triggerPunch: (Boolean) -> Unit = { isClockIn ->
    val hasFine = ContextCompat.checkSelfPermission(
      context,
      Manifest.permission.ACCESS_FINE_LOCATION,
    ) == PackageManager.PERMISSION_GRANTED
    if (hasFine) {
      runPunchWithLocation(isClockIn)
    } else {
      pendingPunchIsClockIn = isClockIn
      permLauncher.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION))
    }
  }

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
            if (bs.vatEnabled) "IRD VAT Mode (13%)" else "Billing Mode",
            color = Color.White,
            fontSize = 11.sp,
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
          )
        }
      }
    }

    // GPS Staff Attendance Card (shown only when enabled by SuperAdmin)
    if (att?.config?.enabled == true) {
      val rec = att.todayRecord
      Surface(shape = RoundedCornerShape(12.dp), color = Color.White, tonalElevation = 1.dp, modifier = Modifier.fillMaxWidth()) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
          Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Icon(Icons.Filled.LocationOn, contentDescription = null, tint = PulseTeal, modifier = Modifier.size(18.dp))
            Text("Attendance · ${att.config.officeName}", fontWeight = FontWeight.Bold, fontSize = 13.sp)
          }
          Text(
            "Shift ${att.config.shiftStart}–${att.config.shiftEnd} · Radius ${att.config.radiusMeters}m",
            fontSize = 11.sp,
            color = Color.Gray,
          )
          when {
            rec?.clockIn == null -> {
              Button(
                onClick = { triggerPunch(true) },
                enabled = !state.busy && !locating,
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(10.dp),
              ) {
                Text(if (locating) "Checking GPS..." else "Clock In (GPS)")
              }
            }
            rec.clockOut == null -> {
              Text(
                "Clocked in (${rec.status}, ${rec.clockIn.distanceMeters.toInt()}m away)",
                fontSize = 12.sp,
                color = Color(0xFF047857),
                fontWeight = FontWeight.Medium,
              )
              OutlinedButton(
                onClick = { triggerPunch(false) },
                enabled = !state.busy && !locating,
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(10.dp),
              ) {
                Text(if (locating) "Checking GPS..." else "Clock Out (GPS)")
              }
            }
            else -> {
              Text(
                "Done for today · ${rec.workedMinutes}m worked",
                fontSize = 12.sp,
                color = Color(0xFF047857),
                fontWeight = FontWeight.SemiBold,
              )
            }
          }
        }
      }
    }

    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
      KpiCard("Today Sales", "NPR ${String.format(Locale.US, "%.0f", d.today.revenue)}", PulseTeal, Modifier.weight(1f))
      if (state.userRole != "staff") {
        KpiCard("Today Profit", "NPR ${String.format(Locale.US, "%.0f", d.today.profit)}", Color(0xFF047857), Modifier.weight(1f))
      } else {
        KpiCard("Bills Today", d.today.salesCount.toString(), Color(0xFF047857), Modifier.weight(1f))
      }
    }
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
      KpiCard("Pending Quotes", d.pendingEstimates.toString(), PulseAmber, Modifier.weight(1f))
      KpiCard("Udharo Due", "NPR ${String.format(Locale.US, "%.0f", d.udharo.totalReceivable)}", PulseAmber, Modifier.weight(1f))
    }
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
      KpiCard("Low Stock", d.alerts.lowStock.toString(), PulseRed, Modifier.weight(1f))
      KpiCard("Exp Soon / Exp", "${d.alerts.expiry.days30} / ${d.alerts.expiry.expired}", PulseRed, Modifier.weight(1f))
    }

    Surface(shape = RoundedCornerShape(12.dp), color = Color.White, tonalElevation = 1.dp, modifier = Modifier.fillMaxWidth()) {
      Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text("Bill Disclaimer", fontWeight = FontWeight.Bold, fontSize = 13.sp)
        Text(bs.estimateDisclaimer, fontSize = 11.sp, color = Color.Gray)
        Text("App version: v${BuildConfig.VERSION_NAME}", fontSize = 11.sp, color = Color.Gray)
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
