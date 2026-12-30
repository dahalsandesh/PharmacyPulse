package com.pharmacypulse.app.util

import android.annotation.SuppressLint
import android.content.Context
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Bundle
import android.os.Looper
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeoutOrNull
import kotlin.coroutines.resume

data class GpsReading(
  val lat: Double,
  val lng: Double,
  val accuracyMeters: Float,
  val isMock: Boolean,
)

/**
 * Lightweight zero-Play-Services GPS helper using Android LocationManager.
 * Explicitly flags mock location providers on both API 31+ and older devices.
 */
object LocationHelper {
  @Suppress("DEPRECATION")
  private fun isMockLocation(location: Location): Boolean {
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      location.isMock
    } else {
      location.isFromMockProvider
    }
  }

  @SuppressLint("MissingPermission")
  suspend fun getCurrentPreciseLocation(context: Context): GpsReading? {
    val lm = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
    val provider = when {
      lm.isProviderEnabled(LocationManager.GPS_PROVIDER) -> LocationManager.GPS_PROVIDER
      lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER) -> LocationManager.NETWORK_PROVIDER
      else -> return null
    }

    val liveFix = withTimeoutOrNull(12_000L) {
      suspendCancellableCoroutine<Location?> { cont ->
        val listener = object : LocationListener {
          override fun onLocationChanged(location: Location) {
            lm.removeUpdates(this)
            if (cont.isActive) cont.resume(location)
          }
          @Deprecated("Deprecated in Java")
          override fun onStatusChanged(p: String?, status: Int, extras: Bundle?) {}
          override fun onProviderDisabled(p: String) {
            if (cont.isActive) cont.resume(null)
          }
        }
        cont.invokeOnCancellation { runCatching { lm.removeUpdates(listener) } }
        lm.requestLocationUpdates(provider, 0L, 0f, listener, Looper.getMainLooper())
      }
    }

    val loc = liveFix
      ?: runCatching { lm.getLastKnownLocation(LocationManager.GPS_PROVIDER) }.getOrNull()
      ?: runCatching { lm.getLastKnownLocation(LocationManager.NETWORK_PROVIDER) }.getOrNull()
      ?: return null

    return GpsReading(
      lat = loc.latitude,
      lng = loc.longitude,
      accuracyMeters = loc.accuracy,
      isMock = isMockLocation(loc),
    )
  }
}
