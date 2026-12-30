package com.pharmacypulse.app.data

import android.content.Context
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.pharmacypulse.app.BuildConfig
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map

private val Context.authDataStore by preferencesDataStore(name = "pharmacypulse_auth")

/**
 * Persists server base URL, JWT token, and lightweight user metadata locally via DataStore.
 */
class AuthStore(private val context: Context) {
  companion object {
    private val KEY_SERVER_URL = stringPreferencesKey("server_url")
    private val KEY_TOKEN = stringPreferencesKey("jwt_token")
    private val KEY_USER_NAME = stringPreferencesKey("user_name")
    private val KEY_USER_ROLE = stringPreferencesKey("user_role")
    private val KEY_PHARMACY_NAME = stringPreferencesKey("pharmacy_name")
    val DEFAULT_SERVER_URL: String = BuildConfig.API_BASE_URL
  }

  suspend fun getServerUrl(): String =
    context.authDataStore.data.map { it[KEY_SERVER_URL] ?: DEFAULT_SERVER_URL }.first()

  suspend fun saveServerUrl(url: String) {
    val normalized = url.trim().trimEnd('/').let {
      if (it.endsWith("/api")) it else "$it/api"
    }
    context.authDataStore.edit { it[KEY_SERVER_URL] = normalized }
  }

  suspend fun getToken(): String? =
    context.authDataStore.data.map { it[KEY_TOKEN] }.first()

  suspend fun saveSession(token: String, userName: String, userRole: String, pharmacyName: String) {
    context.authDataStore.edit {
      it[KEY_TOKEN] = token
      it[KEY_USER_NAME] = userName
      it[KEY_USER_ROLE] = userRole
      it[KEY_PHARMACY_NAME] = pharmacyName
    }
  }

  suspend fun getUserName(): String =
    context.authDataStore.data.map { it[KEY_USER_NAME] ?: "" }.first()

  suspend fun getUserRole(): String =
    context.authDataStore.data.map { it[KEY_USER_ROLE] ?: "staff" }.first()

  suspend fun getPharmacyName(): String =
    context.authDataStore.data.map { it[KEY_PHARMACY_NAME] ?: "" }.first()

  suspend fun clearSession() {
    context.authDataStore.edit {
      it.remove(KEY_TOKEN)
      it.remove(KEY_USER_NAME)
      it.remove(KEY_USER_ROLE)
      it.remove(KEY_PHARMACY_NAME)
    }
  }
}
