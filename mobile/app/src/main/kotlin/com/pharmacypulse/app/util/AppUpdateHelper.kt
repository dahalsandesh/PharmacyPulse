package com.pharmacypulse.app.util

import android.app.DownloadManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.Uri
import android.os.Environment
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import java.io.File

/**
 * Downloads a release APK via Android DownloadManager and launches the system package
 * installer via FileProvider as soon as the download completes.
 */
object AppUpdateHelper {
  private const val APK_FILE_NAME = "pharmacypulse-update.apk"

  fun downloadAndInstall(context: Context, downloadUrl: String): Long? {
    if (!downloadUrl.startsWith("https://", ignoreCase = true)) return null
    val appCtx = context.applicationContext
    val destDir = appCtx.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: return null
    val destFile = File(destDir, APK_FILE_NAME)
    if (destFile.exists()) destFile.delete()

    val request = DownloadManager.Request(Uri.parse(downloadUrl))
      .setTitle("PharmacyPulse Update")
      .setDescription("Downloading latest version...")
      .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
      .setMimeType("application/vnd.android.package-archive")
      .setDestinationInExternalFilesDir(appCtx, Environment.DIRECTORY_DOWNLOADS, APK_FILE_NAME)

    val dm = appCtx.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
    val downloadId = dm.enqueue(request)

    val receiver = object : BroadcastReceiver() {
      override fun onReceive(ctx: Context?, intent: Intent?) {
        val completedId = intent?.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L) ?: -1L
        if (completedId == downloadId) {
          runCatching { appCtx.unregisterReceiver(this) }
          installApk(appCtx, destFile)
        }
      }
    }

    ContextCompat.registerReceiver(
      appCtx,
      receiver,
      IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE),
      ContextCompat.RECEIVER_EXPORTED,
    )
    return downloadId
  }

  private fun installApk(context: Context, file: File) {
    if (!file.exists()) return
    val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
    val installIntent = Intent(Intent.ACTION_VIEW).apply {
      setDataAndType(uri, "application/vnd.android.package-archive")
      addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    context.startActivity(installIntent)
  }
}
