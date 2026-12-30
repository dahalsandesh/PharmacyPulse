package com.pharmacypulse.app.data

import com.pharmacypulse.app.model.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.net.URLEncoder
import java.util.concurrent.TimeUnit

@Serializable
private data class ErrorBody(val message: String? = null)

/**
 * Thread-safe OkHttp REST client for PharmacyPulse standalone mobile workflows.
 * Clears the persisted JWT session ONLY on explicit HTTP 401 auth errors — never on
 * transient 502/503 wakeups or offline drops.
 */
class PharmacyApiClient(private val authStore: AuthStore) {
  @OptIn(ExperimentalSerializationApi::class)
  val json = Json {
    ignoreUnknownKeys = true
    encodeDefaults = true
    explicitNulls = false
  }
  private val mediaJson = "application/json; charset=utf-8".toMediaType()
  private val client = OkHttpClient.Builder()
    .connectTimeout(15, TimeUnit.SECONDS)
    .readTimeout(25, TimeUnit.SECONDS)
    .writeTimeout(25, TimeUnit.SECONDS)
    .build()

  suspend fun login(serverUrl: String, email: String, password: String): LoginResponseDataDto {
    authStore.saveServerUrl(serverUrl)
    val body = json.encodeToString(LoginRequestDto(email.trim(), password))
    val res = execute("/auth/login", "POST", body, requireAuth = false) {
      json.decodeFromString<ApiEnvelope<LoginResponseDataDto>>(it)
    }
    val data = res.data ?: throw IllegalStateException(res.message ?: "Login failed")
    authStore.saveSession(
      token = data.token,
      userName = data.user.name,
      userRole = data.user.role,
      pharmacyName = data.user.pharmacyId?.name.orEmpty(),
    )
    return data
  }

  suspend fun getBranding(): BrandingDto =
    execute("/branding", "GET", null) {
      json.decodeFromString<ApiEnvelope<BrandingDto>>(it)
    }.data ?: BrandingDto()

  suspend fun listMedicines(search: String = ""): List<MedicineDto> {
    val q = if (search.isNotBlank()) "?search=${URLEncoder.encode(search.trim(), "UTF-8")}&limit=100" else "?limit=100"
    return execute("/medicines$q", "GET", null) {
      json.decodeFromString<ApiEnvelope<List<MedicineDto>>>(it)
    }.data.orEmpty()
  }

  suspend fun lookupBarcode(barcode: String): BarcodeLookupDto =
    execute("/medicines/lookup?barcode=${URLEncoder.encode(barcode.trim(), "UTF-8")}", "GET", null) {
      json.decodeFromString<ApiEnvelope<BarcodeLookupDto>>(it)
    }.data ?: BarcodeLookupDto()

  suspend fun createMedicine(req: CreateMedicineRequestDto): MedicineDto =
    execute("/medicines", "POST", json.encodeToString(req)) {
      json.decodeFromString<ApiEnvelope<MedicineDto>>(it)
    }.data ?: throw IllegalStateException("Could not create medicine")

  suspend fun listSuppliers(): List<SupplierDto> =
    execute("/suppliers", "GET", null) {
      json.decodeFromString<ApiEnvelope<List<SupplierDto>>>(it)
    }.data.orEmpty()

  suspend fun stockIn(req: StockInRequestDto) {
    execute("/stock", "POST", json.encodeToString(req)) {
      json.decodeFromString<ApiEnvelope<BatchDto>>(it)
    }
  }

  suspend fun listExpiringBatches(days: Int = 90): List<BatchDto> =
    execute("/medicines/expiring?days=$days", "GET", null) {
      json.decodeFromString<ApiEnvelope<List<BatchDto>>>(it)
    }.data.orEmpty()

  suspend fun logDamage(req: DamageRequestDto) {
    execute("/damage", "POST", json.encodeToString(req)) {
      json.decodeFromString<ApiEnvelope<kotlinx.serialization.json.JsonObject>>(it)
    }
  }

  suspend fun listCustomers(): List<CustomerDto> =
    execute("/customers", "GET", null) {
      json.decodeFromString<ApiEnvelope<List<CustomerDto>>>(it)
    }.data.orEmpty()

  suspend fun createCustomer(req: CreateCustomerRequestDto): CustomerDto =
    execute("/customers", "POST", json.encodeToString(req)) {
      json.decodeFromString<ApiEnvelope<CustomerDto>>(it)
    }.data ?: throw IllegalStateException("Could not create customer")

  suspend fun settleUdharo(customerId: String, req: SettleUdharoRequestDto) {
    execute("/customers/$customerId/settle", "POST", json.encodeToString(req)) {
      json.decodeFromString<ApiEnvelope<kotlinx.serialization.json.JsonObject>>(it)
    }
  }

  suspend fun createSale(req: CreateSaleRequestDto): SaleResultDto =
    execute("/sales", "POST", json.encodeToString(req)) {
      json.decodeFromString<ApiEnvelope<SaleResultDto>>(it)
    }.data ?: throw IllegalStateException("Sale failed")

  suspend fun listSales(): List<SaleDto> =
    execute("/sales?limit=40", "GET", null) {
      json.decodeFromString<ApiEnvelope<List<SaleDto>>>(it)
    }.data.orEmpty()

  suspend fun createEstimate(req: CreateEstimateRequestDto): EstimateDto =
    execute("/estimates", "POST", json.encodeToString(req)) {
      json.decodeFromString<ApiEnvelope<EstimateDto>>(it)
    }.data ?: throw IllegalStateException("Estimate failed")

  suspend fun listEstimates(): List<EstimateDto> =
    execute("/estimates", "GET", null) {
      json.decodeFromString<ApiEnvelope<List<EstimateDto>>>(it)
    }.data.orEmpty()

  suspend fun convertEstimate(id: String, paymentMethod: String = "cash"): SaleResultDto =
    execute("/estimates/$id/convert", "POST", json.encodeToString(ConvertEstimateRequestDto(paymentMethod))) {
      json.decodeFromString<ApiEnvelope<SaleResultDto>>(it)
    }.data ?: throw IllegalStateException("Conversion failed")

  suspend fun cancelEstimate(id: String) {
    execute("/estimates/$id", "DELETE", null) {
      json.decodeFromString<ApiEnvelope<EstimateDto>>(it)
    }
  }

  suspend fun getDashboard(): DashboardDataDto =
    execute("/reports/dashboard", "GET", null) {
      json.decodeFromString<ApiEnvelope<DashboardDataDto>>(it)
    }.data ?: DashboardDataDto()

  suspend fun checkAppVersion(): AppVersionDto =
    execute("/app/version?platform=mobile_android", "GET", null, requireAuth = false) {
      json.decodeFromString<ApiEnvelope<AppVersionDto>>(it)
    }.data ?: AppVersionDto()

  suspend fun getAttendanceConfig(): AttendanceConfigResponseDto =
    execute("/attendance/config", "GET", null) {
      json.decodeFromString<ApiEnvelope<AttendanceConfigResponseDto>>(it)
    }.data ?: AttendanceConfigResponseDto()

  suspend fun attendanceClockIn(req: AttendancePunchRequestDto): AttendanceRecordDto =
    execute("/attendance/clock-in", "POST", json.encodeToString(req)) {
      json.decodeFromString<ApiEnvelope<AttendanceRecordDto>>(it)
    }.data ?: throw IllegalStateException("Clock-in failed")

  suspend fun attendanceClockOut(req: AttendancePunchRequestDto): AttendanceRecordDto =
    execute("/attendance/clock-out", "POST", json.encodeToString(req)) {
      json.decodeFromString<ApiEnvelope<AttendanceRecordDto>>(it)
    }.data ?: throw IllegalStateException("Clock-out failed")

  private suspend fun <T> execute(
    path: String,
    method: String,
    bodyJson: String?,
    requireAuth: Boolean = true,
    decode: (String) -> T,
  ): T = withContext(Dispatchers.IO) {
    val base = authStore.getServerUrl().trimEnd('/')
    val builder = Request.Builder()
      .url("$base$path")
      .header("Accept", "application/json")
      .header("User-Agent", "PharmacyPulse-Android/${com.pharmacypulse.app.BuildConfig.VERSION_NAME}")

    if (requireAuth) {
      val token = authStore.getToken() ?: throw IllegalStateException("Please sign in first")
      builder.header("Authorization", "Bearer $token")
    }

    val body = bodyJson?.toRequestBody(mediaJson)
    when (method) {
      "POST" -> builder.post(body ?: "{}".toRequestBody(mediaJson))
      "PUT" -> builder.put(body ?: "{}".toRequestBody(mediaJson))
      "DELETE" -> builder.delete(body)
      else -> builder.get()
    }

    client.newCall(builder.build()).execute().use { res ->
      val raw = res.body.string()
      if (res.code == 401 && requireAuth) {
        authStore.clearSession()
        throw IllegalStateException("Session expired. Please sign in again.")
      }
      if (!res.isSuccessful) {
        if (res.code == 429) {
          throw IllegalStateException("Server is temporarily rate-limiting requests (429). Please wait a moment and try again.")
        }
        val msg = runCatching { json.decodeFromString<ErrorBody>(raw).message }.getOrNull()
        throw IllegalStateException(msg ?: "Request failed (${res.code})")
      }
      decode(raw)
    }
  }
}
