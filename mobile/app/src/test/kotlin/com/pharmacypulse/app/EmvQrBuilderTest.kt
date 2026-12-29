package com.pharmacypulse.app

import com.pharmacypulse.app.util.EmvQrBuilder
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class EmvQrBuilderTest {
  @Test
  fun computesKnownCrc16CcittAndDynamicPayload() {
    assertEquals("29B1", EmvQrBuilder.crc16Ccitt("123456789"))

    val dynamic = EmvQrBuilder.buildDynamicQrPayload(
      storeName = "Sagarmatha Pharma",
      providerLabel = "FONEPAY",
      bankAccountNumber = "0123456789",
      amountNpr = 250.5,
      reference = "INV-0010",
    )
    assertTrue(dynamic.startsWith("000201010212"))
    assertTrue(dynamic.contains("5406250.50"))
    assertTrue(dynamic.contains("52045912")) // Pharmacy MCC
    val body = dynamic.dropLast(4)
    val crc = dynamic.takeLast(4)
    assertEquals(EmvQrBuilder.crc16Ccitt(body), crc)
  }

  @Test
  fun preservesMerchantTagWhenReEncodingStaticQr() {
    val staticBody = "00020101021126280010NPQR.COM.N011099887766555204591253035245802NP5909Care Shop6009KATHMANDU6304"
    val staticQr = staticBody + EmvQrBuilder.crc16Ccitt(staticBody)

    val dynamic = EmvQrBuilder.buildDynamicQrPayload(
      storeName = "Care Shop",
      merchantCode = staticQr,
      amountNpr = 99.0,
      reference = "EST-0005",
    )
    assertTrue(dynamic.contains("9988776655"))
    assertTrue(dynamic.contains("540599.00"))
    assertEquals(EmvQrBuilder.crc16Ccitt(dynamic.dropLast(4)), dynamic.takeLast(4))
  }
}
