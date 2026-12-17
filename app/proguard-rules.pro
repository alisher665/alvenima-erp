# Правила для R8 (сжатие и обфускация release-сборки).

# Vosk. Эти классы и их методы вызываются из нативной библиотеки (JNI),
# поэтому их имена нельзя менять и сами классы нельзя удалять.
-keep class org.vosk.** { *; }
-keepclasseswithmembernames class * {
    native <methods>;
}

# Наш код приложения. Пока сохраняем целиком: так надёжнее для моста WebView,
# приёмников и JNI-вызовов.
-keep class ru.alvenima.smetchik.** { *; }

# Методы, доступные из JavaScript через WebView.
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Аннотации нужны Android и библиотекам.
-keepattributes *Annotation*
