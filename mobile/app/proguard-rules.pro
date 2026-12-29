-keepattributes *Annotation*, Signature
-keepclassmembers class * {
  @kotlinx.serialization.Serializable <fields>;
}
-keepclassmembers class com.pharmacypulse.app.model.** { *; }
-dontwarn okhttp3.**
-dontwarn okio.**
