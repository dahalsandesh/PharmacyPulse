package com.pharmacypulse.app.scanner

import android.view.ViewGroup
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.common.InputImage
import java.util.concurrent.Executors

/**
 * Battery-smart CameraX + ML Kit barcode scanner view.
 * Uses BarcodeConsensusGate + ScanDeduplicator and unbinds hardware cleanly on ON_STOP.
 */
@Composable
fun CameraScannerView(
  modifier: Modifier = Modifier,
  onBarcodeAccepted: (String) -> Unit,
) {
  val context = LocalContext.current
  val lifecycleOwner = LocalLifecycleOwner.current
  val executor = remember { Executors.newSingleThreadExecutor() }
  val scanner = remember { BarcodeScanning.getClient() }
  val consensus = remember { BarcodeConsensusGate(requiredHits = 2, windowMs = 1_200L) }
  val dedup = remember { ScanDeduplicator(cooldownMs = 1_800L) }
  val previewView = remember {
    PreviewView(context).apply {
      layoutParams = ViewGroup.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.MATCH_PARENT,
      )
      scaleType = PreviewView.ScaleType.FILL_CENTER
    }
  }

  DisposableEffect(lifecycleOwner) {
    val cameraProviderFuture = ProcessCameraProvider.getInstance(context)
    var boundProvider: ProcessCameraProvider? = null

    fun bindCamera() {
      val provider = cameraProviderFuture.get()
      boundProvider = provider
      val preview = Preview.Builder().build().also {
        it.surfaceProvider = previewView.surfaceProvider
      }
      val analysis = ImageAnalysis.Builder()
        .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
        .build()

      analysis.setAnalyzer(executor) { imageProxy ->
        val mediaImage = imageProxy.image
        if (mediaImage == null) {
          imageProxy.close()
          return@setAnalyzer
        }
        val inputImage = InputImage.fromMediaImage(mediaImage, imageProxy.imageInfo.rotationDegrees)
        scanner.process(inputImage)
          .addOnSuccessListener { barcodes ->
            val raw = barcodes.firstOrNull { !it.rawValue.isNullOrBlank() }?.rawValue ?: return@addOnSuccessListener
            val now = System.currentTimeMillis()
            if (consensus.register(raw, now) && dedup.shouldAccept(raw, now)) {
              previewView.post { onBarcodeAccepted(raw.trim()) }
            }
          }
          .addOnCompleteListener { imageProxy.close() }
      }

      runCatching {
        provider.unbindAll()
        provider.bindToLifecycle(lifecycleOwner, CameraSelector.DEFAULT_BACK_CAMERA, preview, analysis)
      }
    }

    cameraProviderFuture.addListener({ bindCamera() }, ContextCompat.getMainExecutor(context))

    val observer = LifecycleEventObserver { _, event ->
      if (event == Lifecycle.Event.ON_STOP) {
        boundProvider?.unbindAll()
      } else if (event == Lifecycle.Event.ON_START && boundProvider != null) {
        bindCamera()
      }
    }
    lifecycleOwner.lifecycle.addObserver(observer)

    onDispose {
      lifecycleOwner.lifecycle.removeObserver(observer)
      boundProvider?.unbindAll()
      scanner.close()
      executor.shutdown()
    }
  }

  Box(
    modifier = modifier.clip(RoundedCornerShape(14.dp)),
    contentAlignment = Alignment.Center,
  ) {
    AndroidView(factory = { previewView }, modifier = Modifier.fillMaxSize())
    Box(
      modifier = Modifier
        .size(width = 210.dp, height = 96.dp)
        .border(2.dp, Color(0xFF2DD4BF), RoundedCornerShape(10.dp)),
    )
  }
}
