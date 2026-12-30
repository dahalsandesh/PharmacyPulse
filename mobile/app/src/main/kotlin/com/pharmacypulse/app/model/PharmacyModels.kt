package com.pharmacypulse.app.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement

@Serializable
data class ApiEnvelope<T>(
  val success: Boolean = false,
  val data: T? = null,
  val message: String? = null,
  val code: String? = null,
)

@Serializable
data class LoginRequestDto(
  val email: String,
  val password: String,
)

@Serializable
data class PharmacyRefDto(
  @SerialName("_id") val id: String = "",
  val name: String = "",
)

@Serializable
data class UserDto(
  @SerialName("_id") val id: String = "",
  val name: String = "",
  val email: String = "",
  val role: String = "staff",
  val pharmacyId: PharmacyRefDto? = null,
  val isActive: Boolean = true,
)

@Serializable
data class LoginResponseDataDto(
  val token: String = "",
  val user: UserDto = UserDto(),
)

@Serializable
data class BillingSettingsDto(
  val vatEnabled: Boolean = false,
  val currency: String = "NPR",
  val estimateDisclaimer: String = "Estimate bill only — not an IRD-registered VAT/tax invoice.",
  val receiptFooter: String = "Thank you for visiting! Get well soon.",
  val qrProviderLabel: String = "Fonepay / NepalQR",
  val qrMerchantCode: String = "",
  val bankAccountName: String = "",
  val bankAccountNumber: String = "",
  val qrAutoFillRemarks: Boolean = true,
  val useBsDates: Boolean = true,
  val allowPriceOverride: Boolean = false,
)

@Serializable
data class BrandingDto(
  val appName: String = "PharmacyPulse",
  val pharmacyName: String = "",
  val address: String = "",
  val phone: String = "",
  val pan: String = "",
  val billingSettings: BillingSettingsDto = BillingSettingsDto(),
)

@Serializable
data class StockStatusDto(
  val status: String = "normal",
  val color: String = "green",
  val label: String = "Normal",
)

@Serializable
data class MedicineDto(
  @SerialName("_id") val id: String = "",
  val name: String = "",
  val barcode: String? = null,
  val genericName: String? = null,
  val category: String = "other",
  val unit: String = "tablet",
  val packSize: Int = 1,
  val sellingPrice: Double = 0.0,
  val taxExempt: Boolean? = null,
  val currentStock: Double = 0.0,
  val expiredStock: Double = 0.0,
  val nearestExpiry: String? = null,
  val stockStatus: StockStatusDto = StockStatusDto(),
)

@Serializable
data class BarcodeLookupDto(
  val found: Boolean = false,
  val barcode: String = "",
  val medicine: MedicineDto? = null,
)

@Serializable
data class CreateMedicineRequestDto(
  val name: String,
  val genericName: String = "",
  val barcode: String = "",
  val category: String = "other",
  val unit: String = "tablet",
  val sellingPrice: Double = 0.0,
  val lowStockThreshold: Int = 10,
)

@Serializable
data class SupplierDto(
  @SerialName("_id") val id: String = "",
  val name: String = "",
  val phone: String? = null,
)

@Serializable
data class StockInRequestDto(
  val medicineId: String,
  val supplierId: String? = null,
  val batchNumber: String,
  val expiryDate: String,
  val purchasePrice: Double,
  val sellingPrice: Double? = null,
  val quantity: Double,
)

@Serializable
data class BatchRefMedicineDto(
  @SerialName("_id") val id: String = "",
  val name: String = "",
  val unit: String = "tablet",
)

@Serializable
data class BatchDto(
  @SerialName("_id") val id: String = "",
  val batchNumber: String = "",
  val expiryDate: String = "",
  val quantity: Double = 0.0,
  val purchasePrice: Double = 0.0,
  val sellingPrice: Double? = null,
  val status: String = "active",
  val medicineId: BatchRefMedicineDto? = null,
)

@Serializable
data class DamageRequestDto(
  val batchId: String,
  val quantity: Double,
  val reason: String,
  val notes: String = "",
)

@Serializable
data class CustomerDto(
  @SerialName("_id") val id: String = "",
  val name: String = "",
  val phone: String = "",
  val address: String = "",
  val udharoBalance: Double = 0.0,
)

@Serializable
data class CreateCustomerRequestDto(
  val name: String,
  val phone: String,
  val address: String = "",
)

@Serializable
data class SettleUdharoRequestDto(
  val amount: Double,
  val paymentMethod: String = "cash",
  val notes: String = "Collected via mobile app",
)

@Serializable
data class BillItemRequestDto(
  val medicineId: String,
  val quantity: Double,
)

@Serializable
data class CreateSaleRequestDto(
  val items: List<BillItemRequestDto>,
  val paymentMethod: String = "cash",
  val discount: Double = 0.0,
  val customerId: String? = null,
  val cashAmount: Double? = null,
  val digitalAmount: Double? = null,
  val creditAmount: Double? = null,
  val source: String = "mobile_pos",
  val notes: String = "",
)

@Serializable
data class CreateEstimateRequestDto(
  val items: List<BillItemRequestDto>,
  val discount: Double = 0.0,
  val customerId: String? = null,
  val customerName: String = "",
  val customerPhone: String = "",
  val notes: String = "",
)

@Serializable
data class ConvertEstimateRequestDto(
  val paymentMethod: String = "cash",
  val customerId: String? = null,
)

@Serializable
data class LineItemDto(
  val medicineId: String = "",
  val medicineName: String = "",
  val quantity: Double = 0.0,
  val unitPrice: Double = 0.0,
  val lineTotal: Double = 0.0,
  val taxRate: Double = 0.0,
  val taxAmount: Double = 0.0,
)

@Serializable
data class SaleDto(
  @SerialName("_id") val id: String = "",
  val invoiceNumber: String = "",
  val billType: String = "estimate",
  val saleDate: String = "",
  val paymentMethod: String = "cash",
  val cashAmount: Double = 0.0,
  val digitalAmount: Double = 0.0,
  val creditAmount: Double = 0.0,
  val subtotal: Double = 0.0,
  val discount: Double = 0.0,
  val taxAmount: Double = 0.0,
  val vatEnabled: Boolean = false,
  val totalAmount: Double = 0.0,
  val taxDisclaimer: String = "",
  val customerName: String = "",
  val isVoided: Boolean = false,
  val itemCount: Double = 0.0,
  val itemNames: String = "",
)

@Serializable
data class SaleResultDto(
  val sale: SaleDto = SaleDto(),
  val saleItems: List<LineItemDto> = emptyList(),
)

@Serializable
data class EstimateDto(
  @SerialName("_id") val id: String = "",
  val estimateNumber: String = "",
  val status: String = "draft",
  val items: List<LineItemDto> = emptyList(),
  val subtotal: Double = 0.0,
  val discount: Double = 0.0,
  val taxAmount: Double = 0.0,
  val vatEnabled: Boolean = false,
  val totalAmount: Double = 0.0,
  val taxDisclaimer: String = "",
  val customerName: String = "",
  val createdAt: String = "",
)

@Serializable
data class DashboardTodayDto(
  val revenue: Double = 0.0,
  val profit: Double = 0.0,
  val itemsSold: Double = 0.0,
  val salesCount: Int = 0,
  val damageValue: Double = 0.0,
)

@Serializable
data class ExpiryCountsDto(
  val expired: Int = 0,
  val days30: Int = 0,
  val days60: Int = 0,
  val days90: Int = 0,
)

@Serializable
data class DashboardAlertsDto(
  val expiry: ExpiryCountsDto = ExpiryCountsDto(),
  val lowStock: Int = 0,
)

@Serializable
data class UdharoSummaryDto(
  val totalReceivable: Double = 0.0,
  val customerCount: Int = 0,
)

@Serializable
data class DashboardDataDto(
  val today: DashboardTodayDto = DashboardTodayDto(),
  val alerts: DashboardAlertsDto = DashboardAlertsDto(),
  val pendingEstimates: Int = 0,
  val udharo: UdharoSummaryDto = UdharoSummaryDto(),
  val recentSales: List<SaleDto> = emptyList(),
)

data class CartLine(
  val medicine: MedicineDto,
  val quantity: Double = 1.0,
)

data class ReceiptPreview(
  val isEstimate: Boolean,
  val docNumber: String,
  val paymentMethod: String,
  val customerName: String,
  val items: List<LineItemDto>,
  val subtotal: Double,
  val discount: Double,
  val taxAmount: Double,
  val vatEnabled: Boolean,
  val totalAmount: Double,
  val digitalAmount: Double = 0.0,
  val disclaimer: String,
)

@Serializable
data class AppVersionDto(
  val platform: String = "mobile_android",
  val latestVersionCode: Int = 1,
  val latestVersionName: String = "1.0.0",
  val minSupportedVersionCode: Int = 1,
  val forceUpdate: Boolean = false,
  val downloadUrl: String = "",
  val releaseNotes: String = "",
)

@Serializable
data class AttendancePunchDto(
  val at: String = "",
  val distanceMeters: Double = 0.0,
  val accuracyMeters: Double = 0.0,
  val suspiciousFlags: List<String> = emptyList(),
)

@Serializable
data class AttendanceRecordDto(
  @SerialName("_id") val id: String = "",
  val dateKey: String = "",
  val status: String = "present",
  val workedMinutes: Int = 0,
  val flagged: Boolean = false,
  val clockIn: AttendancePunchDto? = null,
  val clockOut: AttendancePunchDto? = null,
)

@Serializable
data class AttendanceConfigDto(
  val enabled: Boolean = false,
  val officeName: String = "Main Branch",
  val radiusMeters: Int = 50,
  val shiftStart: String = "09:00",
  val shiftEnd: String = "19:00",
)

@Serializable
data class AttendanceConfigResponseDto(
  val config: AttendanceConfigDto = AttendanceConfigDto(),
  val todayKey: String = "",
  val todayRecord: AttendanceRecordDto? = null,
)

@Serializable
data class AttendancePunchRequestDto(
  val lat: Double,
  val lng: Double,
  val accuracyMeters: Float,
  val isMock: Boolean = false,
)
