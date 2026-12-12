plugins {
    id("com.android.application")
    id("com.google.gms.google-services")
}

android {
    namespace = "ru.alvenima.smetchik"
    compileSdk = 36

    defaultConfig {
        applicationId = "ru.alvenima.smetchik"
        minSdk = 24
        targetSdk = 36
        versionCode = 1
        versionName = "1.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation("androidx.appcompat:appcompat:1.6.1")
    implementation("com.google.android.material:material:1.10.0")
    implementation("com.alphacephei:vosk-android:0.3.75")

    // Сканер штрихкодов
    implementation("com.google.mlkit:barcode-scanning:17.3.0")
    implementation("androidx.camera:camera-core:1.4.2")
    implementation("androidx.camera:camera-camera2:1.4.2")
    implementation("androidx.camera:camera-lifecycle:1.4.2")
    implementation("androidx.camera:camera-view:1.4.2")

    // WebDAV для облачных копий
    implementation("com.squareup.okhttp3:okhttp:4.12.0")

    // Тесты
    testImplementation("junit:junit:4.13.2")

    implementation(platform("com.google.firebase:firebase-bom:32.7.0"))
    implementation("com.google.firebase:firebase-firestore")
}

// После сборки debug кладём рядом копию с понятным именем alvenima.apk
tasks.matching { it.name == "assembleDebug" }.configureEach {
    doLast {
        val dir = layout.buildDirectory.dir("outputs/apk/debug").get().asFile
        val src = dir.resolve("app-debug.apk")
        if (src.exists()) {
            src.copyTo(dir.resolve("alvenima.apk"), overwrite = true)
        }
    }
}
