package com.pharmacypulse.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.LocalPharmacy
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.pharmacypulse.app.BuildConfig
import com.pharmacypulse.app.ui.theme.PulseTeal
import com.pharmacypulse.app.ui.theme.PulseTealDark

@Composable
fun LoginScreen(
  defaultServerUrl: String,
  busy: Boolean,
  error: String?,
  onLogin: (serverUrl: String, email: String, password: String) -> Unit,
) {
  var serverUrl by remember(defaultServerUrl) { mutableStateOf(defaultServerUrl) }
  var email by remember { mutableStateOf("") }
  var password by remember { mutableStateOf("") }
  var tapCount by remember { mutableIntStateOf(0) }
  var showServerDialog by remember { mutableStateOf(false) }

  Box(
    modifier = Modifier
      .fillMaxSize()
      .background(PulseTealDark)
      .padding(24.dp),
    contentAlignment = Alignment.Center,
  ) {
    Card(
      shape = RoundedCornerShape(20.dp),
      colors = CardDefaults.cardColors(containerColor = Color.White),
      modifier = Modifier.fillMaxWidth(),
    ) {
      Column(
        modifier = Modifier.padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
      ) {
        // 5-tap logo reveals hidden Server API URL override for developers / LAN self-hosters
        Row(
          verticalAlignment = Alignment.CenterVertically,
          horizontalArrangement = Arrangement.spacedBy(10.dp),
          modifier = Modifier.clickable(
            indication = null,
            interactionSource = remember { MutableInteractionSource() },
          ) {
            tapCount += 1
            if (tapCount >= 5) {
              tapCount = 0
              showServerDialog = true
            }
          },
        ) {
          Surface(shape = RoundedCornerShape(12.dp), color = PulseTeal) {
            Icon(
              Icons.Filled.LocalPharmacy,
              contentDescription = null,
              tint = Color.White,
              modifier = Modifier.padding(10.dp).size(26.dp),
            )
          }
          Column {
            Text("स्वास्थ्यSync", fontSize = 22.sp, fontWeight = FontWeight.Bold, color = PulseTealDark)
            Text("Mobile POS & Stock · v${BuildConfig.VERSION_NAME}", fontSize = 12.sp, color = Color.Gray)
          }
        }

        if (!error.isNullOrBlank()) {
          Surface(color = Color(0xFFFEE2E2), shape = RoundedCornerShape(10.dp), modifier = Modifier.fillMaxWidth()) {
            Text(error, color = Color(0xFF991B1B), fontSize = 12.sp, modifier = Modifier.padding(10.dp))
          }
        }

        OutlinedTextField(
          value = email,
          onValueChange = { email = it },
          label = { Text("Email") },
          singleLine = true,
          modifier = Modifier.fillMaxWidth(),
        )
        OutlinedTextField(
          value = password,
          onValueChange = { password = it },
          label = { Text("Password") },
          visualTransformation = PasswordVisualTransformation(),
          singleLine = true,
          modifier = Modifier.fillMaxWidth(),
        )

        Button(
          onClick = { onLogin(serverUrl, email, password) },
          enabled = !busy && email.isNotBlank() && password.isNotBlank(),
          modifier = Modifier.fillMaxWidth().height(48.dp),
          shape = RoundedCornerShape(12.dp),
        ) {
          if (busy) CircularProgressIndicator(color = Color.White, strokeWidth = 2.dp, modifier = Modifier.size(20.dp))
          else Text("Sign In", fontWeight = FontWeight.SemiBold)
        }
      }
    }
  }

  if (showServerDialog) {
    AlertDialog(
      onDismissRequest = { showServerDialog = false },
      title = { Text("Server Endpoint") },
      text = {
        OutlinedTextField(
          value = serverUrl,
          onValueChange = { serverUrl = it },
          label = { Text("API Base URL") },
          singleLine = true,
          modifier = Modifier.fillMaxWidth(),
        )
      },
      confirmButton = {
        TextButton(onClick = { showServerDialog = false }) { Text("Done") }
      },
      dismissButton = {
        TextButton(onClick = {
          serverUrl = BuildConfig.API_BASE_URL
          showServerDialog = false
        }) { Text("Reset") }
      },
    )
  }
}
