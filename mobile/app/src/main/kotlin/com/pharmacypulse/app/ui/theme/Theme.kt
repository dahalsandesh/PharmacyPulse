package com.pharmacypulse.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val PulseTeal = Color(0xFF0D9488)
val PulseTealDark = Color(0xFF0C2F33)
val PulseTealSoft = Color(0xFFE6F4F3)
val PulseAmber = Color(0xFFD97706)
val PulseRed = Color(0xFFDC2626)
val PulseBg = Color(0xFFF4F8F8)
val PulseSurface = Color(0xFFFFFFFF)
val PulseBorder = Color(0xFFDCE6E6)
val PulseText = Color(0xFF0F172A)
val PulseMuted = Color(0xFF475569)

private val LightColors = lightColorScheme(
  primary = PulseTeal,
  onPrimary = Color.White,
  primaryContainer = PulseTealSoft,
  onPrimaryContainer = PulseTealDark,
  secondary = PulseTealDark,
  onSecondary = Color.White,
  background = PulseBg,
  onBackground = PulseText,
  surface = PulseSurface,
  onSurface = PulseText,
  surfaceVariant = Color(0xFFEEF5F5),
  onSurfaceVariant = PulseMuted,
  error = PulseRed,
  outline = PulseBorder,
)

@Composable
fun PharmacyPulseTheme(content: @Composable () -> Unit) {
  MaterialTheme(
    colorScheme = LightColors,
    content = content,
  )
}
