package com.pharmacypulse.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.viewModels
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.pharmacypulse.app.ui.components.DynamicQrDialog
import com.pharmacypulse.app.ui.components.ReceiptPreviewDialog
import com.pharmacypulse.app.ui.screens.*
import com.pharmacypulse.app.ui.theme.PharmacyPulseTheme
import com.pharmacypulse.app.ui.theme.PulseTealDark
import com.pharmacypulse.app.util.AppUpdateHelper
import com.pharmacypulse.app.viewmodel.PharmacyViewModel

class MainActivity : ComponentActivity() {
  private val vm: PharmacyViewModel by viewModels()

  @OptIn(ExperimentalMaterial3Api::class)
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    setContent {
      PharmacyPulseTheme {
        val state by vm.state.collectAsStateWithLifecycle()
        val snackbarHostState = remember { SnackbarHostState() }

        LaunchedEffect(state.message, state.error) {
          state.message?.let {
            snackbarHostState.showSnackbar(it)
            vm.clearBanner()
          }
          state.error?.let {
            snackbarHostState.showSnackbar(it)
            vm.clearBanner()
          }
        }

        if (!state.initialized) {
          Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            CircularProgressIndicator()
          }
        } else if (!state.isLoggedIn) {
          LoginScreen(
            defaultServerUrl = state.serverUrl,
            busy = state.busy,
            error = state.error,
            onLogin = { url, email, pass -> vm.login(url, email, pass) },
          )
        } else {
          var selectedTab by remember { mutableIntStateOf(0) }
          Scaffold(
            snackbarHost = { SnackbarHost(snackbarHostState) },
            topBar = {
              TopAppBar(
                title = { Text(state.branding.appName.ifBlank { "PharmacyPulse" }, color = Color.White) },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = PulseTealDark),
                actions = {
                  if (state.busy) {
                    CircularProgressIndicator(
                      color = Color.White,
                      strokeWidth = 2.dp,
                      modifier = Modifier.size(18.dp).padding(end = 4.dp),
                    )
                  }
                  IconButton(onClick = { vm.refreshAll() }) {
                    Icon(Icons.Filled.Refresh, contentDescription = "Refresh", tint = Color.White)
                  }
                },
              )
            },
            bottomBar = {
              NavigationBar {
                NavigationBarItem(
                  selected = selectedTab == 0,
                  onClick = { selectedTab = 0 },
                  icon = { Icon(Icons.Filled.PointOfSale, contentDescription = null) },
                  label = { Text("POS") },
                )
                NavigationBarItem(
                  selected = selectedTab == 1,
                  onClick = { selectedTab = 1 },
                  icon = { Icon(Icons.Filled.Inventory2, contentDescription = null) },
                  label = { Text("Stock") },
                )
                NavigationBarItem(
                  selected = selectedTab == 2,
                  onClick = { selectedTab = 2 },
                  icon = { Icon(Icons.Filled.AccountBalanceWallet, contentDescription = null) },
                  label = { Text("Khata") },
                )
                NavigationBarItem(
                  selected = selectedTab == 3,
                  onClick = { selectedTab = 3 },
                  icon = { Icon(Icons.Filled.Dashboard, contentDescription = null) },
                  label = { Text("Home") },
                )
              }
            },
          ) { padding ->
            Box(modifier = Modifier.fillMaxSize().padding(padding)) {
              when (selectedTab) {
                0 -> PosScreen(state, vm)
                1 -> StockScreen(state, vm)
                2 -> KhataScreen(state, vm)
                else -> HomeScreen(state, vm)
              }
            }
          }

          state.pendingQrAmount?.let { amt ->
            DynamicQrDialog(
              branding = state.branding,
              amountNpr = amt,
              reference = "MOB-${System.currentTimeMillis().toString().takeLast(6)}",
              busy = state.busy,
              onConfirmPaid = { vm.completeSale() },
              onDismiss = { vm.dismissQr() },
            )
          }

          state.receiptPreview?.let { preview ->
            ReceiptPreviewDialog(
              receipt = preview,
              branding = state.branding,
              onDismiss = { vm.dismissReceipt() },
            )
          }
        }

        // SuperAdmin-controlled optional or mandatory in-app APK updater
        val update = state.appUpdate
        if (update != null && !state.updateDismissed) {
          val mustUpdate = update.forceUpdate || BuildConfig.VERSION_CODE < update.minSupportedVersionCode
          AlertDialog(
            onDismissRequest = { if (!mustUpdate) vm.dismissAppUpdate() },
            title = { Text(if (mustUpdate) "Update Required" else "Update Available") },
            text = {
              Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("A new version (v${update.latestVersionName}) is ready to install.")
                if (update.releaseNotes.isNotBlank()) {
                  Text(update.releaseNotes, style = MaterialTheme.typography.bodySmall, color = Color.Gray)
                }
              }
            },
            confirmButton = {
              Button(onClick = { AppUpdateHelper.downloadAndInstall(this@MainActivity, update.downloadUrl) }) {
                Text("Download & Install")
              }
            },
            dismissButton = if (!mustUpdate) {
              { TextButton(onClick = { vm.dismissAppUpdate() }) { Text("Later") } }
            } else null,
          )
        }
      }
    }
  }
}
