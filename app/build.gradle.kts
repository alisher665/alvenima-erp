import java.util.Properties

plugins {
    id("com.android.application")
}

// Ключ подписи и пароли берём из keystore.properties в корне проекта.
// Этот файл с паролями не должен попадать в git.
val keystorePropertiesFile = rootProject.file("keystore.properties")
val keystoreProperties = Properties().apply {
    if (keystorePropertiesFile.exists()) {
        keystorePropertiesFile.inputStream().use { load(it) }
    }
}

android {
    namespace = "ru.alvenima.smetchik"
    compileSdk = 36

    defaultConfig {
        applicationId = "ru.alvenima.smetchik"
        minSdk = 24
        targetSdk = 36
        versionCode = 14
        versionName = "1.13"
    }

    signingConfigs {
        create("release") {
            require(keystorePropertiesFile.exists()) {
                "Не найден keystore.properties в корне проекта — без него нельзя собрать подписанный release."
            }
            listOf("storeFile", "storePassword", "keyAlias", "keyPassword").forEach { key ->
                require(!keystoreProperties.getProperty(key).isNullOrBlank()) {
                    "В keystore.properties нет поля $key"
                }
            }
            storeFile = rootProject.file(keystoreProperties.getProperty("storeFile"))
            storePassword = keystoreProperties.getProperty("storePassword")
            keyAlias = keystoreProperties.getProperty("keyAlias")
            keyPassword = keystoreProperties.getProperty("keyPassword")
        }
    }

    buildTypes {
        release {
            // Подписываем release тем же ключом из keystore.properties,
            // иначе Android Studio не может установить release-вариант.
            signingConfig = signingConfigs.getByName("release")
            isMinifyEnabled = false
            isShrinkResources = false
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

}

// После сборки release кладём рядом копию с понятным именем alvenima.apk
tasks.matching { it.name == "assembleRelease" }.configureEach {
    doLast {
        val dir = layout.buildDirectory.dir("outputs/apk/release").get().asFile
        val src = dir.resolve("app-release.apk")
        if (src.exists()) {
            src.copyTo(dir.resolve("alvenima.apk"), overwrite = true)
        }
    }
}
