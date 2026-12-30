package com.pharmacypulse.app.viewmodel

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.pharmacypulse.app.data.AuthStore
import com.pharmacypulse.app.data.PharmacyApiClient
import com.pharmacypulse.app.model.*
import com.pharmacypulse.app.util.BillingMath
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class AppUiState(
  val initialized: Boolean = false,
  val isLoggedIn: Boolean = false,
  val serverUrl: String = AuthStore.DEFAULT_SERVER_URL,
  val userName: String = "",
  val userRole: String = "staff",
  val pharmacyName: String = "",
  val branding: BrandingDto = BrandingDto(),
  val medicines: List<MedicineDto> = emptyList(),
  val expiringBatches: List<BatchDto> = emptyList(),
  val suppliers: List<SupplierDto> = emptyList(),
  val customers: List<CustomerDto> = emptyList(),
  val estimates: List<EstimateDto> = emptyList(),
  val sales: List<SaleDto> = emptyList(),
  val dashboard: DashboardDataDto = DashboardDataDto(),
  val cart: List<CartLine> = emptyList(),
  val discountInput: String = "",
  val paymentMethod: String = "cash",
  val selectedCustomerId: String? = null,
  val splitCash: String = "0",
  val splitDigital: String = "0",
  val busy: Boolean = false,
  val message: String? = null,
  val error: String? = null,
  val receiptPreview: ReceiptPreview? = null,
  val pendingQrAmount: Double? = null,
  val appUpdate: AppVersionDto? = null,
  val updateDismissed: Boolean = false,
  val attendance: AttendanceConfigResponseDto? = null,
)

class PharmacyViewModel(application: Application) : AndroidViewModel(application) {
  private val authStore = AuthStore(application)
  private val api = PharmacyApiClient(authStore)

  private val _state = MutableStateFlow(AppUiState())
  val state: StateFlow<AppUiState> = _state.asStateFlow()

  init {
    viewModelScope.launch {
      val server = authStore.getServerUrl()
      val token = authStore.getToken()
      if (!token.isNullOrBlank()) {
        _state.update {
          it.copy(
            initialized = true,
            isLoggedIn = true,
            serverUrl = server,
            userName = authStore.getUserName(),
            userRole = authStore.getUserRole(),
            pharmacyName = authStore.getPharmacyName(),
          )
        }
        refreshAll()
      } else {
        _state.update { it.copy(initialized = true, isLoggedIn = false, serverUrl = server) }
      }
      checkForAppUpdate()
    }
  }

  fun dismissAppUpdate() = _state.update { it.copy(updateDismissed = true) }

  fun submitAttendance(isClockIn: Boolean, lat: Double, lng: Double, accuracyMeters: Float, isMock: Boolean) {
    viewModelScope.launch {
      _state.update { it.copy(busy = true, error = null) }
      val req = AttendancePunchRequestDto(lat, lng, accuracyMeters, isMock)
      runCatching {
        if (isClockIn) api.attendanceClockIn(req) else api.attendanceClockOut(req)
      }.onSuccess { rec ->
        _state.update {
          it.copy(
            busy = false,
            message = if (isClockIn) "Clocked in (${rec.status})" else "Clocked out (${rec.workedMinutes}m worked)",
          )
        }
        refreshAll()
      }.onFailure { handleApiError(it) }
    }
  }

  fun showErrorMessage(msg: String) = _state.update { it.copy(error = msg) }

  private fun checkForAppUpdate() {
    viewModelScope.launch {
      runCatching { api.checkAppVersion() }
        .onSuccess { cfg ->
          val currentCode = com.pharmacypulse.app.BuildConfig.VERSION_CODE
          if (cfg.downloadUrl.isNotBlank() && cfg.latestVersionCode > currentCode) {
            _state.update { it.copy(appUpdate = cfg) }
          }
        }
    }
  }

  fun clearBanner() = _state.update { it.copy(message = null, error = null) }
  fun dismissReceipt() = _state.update { it.copy(receiptPreview = null) }
  fun showReceipt(preview: ReceiptPreview) = _state.update { it.copy(receiptPreview = preview) }
  fun openQr(amount: Double) = _state.update { it.copy(pendingQrAmount = amount) }
  fun dismissQr() = _state.update { it.copy(pendingQrAmount = null) }

  fun setDiscount(v: String) = _state.update { it.copy(discountInput = v) }
  fun setPaymentMethod(m: String) = _state.update { it.copy(paymentMethod = m) }
  fun setSelectedCustomer(id: String?) = _state.update { it.copy(selectedCustomerId = id) }
  fun setSplitCash(v: String) = _state.update { it.copy(splitCash = v) }
  fun setSplitDigital(v: String) = _state.update { it.copy(splitDigital = v) }

  fun login(serverUrl: String, email: String, password: String) {
    viewModelScope.launch {
      _state.update { it.copy(busy = true, error = null) }
      runCatching { api.login(serverUrl, email, password) }
        .onSuccess { data ->
          _state.update {
            it.copy(
              busy = false,
              isLoggedIn = true,
              serverUrl = authStore.getServerUrl(),
              userName = data.user.name,
              userRole = data.user.role,
              pharmacyName = data.user.pharmacyId?.name.orEmpty(),
            )
          }
          refreshAll()
        }
        .onFailure { err ->
          _state.update { it.copy(busy = false, error = err.message ?: "Login failed") }
        }
    }
  }

  fun logout() {
    viewModelScope.launch {
      authStore.clearSession()
      _state.update {
        AppUiState(initialized = true, isLoggedIn = false, serverUrl = it.serverUrl)
      }
    }
  }

  fun refreshAll() {
    viewModelScope.launch {
      _state.update { it.copy(busy = true) }
      runCatching {
        val branding = api.getBranding()
        val medicines = api.listMedicines()
        val customers = api.listCustomers()
        val dashboard = api.getDashboard()
        val estimates = runCatching { api.listEstimates() }.getOrDefault(_state.value.estimates)
        val sales = runCatching { api.listSales() }.getOrDefault(_state.value.sales)
        val suppliers = runCatching { api.listSuppliers() }.getOrDefault(_state.value.suppliers)
        val batches = runCatching { api.listExpiringBatches(120) }.getOrDefault(_state.value.expiringBatches)
        val attendance = runCatching { api.getAttendanceConfig() }.getOrNull()
        _state.update {
          it.copy(
            busy = false,
            branding = branding,
            medicines = medicines,
            customers = customers,
            estimates = estimates,
            sales = sales,
            suppliers = suppliers,
            expiringBatches = batches,
            dashboard = dashboard,
            attendance = attendance ?: it.attendance,
          )
        }
      }.onFailure { err ->
        handleApiError(err)
      }
    }
  }

  fun addToCart(medicine: MedicineDto) {
    if (medicine.currentStock <= 0.0) {
      _state.update { it.copy(error = "No valid (non-expired) stock for ${medicine.name}") }
      return
    }
    _state.update { st ->
      val existing = st.cart.find { it.medicine.id == medicine.id }
      val nextCart = if (existing != null) {
        val nextQty = (existing.quantity + 1.0).coerceAtMost(medicine.currentStock)
        st.cart.map { if (it.medicine.id == medicine.id) it.copy(quantity = nextQty) else it }
      } else {
        st.cart + CartLine(medicine = medicine, quantity = 1.0)
      }
      st.copy(cart = nextCart, message = "${medicine.name} added")
    }
  }

  fun updateCartQty(medicineId: String, qty: Double) {
    _state.update { st ->
      val nextCart = if (qty <= 0.0) {
        st.cart.filterNot { it.medicine.id == medicineId }
      } else {
        st.cart.map {
          if (it.medicine.id == medicineId) it.copy(quantity = qty.coerceAtMost(it.medicine.currentStock)) else it
        }
      }
      st.copy(cart = nextCart)
    }
  }

  fun clearCart() = _state.update {
    it.copy(cart = emptyList(), discountInput = "", splitCash = "0", splitDigital = "0")
  }

  fun scanBarcodeForPos(barcode: String) {
    viewModelScope.launch {
      runCatching { api.lookupBarcode(barcode) }
        .onSuccess { res ->
          val med = res.medicine
          if (!res.found || med == null) {
            _state.update { it.copy(error = "Barcode $barcode not found in inventory") }
          } else {
            addToCart(med)
          }
        }
        .onFailure { handleApiError(it) }
    }
  }

  fun cartTotals(): BillingMath.Totals {
    val st = _state.value
    return BillingMath.computeTotals(
      lines = st.cart.map {
        BillingMath.LineInput(
          name = it.medicine.name,
          unitPrice = it.medicine.sellingPrice,
          quantity = it.quantity,
          category = it.medicine.category,
          taxExempt = it.medicine.taxExempt,
        )
      },
      discount = st.discountInput.toDoubleOrNull() ?: 0.0,
      vatEnabled = st.branding.billingSettings.vatEnabled,
    )
  }

  fun saveEstimate() {
    val st = _state.value
    if (st.cart.isEmpty()) return
    viewModelScope.launch {
      _state.update { it.copy(busy = true, error = null) }
      val customer = st.customers.find { it.id == st.selectedCustomerId }
      runCatching {
        api.createEstimate(
          CreateEstimateRequestDto(
            items = st.cart.map { BillItemRequestDto(it.medicine.id, it.quantity) },
            discount = st.discountInput.toDoubleOrNull() ?: 0.0,
            customerId = st.selectedCustomerId,
            customerName = customer?.name.orEmpty(),
            customerPhone = customer?.phone.orEmpty(),
          ),
        )
      }.onSuccess { est ->
        _state.update {
          it.copy(
            busy = false,
            cart = emptyList(),
            discountInput = "",
            message = "Estimate ${est.estimateNumber} saved",
            receiptPreview = ReceiptPreview(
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
        }
        refreshAll()
      }.onFailure { handleApiError(it) }
    }
  }

  fun completeSale() {
    val st = _state.value
    if (st.cart.isEmpty()) return
    if (st.paymentMethod == "credit" && st.selectedCustomerId == null) {
      _state.update { it.copy(error = "Select a customer for Udharo (credit) sale") }
      return
    }
    val totals = cartTotals()
    val cash = st.splitCash.toDoubleOrNull() ?: 0.0
    val digital = st.splitDigital.toDoubleOrNull() ?: 0.0
    val credit = (totals.total - cash - digital).coerceAtLeast(0.0)
    if (st.paymentMethod == "split") {
      if (!BillingMath.isSplitTenderValid(totals.total, cash, digital, credit)) {
        _state.update { it.copy(error = "Split tender amounts must equal bill total") }
        return
      }
      if (credit > 0.0 && st.selectedCustomerId == null) {
        _state.update { it.copy(error = "Select a customer for split Udharo portion") }
        return
      }
    }

    viewModelScope.launch {
      _state.update { it.copy(busy = true, pendingQrAmount = null, error = null) }
      runCatching {
        api.createSale(
          CreateSaleRequestDto(
            items = st.cart.map { BillItemRequestDto(it.medicine.id, it.quantity) },
            paymentMethod = st.paymentMethod,
            discount = st.discountInput.toDoubleOrNull() ?: 0.0,
            customerId = st.selectedCustomerId,
            cashAmount = if (st.paymentMethod == "split") cash else null,
            digitalAmount = if (st.paymentMethod == "split") digital else null,
            creditAmount = if (st.paymentMethod == "split") credit else null,
            source = "mobile_pos",
          ),
        )
      }.onSuccess { result ->
        val sale = result.sale
        _state.update {
          it.copy(
            busy = false,
            cart = emptyList(),
            discountInput = "",
            splitCash = "0",
            splitDigital = "0",
            message = "Sale ${sale.invoiceNumber} completed",
            receiptPreview = ReceiptPreview(
              isEstimate = sale.billType != "tax_invoice",
              docNumber = sale.invoiceNumber,
              paymentMethod = sale.paymentMethod,
              customerName = sale.customerName,
              items = result.saleItems,
              subtotal = sale.subtotal,
              discount = sale.discount,
              taxAmount = sale.taxAmount,
              vatEnabled = sale.vatEnabled,
              totalAmount = sale.totalAmount,
              digitalAmount = sale.digitalAmount,
              disclaimer = sale.taxDisclaimer,
            ),
          )
        }
        refreshAll()
      }.onFailure { handleApiError(it) }
    }
  }

  fun convertEstimate(estimate: EstimateDto, method: String = "cash") {
    viewModelScope.launch {
      _state.update { it.copy(busy = true) }
      runCatching { api.convertEstimate(estimate.id, method) }
        .onSuccess { result ->
          val sale = result.sale
          _state.update {
            it.copy(
              busy = false,
              message = "Converted ${estimate.estimateNumber} -> ${sale.invoiceNumber}",
              receiptPreview = ReceiptPreview(
                isEstimate = sale.billType != "tax_invoice",
                docNumber = sale.invoiceNumber,
                paymentMethod = sale.paymentMethod,
                customerName = sale.customerName,
                items = result.saleItems,
                subtotal = sale.subtotal,
                discount = sale.discount,
                taxAmount = sale.taxAmount,
                vatEnabled = sale.vatEnabled,
                totalAmount = sale.totalAmount,
                digitalAmount = sale.digitalAmount,
                disclaimer = sale.taxDisclaimer,
              ),
            )
          }
          refreshAll()
        }
        .onFailure { handleApiError(it) }
    }
  }

  fun cancelEstimate(id: String) {
    viewModelScope.launch {
      _state.update { it.copy(busy = true) }
      runCatching { api.cancelEstimate(id) }
        .onSuccess {
          _state.update { it.copy(busy = false, message = "Estimate cancelled") }
          refreshAll()
        }
        .onFailure { handleApiError(it) }
    }
  }

  fun createMedicine(req: CreateMedicineRequestDto) {
    viewModelScope.launch {
      _state.update { it.copy(busy = true) }
      runCatching { api.createMedicine(req) }
        .onSuccess { med ->
          _state.update { it.copy(busy = false, message = "Added ${med.name}") }
          refreshAll()
        }
        .onFailure { handleApiError(it) }
    }
  }

  fun stockIn(req: StockInRequestDto) {
    viewModelScope.launch {
      _state.update { it.copy(busy = true) }
      runCatching { api.stockIn(req) }
        .onSuccess {
          _state.update { it.copy(busy = false, message = "Batch added to stock") }
          refreshAll()
        }
        .onFailure { handleApiError(it) }
    }
  }

  fun logDamage(req: DamageRequestDto) {
    viewModelScope.launch {
      _state.update { it.copy(busy = true) }
      runCatching { api.logDamage(req) }
        .onSuccess {
          _state.update { it.copy(busy = false, message = "Damage/expiry logged") }
          refreshAll()
        }
        .onFailure { handleApiError(it) }
    }
  }

  fun createCustomer(name: String, phone: String, address: String) {
    viewModelScope.launch {
      _state.update { it.copy(busy = true) }
      runCatching { api.createCustomer(CreateCustomerRequestDto(name, phone, address)) }
        .onSuccess { c ->
          _state.update { it.copy(busy = false, message = "Added customer ${c.name}") }
          refreshAll()
        }
        .onFailure { handleApiError(it) }
    }
  }

  fun settleUdharo(customerId: String, amount: Double, method: String) {
    viewModelScope.launch {
      _state.update { it.copy(busy = true) }
      runCatching { api.settleUdharo(customerId, SettleUdharoRequestDto(amount, method)) }
        .onSuccess {
          _state.update { it.copy(busy = false, message = "Udharo payment recorded") }
          refreshAll()
        }
        .onFailure { handleApiError(it) }
    }
  }

  private suspend fun handleApiError(err: Throwable) {
    val msg = err.message ?: "Network error"
    val signedOut = authStore.getToken().isNullOrBlank()
    _state.update {
      it.copy(
        busy = false,
        isLoggedIn = !signedOut,
        error = msg,
      )
    }
  }
}
