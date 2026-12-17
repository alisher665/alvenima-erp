package ru.alvenima.smetchik;

import android.util.Log;
import android.Manifest;
import android.app.AlarmManager;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothSocket;
import android.app.Dialog;
import android.app.PendingIntent;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.RingtoneManager;
import android.media.MediaRecorder;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.text.InputType;
import android.util.Base64;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.JsPromptResult;
import android.webkit.JsResult;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebResourceRequest;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;
import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;



import org.json.JSONArray;
import org.json.JSONObject;
import org.vosk.Model;
import org.vosk.Recognizer;
import org.vosk.android.StorageService;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.function.Consumer;
import java.io.IOException;
import java.security.MessageDigest;
import java.text.SimpleDateFormat;
import java.util.Date;

public class MainActivity extends AppCompatActivity {

    private static final int REQUEST_AUDIO_PERMISSION = 101;
    private static final int REQUEST_NOTIFICATION_PERMISSION = 103;
    private static final int FILECHOOSER_RESULTCODE = 102;
    private static final int REQUEST_BARCODE_SCAN = 104;
    private static final int REQUEST_BLUETOOTH_PERMISSION = 105;
    private static final int REQUEST_CAMERA_PERMISSION = 106;
    private static final String TAG = "VoskDebug";

    private WebView webView;
    private WebAppInterface webAppInterface;

    private Model model;
    private Recognizer recognizer;
    private AudioRecord audioRecord;
    private Thread recordingThread;
    private boolean isRecording = false;
    private String lastRecognizedText = "";
    private String lastPartial = "";

    private TextToSpeech tts;
    private boolean isTtsReady = false;
    private String ttsStatus = "initializing";

    // Поле для колбэка выбора файла из WebView
    private ValueCallback<Uri[]> mFilePathCallback;

    // Ссылка на файл, куда камера запишет снимок (заполняется перед запуском камеры)
    private Uri pendingCameraUri;
    // Режим выбора фото: "camera" или "gallery" (обновляется из JS через мост)
    private String captureMode = "gallery";
    // Режим, который нужно запустить после выдачи разрешения на камеру.
    private String pendingCameraMode = null;

    // Облачные резервные копии
    private CloudBackupManager cloudBackupManager;


    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Uri soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
            if (soundUri == null) {
                soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            }

            NotificationChannel ch = new NotificationChannel(
                    "reminders", "Напоминания", NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription("Напоминания приложения");
            ch.enableVibration(true);
            ch.setVibrationPattern(new long[]{0, 400, 300, 400, 300, 400});

            AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build();
            ch.setSound(soundUri, attrs);

            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(ch);
            }
        }
    }


    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        cloudBackupManager = new CloudBackupManager(this);

        createNotificationChannel(); // Создаём канал уведомлений со звуком

        getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);




        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            getWindow().setStatusBarColor(Color.BLACK);
        }

        // Доступ проверяет license.js через https://api.alvenima.ru.
        // Старая проверка через Firebase удалена.
        initApp();
    }

    private void initApp() {
        // Запрос разрешения на уведомления (Android 13+)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(this, new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQUEST_NOTIFICATION_PERMISSION);
            }
        }

        // Инициализация TTS (Синтезатор речи)
        tts = new TextToSpeech(this, status -> {
            if (status == TextToSpeech.SUCCESS) {
                Locale ru = new Locale("ru", "RU");
                int result = tts.setLanguage(ru);

                if (result == TextToSpeech.LANG_MISSING_DATA || result == TextToSpeech.LANG_NOT_SUPPORTED) {
                    ttsStatus = "no_ru";
                    isTtsReady = false;
                    Log.e(TAG, "Русский язык не поддерживается TTS");
                } else {
                    Voice bestLocal = null;
                    Voice bestAny = null;

                    try {
                        if (tts.getVoices() != null) {
                            for (Voice v : tts.getVoices()) {
                                if (v.getLocale() == null ||
                                        !"ru".equals(v.getLocale().getLanguage())) {
                                    continue;
                                }

                                // Пропускаем голоса, для которых не скачаны данные
                                if (v.getFeatures() != null &&
                                        v.getFeatures().contains("notInstalled")) {
                                    continue;
                                }

                                if (bestAny == null || v.getQuality() > bestAny.getQuality()) {
                                    bestAny = v;
                                }

                                if (!v.isNetworkConnectionRequired()) {
                                    if (bestLocal == null || v.getQuality() > bestLocal.getQuality()) {
                                        bestLocal = v;
                                    }
                                }
                            }
                        }
                    } catch (Exception e) {
                        Log.e(TAG, "Не удалось получить голоса TTS", e);
                    }

                    // Сначала локальный голос — работает без интернета.
                    // Если локальных нет — берём любой, даже сетевой.
                    Voice chosen = bestLocal != null ? bestLocal : bestAny;

                    if (chosen != null) {
                        int voiceResult = tts.setVoice(chosen);
                        Log.d(TAG, "TTS голос: " + chosen.getName()
                                + ", quality=" + chosen.getQuality()
                                + ", network=" + chosen.isNetworkConnectionRequired()
                                + ", setVoice=" + voiceResult);
                    } else {
                        Log.w(TAG, "Русские голоса TTS не найдены, остаётся голос по умолчанию");
                    }

                    tts.setSpeechRate(0.95f);
                    tts.setPitch(1.0f);

                    isTtsReady = true;
                    ttsStatus = "ready";

                    tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                        @Override
                        public void onStart(String utteranceId) {}

                        @Override
                        public void onDone(String utteranceId) {
                            runOnUiThread(() -> {
                                if (webView != null) {
                                    webView.evaluateJavascript("onTtsDone();", null);
                                }
                            });
                        }

                        @Override
                        public void onError(String utteranceId) {
                            runOnUiThread(() -> {
                                if (webView != null) {
                                    webView.evaluateJavascript("onTtsDone();", null);
                                }
                            });
                        }
                    });
                }
            }
        });

        File installedModel = ComponentManager.get(this, null).voskModelDir();

        if (installedModel != null) {
            new Thread(() -> {
                try {
                    org.vosk.Model m = new org.vosk.Model(installedModel.getAbsolutePath());
                    this.model = m;
                    runOnUiThread(() -> {
                        if (webView != null) webView.evaluateJavascript("onModelLoaded()", null);
                    });
                } catch (Exception e) {
                    Log.e(TAG, "Не удалось загрузить скачанную модель", e);
                    runOnUiThread(() -> Toast.makeText(MainActivity.this,
                            "Скачанная модель повреждена, используется встроенная",
                            Toast.LENGTH_LONG).show());

                    StorageService.unpack(MainActivity.this, "vosk-model-small-ru-0.22off", "model",
                            (model) -> {
                                this.model = model;
                                runOnUiThread(() -> {
                                    if (webView != null) webView.evaluateJavascript("onModelLoaded()", null);
                                });
                            },
                            (exception) -> runOnUiThread(() -> Toast.makeText(MainActivity.this,
                                    "Ошибка загрузки модели: " + exception.getMessage(),
                                    Toast.LENGTH_LONG).show()));
                }
            }).start();
        } else {
            StorageService.unpack(this, "vosk-model-small-ru-0.22off", "model",
                    (model) -> {
                        this.model = model;
                        runOnUiThread(() -> {
                            if (webView != null) webView.evaluateJavascript("onModelLoaded()", null);
                        });
                    },
                    (exception) -> {
                        runOnUiThread(() -> Toast.makeText(MainActivity.this, "Ошибка загрузки модели: " + exception.getMessage(), Toast.LENGTH_LONG).show());
                    });
        }

        webView = new WebView(this);
        // Отладочный канал WebView принудительно закрыт: chrome://inspect
        // не должен открывать доступ к данным и JS-мосту. Для локальной
        // отладки включите его временно и не публикуйте такую сборку.
        WebSettings webSettings = webView.getSettings();
        webSettings.setJavaScriptEnabled(true);
        webSettings.setDomStorageEnabled(true);
        // Читать файлы из памяти приложения через file:// нельзя. Страницы
        // из assets при этом продолжают работать — это отдельное исключение.
        webSettings.setAllowFileAccess(false);
        // Нужно для fetch() из file:// к https://api.alvenima.ru.
        // Приложение загружает только локальные assets.
        webSettings.setAllowUniversalAccessFromFileURLs(true);
        webSettings.setCacheMode(WebSettings.LOAD_DEFAULT);
        webSettings.setDatabaseEnabled(true);

        // Одинаковое поведение на всех прошивках: без зума и без
        // «резинового» отскока страницы при протяжке пальцем.
        webSettings.setSupportZoom(false);
        webSettings.setBuiltInZoomControls(false);
        webSettings.setDisplayZoomControls(false);
        webSettings.setUseWideViewPort(false);
        webSettings.setLoadWithOverviewMode(false);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setHorizontalScrollBarEnabled(false);
        webView.setVerticalScrollBarEnabled(false);

        long lastUpdateTime = 0;
        try {
            lastUpdateTime = getPackageManager()
                    .getPackageInfo(getPackageName(), 0).lastUpdateTime;
        } catch (Exception ignored) {}

        SharedPreferences cachePrefs = getSharedPreferences("app_cache", MODE_PRIVATE);
        long clearedFor = cachePrefs.getLong("cache_cleared_for", 0);

        if (clearedFor != lastUpdateTime) {
            webView.clearCache(true);
            cachePrefs.edit().putLong("cache_cleared_for", lastUpdateTime).apply();
        }

        webAppInterface = new WebAppInterface();
        webView.addJavascriptInterface(webAppInterface, "AndroidApp");

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(() -> {
                    if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.RECORD_AUDIO)
                            == PackageManager.PERMISSION_GRANTED) {
                        request.grant(request.getResources());
                    } else {
                        ActivityCompat.requestPermissions(MainActivity.this,
                                new String[]{Manifest.permission.RECORD_AUDIO}, REQUEST_AUDIO_PERMISSION);
                        request.deny();
                    }
                });
            }

            @Override
            public boolean onJsAlert(WebView view, String url, String message, final JsResult result) {
                showStyledDialog("ALVENIMA", message, "ОК", null, false, null, value -> result.confirm());
                return true;
            }

            @Override
            public boolean onJsConfirm(WebView view, String url, String message, final JsResult result) {
                showStyledDialog("ALVENIMA", message, "ОК", "Отмена", false, null, value -> {
                    if (value != null) result.confirm(); else result.cancel();
                });
                return true;
            }

            @Override
            public boolean onJsPrompt(WebView view, String url, String message, String defaultValue,
                                      final JsPromptResult result) {
                showStyledDialog("ALVENIMA", message, "ОК", "Отмена", true, defaultValue, value -> {
                    if (value != null) result.confirm(value); else result.cancel();
                });
                return true;
            }

            @Override
            public boolean onShowFileChooser(WebView webView, ValueCallback<Uri[]> filePathCallback, FileChooserParams fileChooserParams) {
                // Дубликат запроса от WebView: не открываем камеру второй раз.
                if (mFilePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                    return true;
                }
                mFilePathCallback = filePathCallback;

                // Смотрим, какие типы файлов запросила страница (accept="image/*" или "video/*")
                String[] acceptTypes = fileChooserParams.getAcceptTypes();
                boolean wantsImage = false;
                boolean wantsVideo = false;
                boolean wantsJson = false;
                if (acceptTypes != null) {
                    for (String t : acceptTypes) {
                        if (t != null && t.contains("image")) wantsImage = true;
                        if (t != null && t.contains("video")) wantsVideo = true;
                        if (t != null && (t.contains("json") || t.contains("text/plain"))) wantsJson = true;
                    }
                }

                Intent intent;
                if (wantsJson) {
                    // Выбор файла резервной копии (.json)
                    intent = new Intent(Intent.ACTION_GET_CONTENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType("*/*");
                    intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"application/json", "text/plain"});
                } else if (wantsVideo) {
                    // Страница просит видео — камера в режиме видеосъёмки
                    intent = new Intent(MediaStore.ACTION_VIDEO_CAPTURE);
                } else if ("camera".equals(captureMode)) {
                    if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.CAMERA)
                            != PackageManager.PERMISSION_GRANTED) {
                        if (pendingCameraMode == null) {
                            pendingCameraMode = "camera";
                            ActivityCompat.requestPermissions(MainActivity.this,
                                    new String[]{Manifest.permission.CAMERA}, REQUEST_CAMERA_PERMISSION);
                        }
                        return true;
                    }
                    // Пользователь выбрал камеру — снимок в наш временный файл
                    try {
                        File photoFile = createCameraFile();
                        pendingCameraUri = FileProvider.getUriForFile(MainActivity.this,
                                getPackageName() + ".fileprovider", photoFile);
                        intent = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                        intent.putExtra(MediaStore.EXTRA_OUTPUT, pendingCameraUri);
                        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                    } catch (Exception e) {
                        // Если файл создать не удалось — отдаём стандартный выбор
                        Log.e(TAG, "Не удалось создать файл для снимка", e);
                        mFilePathCallback = null;
                        return false;
                    }
                } else {
                    // Пользователь выбрал галерею — системный выбор файла
                    intent = new Intent(Intent.ACTION_GET_CONTENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType("image/*");
                }


                try {
                    externalActivityActive = true;
                    startActivityForResult(intent, FILECHOOSER_RESULTCODE);
                } catch (Exception e) {
                    externalActivityActive = false;
                    mFilePathCallback = null;
                    return false;
                }
                return true;
            }
        });

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.US);
                String path = uri.getPath() == null ? "" : uri.getPath();

                // Собственные страницы из assets открываем внутри приложения.
                if ("file".equals(scheme) && path.startsWith("/android_asset/")) {
                    return false;
                }
                if ("about".equals(scheme)) {
                    return false;
                }

                // Всякую внешнюю ссылку открываем в системном браузере, а не в WebView
                // с JS-мостом AndroidApp: чужая страница не должна получать доступ
                // к методам приложения.
                if ("http".equals(scheme) || "https".equals(scheme)
                        || "mailto".equals(scheme) || "tel".equals(scheme)) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    } catch (Exception e) {
                        showToast("Не удалось открыть ссылку");
                    }
                }
                return true;
            }
        });
        setContentView(webView);
        webView.loadUrl("file:///android_asset/index.html");

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (siteOverlay != null) {
                    closeAlvenimaSiteOverlay();
                    return;
                }
                if (webView == null) {
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                    return;
                }

                webView.evaluateJavascript(
                        "(function(){ return window.handleAndroidBack ? window.handleAndroidBack() : false; })();",
                        value -> {
                            if (!"true".equals(value)) {
                                setEnabled(false);
                                getOnBackPressedDispatcher().onBackPressed();
                            }
                        }
                );
            }
        });
    }

    /**
     * Единый стиль для alert/confirm/prompt из WebView:
     * тёмная карточка, скруглённые углы, голубой акцент — как в приложении.
     */
    private void showStyledDialog(String title, String message, String positive,
                                  String negative, boolean prompt, String defaultValue,
                                  final Consumer<String> onResult) {
        int pad = dp(22);

        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(pad, pad, pad, dp(14));

        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.parseColor("#151515"));
        bg.setCornerRadius(dp(20));
        bg.setStroke(dp(1), Color.parseColor("#2e2e35"));
        box.setBackground(bg);

        TextView titleView = new TextView(this);
        titleView.setText(title.toUpperCase());
        titleView.setTextColor(Color.parseColor("#00c2ff"));
        titleView.setTextSize(12);
        titleView.setTypeface(Typeface.DEFAULT_BOLD);
        titleView.setLetterSpacing(0.12f);
        box.addView(titleView);

        TextView msg = new TextView(this);
        msg.setText(message == null ? "" : message);
        msg.setTextColor(Color.parseColor("#e8e8e8"));
        msg.setTextSize(16);
        msg.setLineSpacing(dp(3), 1f);
        LinearLayout.LayoutParams mp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        mp.topMargin = dp(12);
        box.addView(msg, mp);

        final EditText input;
        if (prompt) {
            input = new EditText(this);
            input.setText(defaultValue == null ? "" : defaultValue);
            input.setSingleLine(true);
            input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
            input.setTextColor(Color.parseColor("#e8e8e8"));
            input.setHintTextColor(Color.parseColor("#9ea7b3"));
            input.setTextSize(16);

            GradientDrawable inputBg = new GradientDrawable();
            inputBg.setColor(Color.parseColor("#1e1e1e"));
            inputBg.setCornerRadius(dp(12));
            inputBg.setStroke(dp(1), Color.parseColor("#2e2e35"));
            input.setBackground(inputBg);
            input.setPadding(dp(14), dp(10), dp(14), dp(10));

            LinearLayout.LayoutParams ip = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            ip.topMargin = dp(16);
            box.addView(input, ip);
        } else {
            input = null;
        }

        LinearLayout buttons = new LinearLayout(this);
        buttons.setOrientation(LinearLayout.HORIZONTAL);
        buttons.setGravity(Gravity.END);
        LinearLayout.LayoutParams bp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        bp.topMargin = dp(18);
        box.addView(buttons, bp);

        final Dialog dialog = new Dialog(this);
        dialog.requestWindowFeature(android.view.Window.FEATURE_NO_TITLE);

        if (negative != null) {
            TextView cancel = new TextView(this);
            cancel.setText(negative);
            cancel.setTextColor(Color.parseColor("#9ea7b3"));
            cancel.setTextSize(15);
            cancel.setPadding(dp(14), dp(10), dp(14), dp(10));
            cancel.setOnClickListener(v -> {
                dialog.dismiss();
                onResult.accept(null);
            });
            buttons.addView(cancel);
        }

        TextView ok = new TextView(this);
        ok.setText(positive);
        ok.setTextColor(Color.parseColor("#00c2ff"));
        ok.setTextSize(15);
        ok.setTypeface(Typeface.DEFAULT_BOLD);
        ok.setPadding(dp(14), dp(10), dp(14), dp(10));
        ok.setOnClickListener(v -> {
            String value = (prompt && input != null) ? input.getText().toString() : positive;
            dialog.dismiss();
            onResult.accept(value);
        });
        buttons.addView(ok);

        dialog.setContentView(box);
        dialog.setCancelable(false);

        if (dialog.getWindow() != null) {
            dialog.getWindow().setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
            WindowManager.LayoutParams lp = dialog.getWindow().getAttributes();
            lp.dimAmount = 0.65f;
            dialog.getWindow().setAttributes(lp);
            dialog.getWindow().addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);
            if (prompt) {
                dialog.getWindow().setSoftInputMode(
                        WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_VISIBLE);
            }
        }

        dialog.show();

        if (dialog.getWindow() != null) {
            int width = (int) (getResources().getDisplayMetrics().widthPixels * 0.88f);
            dialog.getWindow().setLayout(width, ViewGroup.LayoutParams.WRAP_CONTENT);
        }

        if (input != null) input.requestFocus();
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    // Создаёт временный файл в кэше приложения: cache/camera/JPEG_дата_время.jpg
    private File createCameraFile() throws IOException {
        String timeStamp = new SimpleDateFormat("yyyyMMdd_HHmmss").format(new Date());
        String fileName = "JPEG_" + timeStamp + "_";
        File cameraDir = new File(getCacheDir(), "camera");
        if (!cameraDir.exists()) cameraDir.mkdirs();
        return File.createTempFile(fileName, ".jpg", cameraDir);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQUEST_BARCODE_SCAN) {
            externalActivityActive = false;
            if (resultCode == RESULT_OK && data != null) {
                String code = data.getStringExtra(BarcodeScannerActivity.EXTRA_BARCODE);
                if (code != null && !code.trim().isEmpty() && webView != null) {
                    String js = "window.onBarcodeScanned && window.onBarcodeScanned("
                            + JSONObject.quote(code.trim()) + ");";
                    webView.evaluateJavascript(js, null);
                }
            } else if (webView != null) {
                webView.evaluateJavascript(
                        "window.onBarcodeScanCanceled && window.onBarcodeScanCanceled();", null);
            }
            return;
        }

        if (requestCode == FILECHOOSER_RESULTCODE) {
            externalActivityActive = false;
            if (mFilePathCallback == null) {
                super.onActivityResult(requestCode, resultCode, data);
                return;
            }

            Uri[] results = null;
            if (resultCode == RESULT_OK) {
                if (pendingCameraUri != null) {
                    // Основной сценарий: камера сохранила файл в EXTRA_OUTPUT
                    results = new Uri[]{pendingCameraUri};
                } else if (data != null && data.getData() != null) {
                    // Запасной сценарий: видео или миниатюра вернулись через data
                    results = new Uri[]{data.getData()};
                }
            }

            mFilePathCallback.onReceiveValue(results);
            mFilePathCallback = null;
            pendingCameraUri = null;
        } else {
            super.onActivityResult(requestCode, resultCode, data);
        }
    }

    private void callCloudJs(String fn, CloudBackupManager.Result result) {
        String js = "window." + fn + " && window." + fn + "("
                + (result.ok ? "true" : "false") + ","
                + JSONObject.quote(result.message == null ? "" : result.message) + ","
                + JSONObject.quote(result.data == null ? "" : result.data) + ");";
        runOnUiThread(() -> {
            if (webView != null) webView.evaluateJavascript(js, null);
        });
    }

    public class WebAppInterface {

        @JavascriptInterface
        public void createShortcut() {
            try {
                Intent shortcutIntent = new Intent(getApplicationContext(), MainActivity.class);
                shortcutIntent.setAction(Intent.ACTION_MAIN);

                Intent addIntent = new Intent();
                addIntent.putExtra(Intent.EXTRA_SHORTCUT_INTENT, shortcutIntent);
                addIntent.putExtra(Intent.EXTRA_SHORTCUT_NAME, "ALVENIMA");

                addIntent.putExtra(Intent.EXTRA_SHORTCUT_ICON_RESOURCE,
                        Intent.ShortcutIconResource.fromContext(getApplicationContext(), R.mipmap.ic_launcher));

                addIntent.setAction("com.android.launcher.action.INSTALL_SHORTCUT");
                getApplicationContext().sendBroadcast(addIntent);

                runOnUiThread(() -> Toast.makeText(MainActivity.this, "Ярлык создан", Toast.LENGTH_SHORT).show());
            } catch (Exception e) {
                runOnUiThread(() -> Toast.makeText(MainActivity.this, "Ошибка: " + e.getMessage(), Toast.LENGTH_LONG).show());
            }
        }

        @JavascriptInterface
        public void scanBarcode() {
            runOnUiThread(() -> {
                try {
                    Intent intent = new Intent(MainActivity.this, BarcodeScannerActivity.class);
                    externalActivityActive = true;
                    MainActivity.this.startActivityForResult(intent, REQUEST_BARCODE_SCAN);
                } catch (Exception e) {
                    externalActivityActive = false;
                    Toast.makeText(MainActivity.this,
                            "Не удалось открыть сканер: " + e.getMessage(),
                            Toast.LENGTH_LONG).show();
                }
            });
        }

        @JavascriptInterface
        public void cloudSaveConfig(String url, String login, String appPassword, String backupPassword) {
            new Thread(() -> callCloudJs("onCloudConfigResult",
                    cloudBackupManager.saveConfig(url, login, appPassword, backupPassword))).start();
        }

        @JavascriptInterface
        public void cloudTest() {
            new Thread(() -> callCloudJs("onCloudTestResult",
                    cloudBackupManager.testConnection())).start();
        }

        @JavascriptInterface
        public void cloudBackup(String json, boolean silent) {
            new Thread(() -> callCloudJs("onCloudBackupResult",
                    cloudBackupManager.backup(json, silent))).start();
        }

        @JavascriptInterface
        public void cloudListVersions() {
            new Thread(() -> callCloudJs("onCloudVersionsResult",
                    cloudBackupManager.listVersions())).start();
        }

        @JavascriptInterface
        public void cloudRestore(String name) {
            new Thread(() -> callCloudJs("onCloudRestoreResult",
                    cloudBackupManager.restore(name))).start();
        }

        @JavascriptInterface
        public void cloudDeleteVersion(String name) {
            new Thread(() -> callCloudJs("onCloudDeleteResult",
                    cloudBackupManager.deleteVersion(name))).start();
        }

        @JavascriptInterface
        public void cloudGetStatus() {
            new Thread(() -> callCloudJs("onCloudStatusResult",
                    cloudBackupManager.getStatus())).start();
        }

        @JavascriptInterface
        public void cloudClearConfig() {
            new Thread(() -> callCloudJs("onCloudClearResult",
                    cloudBackupManager.clearConfig())).start();
        }

        @JavascriptInterface
        public void setCaptureMode(String mode) {
            captureMode = mode;

            // WebView не открывает выбор файла без касания,
            // поэтому камеру и галерею запускаем напрямую из Java.
            if (!"camera".equals(mode) && !"gallery".equals(mode)) return;

            // Камера в манифесте объявлена, поэтому Android требует
            // разрешение на неё в рантайме. Иначе ACTION_IMAGE_CAPTURE
            // падает с SecurityException.
            if ("camera".equals(mode)
                    && ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.CAMERA)
                    != PackageManager.PERMISSION_GRANTED) {
                pendingCameraMode = mode;
                runOnUiThread(() -> ActivityCompat.requestPermissions(MainActivity.this,
                        new String[]{Manifest.permission.CAMERA}, REQUEST_CAMERA_PERMISSION));
                return;
            }

            if (mFilePathCallback != null) {
                try { mFilePathCallback.onReceiveValue(null); } catch (Exception ignored) {}
                mFilePathCallback = null;
            }

            mFilePathCallback = uris -> {
                mFilePathCallback = null;
                if (uris == null || uris.length == 0 || uris[0] == null) return;

                final Uri uri = uris[0];
                final String photoMode = mode;

                new Thread(() -> {
                    try {
                        File src = createCameraFile();
                        java.io.InputStream in = getContentResolver().openInputStream(uri);
                        if (in == null) return;
                        java.io.FileOutputStream out = new java.io.FileOutputStream(src);
                        byte[] buf = new byte[8192];
                        int n;
                        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                        in.close();
                        out.close();

                        android.graphics.BitmapFactory.Options bounds = new android.graphics.BitmapFactory.Options();
                        bounds.inJustDecodeBounds = true;
                        android.graphics.BitmapFactory.decodeFile(src.getAbsolutePath(), bounds);

                        int sample = 1;
                        int maxSide = Math.max(bounds.outWidth, bounds.outHeight);
                        while (maxSide / sample > 1400) sample *= 2;

                        android.graphics.BitmapFactory.Options opts = new android.graphics.BitmapFactory.Options();
                        opts.inSampleSize = sample;
                        android.graphics.Bitmap bmp = android.graphics.BitmapFactory.decodeFile(src.getAbsolutePath(), opts);
                        if (bmp == null) return;

                        int orientation = android.media.ExifInterface.ORIENTATION_NORMAL;
                        try {
                            android.media.ExifInterface exif = new android.media.ExifInterface(src.getAbsolutePath());
                            orientation = exif.getAttributeInt(
                                    android.media.ExifInterface.TAG_ORIENTATION,
                                    android.media.ExifInterface.ORIENTATION_NORMAL);
                        } catch (Exception ignored) {}

                        android.graphics.Matrix matrix = new android.graphics.Matrix();
                        if (orientation == android.media.ExifInterface.ORIENTATION_ROTATE_90) matrix.postRotate(90);
                        else if (orientation == android.media.ExifInterface.ORIENTATION_ROTATE_180) matrix.postRotate(180);
                        else if (orientation == android.media.ExifInterface.ORIENTATION_ROTATE_270) matrix.postRotate(270);
                        else if (orientation == android.media.ExifInterface.ORIENTATION_FLIP_HORIZONTAL) matrix.postScale(-1, 1);
                        else if (orientation == android.media.ExifInterface.ORIENTATION_FLIP_VERTICAL) matrix.postScale(1, -1);

                        if (!matrix.isIdentity()) {
                            android.graphics.Bitmap rotated = android.graphics.Bitmap.createBitmap(
                                    bmp, 0, 0, bmp.getWidth(), bmp.getHeight(), matrix, true);
                            if (rotated != bmp) bmp.recycle();
                            bmp = rotated;
                        }

                        float k = Math.min(1f, 1024f / Math.max(bmp.getWidth(), bmp.getHeight()));
                        if (k < 1f) {
                            android.graphics.Bitmap scaled = android.graphics.Bitmap.createScaledBitmap(
                                    bmp, Math.round(bmp.getWidth() * k), Math.round(bmp.getHeight() * k), true);
                            if (scaled != bmp) bmp.recycle();
                            bmp = scaled;
                        }

                        java.io.ByteArrayOutputStream bos = new java.io.ByteArrayOutputStream();
                        bmp.compress(android.graphics.Bitmap.CompressFormat.JPEG, 70, bos);
                        bmp.recycle();

                        String b64 = Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP);

                        // Временные файлы камеры больше не нужны — чистим папку
                        try {
                            File camDir = new File(getCacheDir(), "camera");
                            File[] olds = camDir.listFiles();
                            if (olds != null) {
                                for (File f : olds) f.delete();
                            }
                        } catch (Exception ignored) {}

                        String js = "(function(){var c=(document.getElementById('rep-caption')||{}).value||'';"
                                + "if(window.showReportPreview){showReportPreview('data:image/jpeg;base64," + b64 + "',c,'" + photoMode + "');}"
                                + "})();";

                        runOnUiThread(() -> {
                            if (webView != null) webView.evaluateJavascript(js, null);
                        });
                    } catch (Exception e) {
                        Log.e(TAG, "native photo", e);
                        runOnUiThread(() -> Toast.makeText(MainActivity.this, "Не удалось получить фото", Toast.LENGTH_SHORT).show());
                    }
                }).start();
            };

            try {
                Intent intent;
                if ("camera".equals(mode)) {
                    File photoFile = createCameraFile();
                    pendingCameraUri = FileProvider.getUriForFile(
                            MainActivity.this, getPackageName() + ".fileprovider", photoFile);
                    intent = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                    intent.putExtra(MediaStore.EXTRA_OUTPUT, pendingCameraUri);
                    intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                } else {
                    pendingCameraUri = null;
                    intent = new Intent(Intent.ACTION_GET_CONTENT);
                    intent.setType("image/*");
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                }
                externalActivityActive = true;
                startActivityForResult(intent, FILECHOOSER_RESULTCODE);
            } catch (Exception e) {
                externalActivityActive = false;
                Log.e(TAG, "setCaptureMode launch", e);
                mFilePathCallback = null;
                pendingCameraUri = null;
                runOnUiThread(() -> Toast.makeText(MainActivity.this, "Не удалось открыть камеру или галерею", Toast.LENGTH_SHORT).show());
            }
        }

        @JavascriptInterface
        public void setPocketMode(boolean on) {
            pocketModeActive = on;
        }

        @JavascriptInterface
        public String getComponents() {
            try {
                return ComponentManager.get(MainActivity.this, webView).getComponentsJson();
            } catch (Exception e) {
                Log.e(TAG, "getComponents", e);
                return "[]";
            }
        }

        @JavascriptInterface
        public boolean isModelReady() {
            return model != null;
        }

        @JavascriptInterface
        public boolean isModelLoading() {
            return modelLoading;
        }

        @JavascriptInterface
        public void preloadModel() {
            if (model == null && !modelLoading) loadVoskModel();
        }

        @JavascriptInterface
        public void restartApp() {
            try {
                Intent intent = getPackageManager().getLaunchIntentForPackage(getPackageName());
                if (intent != null) {
                    intent.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(intent);
                }
                finish();
            } catch (Exception e) {
                Log.e(TAG, "restartApp", e);
            }
        }

        @JavascriptInterface
        public void setComponentsWifiOnly(boolean on) {
            try {
                ComponentManager.get(MainActivity.this, webView).setWifiOnly(on);
            } catch (Exception e) {
                Log.e(TAG, "setComponentsWifiOnly", e);
            }
        }

        @JavascriptInterface
        public void setScreenBrightness(float value) {
            runOnUiThread(() -> {
                try {
                    android.view.WindowManager.LayoutParams lp = getWindow().getAttributes();
                    lp.screenBrightness = value;
                    getWindow().setAttributes(lp);
                } catch (Exception e) {
                    Log.e(TAG, "screen brightness", e);
                }
            });
        }

        @JavascriptInterface
        public void downloadComponent(String id) {
            try {
                ComponentManager.get(MainActivity.this, webView).download(id);
            } catch (Exception e) {
                Log.e(TAG, "downloadComponent", e);
            }
        }

        @JavascriptInterface
        public void removeComponent(String id) {
            try {
                ComponentManager.get(MainActivity.this, webView).remove(id);
            } catch (Exception e) {
                Log.e(TAG, "removeComponent", e);
            }
        }

        @JavascriptInterface
        public void saveBackupToDownloads(String jsonData, String fileName) {
            try {
                byte[] bytes = jsonData.getBytes("UTF-8");
                String savedPath = "";

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.MediaColumns.DISPLAY_NAME, fileName);
                    values.put(MediaStore.MediaColumns.MIME_TYPE, "application/json");
                    values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                    Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (uri == null) { notifyBackupResult(false, "Не удалось создать файл"); return; }
                    try (OutputStream outputStream = getContentResolver().openOutputStream(uri)) {
                        if (outputStream == null) { notifyBackupResult(false, "Поток пуст"); return; }
                        outputStream.write(bytes);
                        outputStream.flush();
                    }
                    savedPath = "Загрузки/" + fileName;
                } else {
                    File downloads = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                    if (!downloads.exists()) downloads.mkdirs();
                    File file = new File(downloads, fileName);
                    try (FileOutputStream fos = new FileOutputStream(file)) {
                        fos.write(bytes);
                        fos.flush();
                    }
                    android.media.MediaScannerConnection.scanFile(
                            MainActivity.this, new String[]{file.getAbsolutePath()},
                            new String[]{"application/json"}, null);
                    savedPath = file.getAbsolutePath();
                }
                notifyBackupResult(true, savedPath);
            } catch (Exception e) {
                Log.e(TAG, "saveBackupToDownloads error", e);
                notifyBackupResult(false, e.getMessage());
            }
        }

        private void notifyBackupResult(boolean ok, String info) {
            final String msg = ok ? ("Бэкап сохранён: " + info) : ("Ошибка бэкапа: " + info);
            showToast(msg);
            runOnUiThread(() -> {
                if (webView != null) {
                    webView.evaluateJavascript(
                            "if (window.onBackupSaved) window.onBackupSaved(" + ok + ", " + JSONObject.quote(info) + ");",
                            null);
                }
            });
        }

        @JavascriptInterface
        public void setAlarm(long timestamp, String text) {
            AlarmManager alarmManager = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
            Intent intent = new Intent(MainActivity.this, AlarmReceiver.class);
            intent.putExtra("message", text);
            intent.putExtra("timestamp", timestamp);

            int requestCode = (int) (timestamp / 1000);
            PendingIntent pendingIntent = PendingIntent.getBroadcast(MainActivity.this, requestCode, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

            SharedPreferences prefs = getSharedPreferences("AlarmsData", Context.MODE_PRIVATE);
            prefs.edit().putString(String.valueOf(timestamp), text).apply();

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                if (!alarmManager.canScheduleExactAlarms()) {
                    showToast("Разрешите точные будильники в настройках!");
                    Intent intentPerm = new Intent(android.provider.Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM);
                    startActivity(intentPerm);
                    return;
                }
            }

            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    AlarmManager.AlarmClockInfo info =
                            new AlarmManager.AlarmClockInfo(timestamp, null);
                    alarmManager.setAlarmClock(info, pendingIntent);
                } else {
                    alarmManager.setExact(AlarmManager.RTC_WAKEUP, timestamp, pendingIntent);
                }
                showToast("Напоминание установлено!");
            } catch (SecurityException e) {
                showToast("Ошибка: нет разрешения на будильник");
            }

        }

        @JavascriptInterface
        public String getTtsStatus() {
            return ttsStatus;
        }

        @JavascriptInterface
        public void openTtsSettings() {
            try {
                Intent intent = new Intent("com.android.settings.TTS_SETTINGS");
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(intent);
            } catch (Exception e) {
                try {
                    Intent intent = new Intent(android.provider.Settings.ACTION_SETTINGS);
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(intent);
                } catch (Exception ignored) {}
            }
        }

        @JavascriptInterface
        public void testTts() {
            if (isTtsReady && tts != null) {
                tts.speak("Проверка голоса", TextToSpeech.QUEUE_FLUSH, null, "TTS_TEST");
            } else {
                runOnUiThread(() -> Toast.makeText(MainActivity.this,
                        "Русский голос не установлен", Toast.LENGTH_LONG).show());
            }
        }

        @JavascriptInterface
        public int getStatusBarHeight() {
            try {
                int id = getResources().getIdentifier("status_bar_height", "dimen", "android");
                if (id > 0) return getResources().getDimensionPixelSize(id);
            } catch (Exception ignored) {}
            return 0;
        }

        @JavascriptInterface
        public void speak(String text) {
            if (isTtsReady && tts != null) {
                tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "TTS_ID");
            }
        }

        @JavascriptInterface
        public void vibrate(int ms) {
            try {
                android.os.Vibrator v =
                        (android.os.Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
                if (v == null || !v.hasVibrator()) return;

                int duration = Math.max(10, ms);

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    v.vibrate(android.os.VibrationEffect.createOneShot(
                            duration, android.os.VibrationEffect.DEFAULT_AMPLITUDE));
                } else {
                    v.vibrate(duration);
                }
            } catch (Exception e) {
                Log.e(TAG, "vibrate", e);
            }
        }

        @JavascriptInterface
        public void startVosk() {
            if (model == null) {
                if (!modelLoading) loadVoskModel();
                runOnUiThread(() -> Toast.makeText(MainActivity.this,
                        "Загружаю модель, повторите через пару секунд",
                        Toast.LENGTH_SHORT).show());
                return;
            }

            if (isRecording) return;

            if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(MainActivity.this, new String[]{Manifest.permission.RECORD_AUDIO}, REQUEST_AUDIO_PERMISSION);
                return;
            }

            try {
                recognizer = new Recognizer(model, 16000.0f);

                int bufferSize = AudioRecord.getMinBufferSize(16000, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT) * 2;
                audioRecord = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, 16000, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, bufferSize);

                if (audioRecord.getState() != AudioRecord.STATE_INITIALIZED) return;

                audioRecord.startRecording();
                isRecording = true;

                final AudioRecord localRecord = audioRecord;

                recordingThread = new Thread(() -> {
                    byte[] buffer = new byte[bufferSize];
                    while (isRecording) {
                        if (localRecord == null) break;

                        int bytesRead = localRecord.read(buffer, 0, buffer.length);
                        if (bytesRead > 0 && recognizer != null) {
                            String partial = extractTextFromJson(recognizer.getPartialResult());
                            if (!partial.isEmpty() && !partial.equals(lastPartial)) {
                                lastPartial = partial;
                                Log.d("VOICE", "partial: " + partial);
                                String js = "window.onVoicePartial(" + JSONObject.quote(partial) + ");";

                                runOnUiThread(() -> {
                                    if (webView != null) webView.evaluateJavascript(js, null);
                                });
                            }
                            if (recognizer.acceptWaveForm(buffer, bytesRead)) {
                                String result = recognizer.getResult();
                                String cleanText = extractTextFromJson(result);
                                if (!cleanText.isEmpty()) {
                                    sendTextToJS(cleanText);
                                }
                            }
                        }
                    }
                });
                recordingThread.start();

            } catch (Exception e) {
                e.printStackTrace();
            }
        }

        @JavascriptInterface
        public void stopVosk() {
            if (!isRecording) return;
            isRecording = false;
            lastPartial = "";

            try {
                if (recordingThread != null) {
                    recordingThread.join(400);
                    recordingThread = null;
                }

                if (audioRecord != null) {
                    try { audioRecord.stop(); } catch (Exception ignored) {}
                    try { audioRecord.release(); } catch (Exception ignored) {}
                    audioRecord = null;
                }

                if (recognizer != null) {
                    try {
                        String finalResult = recognizer.getFinalResult();
                        String cleanText = extractTextFromJson(finalResult);
                        if (!cleanText.isEmpty()) {
                            sendTextToJS(cleanText);
                        }
                    } catch (Exception ignored) {}

                    try { recognizer.close(); } catch (Exception ignored) {}
                    recognizer = null;
                }
            } catch (Exception e) {
                e.printStackTrace();
            }
        }

        @NonNull
        private String extractTextFromJson(String json) {
            try {
                JSONObject obj = new JSONObject(json);
                String text = obj.optString("text", "");
                if (text.isEmpty()) text = obj.optString("partial", "");
                return text.trim();
            } catch (Exception ignored) {
                return "";
            }
        }


        private void sendTextToJS(String text) {
            runOnUiThread(() -> {
                try {
                    if (webView != null) {
                        String js = String.format("window.handleVoiceInput(%s);", JSONObject.quote(text));
                        webView.evaluateJavascript(js, null);
                    }
                } catch (Exception e) {
                    e.printStackTrace();
                }
            });
        }

        @JavascriptInterface
        public String getDeviceId() {
            try {
                String id = Settings.Secure.getString(getContentResolver(), Settings.Secure.ANDROID_ID);
                return id == null ? "" : id;
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public String getAppVersion() {
            try {
                String v = getPackageManager()
                        .getPackageInfo(getPackageName(), 0).versionName;
                return v == null ? "" : v;
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public void openAlvenimaSite() {
            openAlvenimaSiteOverlay();
        }

        @JavascriptInterface
        public void checkForAppUpdate() {
            new Thread(() -> {
                JSONObject res = new JSONObject();
                HttpURLConnection conn = null;
                try {
                    String current = currentVersionName();
                    URL api = new URL("https://alvenima.ru/download/version.json");
                    conn = (HttpURLConnection) api.openConnection();
                    conn.setInstanceFollowRedirects(true);
                    conn.setConnectTimeout(20000);
                    conn.setReadTimeout(30000);
                    conn.setRequestProperty("Cache-Control", "no-cache");
                    conn.setRequestProperty("User-Agent", "ALVENIMA-Android");
                    int code = conn.getResponseCode();
                    if (code != 200) throw new IOException("Сервер ответил " + code);
                    String body = readHttpStream(conn.getInputStream());
                    JSONObject root = new JSONObject(body);
                    int serverCode = root.optInt("verCode", 0);
                    String latest = root.optString("verName", "");
                    String url = root.optString("url", "");
                    String digest = root.optString("sha256", "").trim();
                    if (serverCode <= 0 || latest.isEmpty() || url.isEmpty()) {
                        throw new IOException("Некорректный version.json");
                    }
                    if (!url.startsWith("https://alvenima.ru/download/")) {
                        throw new IOException("Недопустимый адрес обновления");
                    }
                    if (!digest.matches("[0-9a-fA-F]{64}")) {
                        throw new IOException("В version.json нет корректной контрольной суммы");
                    }
                    updateExpectedSha256 = digest.toLowerCase(Locale.US);
                    res.put("ok", true);
                    res.put("current", current);
                    res.put("latest", latest);
                    res.put("available", serverCode > currentVersionCode());
                    res.put("url", url);
                } catch (Exception e) {
                    try {
                        res = new JSONObject();
                        res.put("ok", false);
                        res.put("error", String.valueOf(e.getMessage()));
                    } catch (Exception ignored) {}
                } finally {
                    if (conn != null) conn.disconnect();
                }
                notifyUpdateCheck(res.toString());
            }).start();
        }

        @JavascriptInterface
        public void downloadAppUpdate(final String url) {
            if (updateDownloading) return;
            updateDownloading = true;
            new Thread(() -> {
                HttpURLConnection conn = null;
                File part = new File(getCacheDir(), "alvenima-update.apk.part");
                File out = new File(getCacheDir(), "alvenima-update.apk");
                try {
                    URL u = new URL(String.valueOf(url));
                    String host = u.getHost() == null ? "" : u.getHost().toLowerCase(Locale.US);
                    if (!"https".equalsIgnoreCase(u.getProtocol()) ||
                            !(host.equals("alvenima.ru") || host.equals("www.alvenima.ru")
                                    || host.equals("github.com") || host.endsWith(".githubusercontent.com"))) {
                        throw new IOException("Недопустимый адрес обновления");
                    }
                    if (part.exists()) part.delete();
                    if (out.exists()) out.delete();
                    conn = (HttpURLConnection) u.openConnection();
                    conn.setInstanceFollowRedirects(true);
                    conn.setConnectTimeout(20000);
                    conn.setReadTimeout(60000);
                    conn.setRequestProperty("User-Agent", "ALVENIMA-Android");
                    int code = conn.getResponseCode();
                    if (code != 200) throw new IOException("Сервер вернул " + code);
                    long total = -1;
                    String cl = conn.getHeaderField("Content-Length");
                    if (cl != null) {
                        try { total = Long.parseLong(cl.trim()); } catch (Exception ignored) {}
                    }
                    long read = 0;
                    long lastNotify = 0;
                    notifyUpdateProgress(0, 0, total);
                    try (InputStream in = conn.getInputStream();
                         FileOutputStream fos = new FileOutputStream(part)) {
                        byte[] buf = new byte[16384];
                        int n;
                        while ((n = in.read(buf)) != -1) {
                            fos.write(buf, 0, n);
                            read += n;
                            long now = System.currentTimeMillis();
                            if (now - lastNotify >= 300) {
                                lastNotify = now;
                                int pct = total > 0 ? (int) Math.min(100, read * 100 / total) : -1;
                                notifyUpdateProgress(pct, read, total);
                            }
                        }
                    }
                    if (total > 0 && read != total) throw new IOException("Файл загрузился не полностью");
                    String expected = updateExpectedSha256;
                    if (expected == null || expected.isEmpty()) {
                        throw new IOException("Нет контрольной суммы обновления — проверьте обновление ещё раз");
                    }
                    String actual = sha256(part);
                    if (!expected.equalsIgnoreCase(actual)) {
                        throw new IOException("Контрольная сумма обновления не совпадает");
                    }
                    if (!part.renameTo(out)) throw new IOException("Не удалось сохранить файл обновления");
                    updateApkFile = out;
                    notifyUpdateProgress(100, read, total);
                    notifyUpdateDownloaded(true, "");
                } catch (Exception e) {
                    try { if (part.exists()) part.delete(); } catch (Exception ignored) {}
                    notifyUpdateDownloaded(false, String.valueOf(e.getMessage()));
                } finally {
                    updateDownloading = false;
                    if (conn != null) conn.disconnect();
                }
            }).start();
        }

        @JavascriptInterface
        public void installAppUpdate() {
            runOnUiThread(() -> {
                File apk = (updateApkFile != null && updateApkFile.exists())
                        ? updateApkFile : new File(getCacheDir(), "alvenima-update.apk");
                if (!apk.exists() || apk.length() == 0) {
                    showToast("Обновление ещё не загружено");
                    return;
                }
                PackageInfo info = getPackageManager().getPackageArchiveInfo(apk.getAbsolutePath(), 0);
                if (info == null || !getPackageName().equals(info.packageName)) {
                    showToast("Файл обновления повреждён");
                    return;
                }
                if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
                    pendingUpdateInstall = true;
                    showToast("Разрешите установку приложений для ALVENIMA и вернитесь");
                    try {
                        startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                Uri.parse("package:" + getPackageName())));
                    } catch (Exception e) {
                        pendingUpdateInstall = false;
                        showToast("Не удалось открыть настройки разрешения");
                    }
                    return;
                }
                openUpdateInstaller(apk);
            });
        }

        @JavascriptInterface
        public boolean isDebugBuild() {
            try {
                return (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public void requestBluetoothPermission() {
            if (Build.VERSION.SDK_INT >= 31 &&
                    ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.BLUETOOTH_CONNECT)
                            != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(MainActivity.this,
                        new String[]{Manifest.permission.BLUETOOTH_CONNECT}, REQUEST_BLUETOOTH_PERMISSION);
            }
        }

        @JavascriptInterface
        public String listPairedPrinters() {
            JSONArray arr = new JSONArray();
            try {
                if (Build.VERSION.SDK_INT >= 31 &&
                        ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.BLUETOOTH_CONNECT)
                                != PackageManager.PERMISSION_GRANTED) {
                    return arr.toString();
                }
                BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
                if (adapter == null || !adapter.isEnabled()) return arr.toString();
                for (BluetoothDevice d : adapter.getBondedDevices()) {
                    JSONObject o = new JSONObject();
                    String name = "";
                    try { name = d.getName(); } catch (Exception ignored) {}
                    o.put("name", (name == null || name.isEmpty()) ? d.getAddress() : name);
                    o.put("address", d.getAddress());
                    arr.put(o);
                }
            } catch (Exception e) {
                Log.e(TAG, "listPairedPrinters: " + e.getMessage());
            }
            return arr.toString();
        }

        @JavascriptInterface
        public String getPrinterDiagnostics() {
            JSONObject o = new JSONObject();
            try {
                BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
                boolean perm = Build.VERSION.SDK_INT < 31 ||
                        ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.BLUETOOTH_CONNECT)
                                == PackageManager.PERMISSION_GRANTED;
                boolean enabled = false;
                if (adapter != null && perm) {
                    try { enabled = adapter.isEnabled(); } catch (Exception ignored) {}
                }
                o.put("sdk", Build.VERSION.SDK_INT);
                o.put("available", adapter != null);
                o.put("enabled", enabled);
                o.put("permission", perm);

                JSONArray arr = new JSONArray();
                if (adapter != null && enabled) {
                    for (BluetoothDevice d : adapter.getBondedDevices()) {
                        JSONObject p = new JSONObject();
                        String name = "";
                        try { name = d.getName(); } catch (Exception ignored) {}
                        p.put("name", (name == null || name.isEmpty()) ? d.getAddress() : name);
                        p.put("address", d.getAddress());
                        arr.put(p);
                    }
                }
                o.put("paired", arr);
                o.put("pairedCount", arr.length());
            } catch (Exception e) {
                try { o.put("error", String.valueOf(e.getMessage())); } catch (Exception ignored) {}
            }
            return o.toString();
        }

        @JavascriptInterface
        public void printReceipt(String text, String address) {
            if (text == null || text.isEmpty()) return;
            if (address == null || address.isEmpty()) {
                showToast("Принтер не выбран");
                notifyPrinterResult(false, "Принтер не выбран");
                return;
            }
            new Thread(() -> {
                BluetoothSocket socket = null;
                try {
                    if (Build.VERSION.SDK_INT >= 31 &&
                            ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.BLUETOOTH_CONNECT)
                                    != PackageManager.PERMISSION_GRANTED) {
                        showToast("Нет разрешения Bluetooth");
                        notifyPrinterResult(false, "Нет разрешения Bluetooth");
                        return;
                    }
                    BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
                    if (adapter == null || !adapter.isEnabled()) {
                        showToast("Bluetooth выключен");
                        notifyPrinterResult(false, "Bluetooth выключен");
                        return;
                    }
                    BluetoothDevice device = adapter.getRemoteDevice(address);
                    socket = device.createRfcommSocketToServiceRecord(
                            UUID.fromString("00001101-0000-1000-8000-00805F9B34FB"));
                    socket.connect();
                    OutputStream os = socket.getOutputStream();
                    os.write(new byte[]{0x1B, 0x40});             // ESC @ init
                    os.write(new byte[]{0x1B, 0x74, 0x11});       // code page 17 = CP866
                    os.write(new byte[]{0x1B, 0x61, 0x00});       // left align
                    os.write(text.getBytes("CP866"));
                    os.write(new byte[]{0x0A, 0x0A, 0x0A});
                    os.write(new byte[]{0x1D, 0x56, 0x42, 0x00}); // cut
                    os.flush();
                    showToast("Чек отправлен на печать");
                    notifyPrinterResult(true, "Чек отправлен на печать");
                } catch (Exception e) {
                    showToast("Ошибка печати: " + e.getMessage());
                    notifyPrinterResult(false, String.valueOf(e.getMessage()));
                } finally {
                    try { if (socket != null) socket.close(); } catch (Exception ignored) {}
                }
            }).start();
        }

        @JavascriptInterface
        public void savePdfAndOpen(String base64Image) {
            try {
                String base64Data = base64Image.substring(base64Image.indexOf(",") + 1);
                byte[] decodedBytes = Base64.decode(base64Data, Base64.DEFAULT);
                String fileName = "Чек_" + System.currentTimeMillis() + ".pdf";
                Uri uri = null;

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.MediaColumns.DISPLAY_NAME, fileName);
                    values.put(MediaStore.MediaColumns.MIME_TYPE, "application/pdf");
                    values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                    uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (uri != null) {
                        try (OutputStream outputStream = getContentResolver().openOutputStream(uri)) {
                            outputStream.write(decodedBytes);
                        }
                    }
                } else {
                    File file = new File(getCacheDir(), fileName);
                    try (FileOutputStream fos = new FileOutputStream(file)) {
                        fos.write(decodedBytes);
                    }
                    uri = FileProvider.getUriForFile(MainActivity.this,
                            getPackageName() + ".fileprovider", file);
                }

                if (uri != null) {
                    Intent intent = new Intent(Intent.ACTION_VIEW);
                    intent.setDataAndType(uri, "application/pdf");
                    intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(intent);
                } else {
                    showToast("Не удалось открыть PDF");
                }
            } catch (Exception e) {
                showToast("Ошибка при открытии PDF: " + e.getMessage());
            }
        }

        @JavascriptInterface
        public void savePdf(String base64Image) {
            try {
                String base64Data = base64Image.substring(base64Image.indexOf(",") + 1);
                byte[] decodedBytes = Base64.decode(base64Data, Base64.DEFAULT);
                String fileName = "Смета_" + System.currentTimeMillis() + ".pdf";

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.MediaColumns.DISPLAY_NAME, fileName);
                    values.put(MediaStore.MediaColumns.MIME_TYPE, "application/pdf");
                    values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                    Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (uri != null) {
                        try (OutputStream outputStream = getContentResolver().openOutputStream(uri)) {
                            outputStream.write(decodedBytes);
                            showToast("PDF сохранен в папку 'Загрузки'!");
                        }
                    }
                } else {
                    File file = new File(getExternalFilesDir(null), fileName);
                    try (FileOutputStream fos = new FileOutputStream(file)) {
                        fos.write(decodedBytes);
                        showToast("PDF сохранен: " + file.getAbsolutePath());
                    }
                }
            } catch (Exception e) {
                showToast("Ошибка при сохранении PDF: " + e.getMessage());
            }
        }

        @JavascriptInterface
        public void sharePdf(String base64Image) {
            try {
                String base64Data = base64Image.substring(base64Image.indexOf(",") + 1);
                byte[] decodedBytes = Base64.decode(base64Data, Base64.DEFAULT);

                File cachePath = new File(getCacheDir(), "Смета.pdf");
                try (FileOutputStream fos = new FileOutputStream(cachePath)) {
                    fos.write(decodedBytes);
                }

                Uri contentUri = FileProvider.getUriForFile(MainActivity.this,
                        getPackageName() + ".fileprovider", cachePath);

                Intent shareIntent = new Intent(Intent.ACTION_SEND);
                shareIntent.setType("application/pdf");
                shareIntent.putExtra(Intent.EXTRA_STREAM, contentUri);
                shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

                startActivity(Intent.createChooser(shareIntent, "Отправить смету"));
            } catch (Exception e) {
                showToast("Ошибка при отправке PDF: " + e.getMessage());
            }
        }

        @JavascriptInterface
        public void shareVideo(String base64Data, String fileName) {
            try {
                if (base64Data == null || base64Data.isEmpty()) {
                    showToast("Видео пустое, нечего отправлять");
                    return;
                }

                // Отрезаем префикс data:video/mp4;base64, если он есть
                String base64 = base64Data;
                int commaIndex = base64.indexOf(",");
                if (base64.startsWith("data:") && commaIndex != -1) {
                    base64 = base64.substring(commaIndex + 1);
                }

                byte[] bytes = Base64.decode(base64, Base64.DEFAULT);

                // Пишем во временный файл в кэше (он покрыт file_paths.xml)
                String safeName = (fileName != null && !fileName.isEmpty())
                        ? fileName
                        : "video_" + System.currentTimeMillis() + ".mp4";
                if (!safeName.endsWith(".mp4")) safeName = safeName + ".mp4";
                File videoFile = new File(getCacheDir(), safeName);
                try (FileOutputStream fos = new FileOutputStream(videoFile)) {
                    fos.write(bytes);
                }

                Uri contentUri = FileProvider.getUriForFile(MainActivity.this,
                        getPackageName() + ".fileprovider", videoFile);

                Intent shareIntent = new Intent(Intent.ACTION_SEND);
                shareIntent.setType("video/mp4");
                shareIntent.putExtra(Intent.EXTRA_STREAM, contentUri);
                shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

                startActivity(Intent.createChooser(shareIntent, "Отправить видео"));
            } catch (Exception e) {
                showToast("Ошибка при отправке видео: " + e.getMessage());
            }
        }

        // Фотоотчёты: картинки храним файлами в приватной папке приложения,
        // а в localStorage оставляем только имя файла.
        @JavascriptInterface
        public String saveReportImage(String dataUrl, String name) {
            try {
                if (dataUrl == null) return "";
                int comma = dataUrl.indexOf(',');
                if (comma < 0) return "";
                String head = dataUrl.substring(0, comma);
                if (!head.startsWith("data:image/")) return "";
                byte[] bytes = Base64.decode(dataUrl.substring(comma + 1), Base64.DEFAULT);
                String fileName = safeReportImageName(name);
                if (fileName.isEmpty()) {
                    fileName = "img_" + System.currentTimeMillis() + "_"
                            + Integer.toHexString(new java.util.Random().nextInt(0x100000)) + ".jpg";
                }
                File dir = reportImagesDir();
                File out = new File(dir, fileName);
                try (FileOutputStream fos = new FileOutputStream(out)) {
                    fos.write(bytes);
                }
                return fileName;
            } catch (Exception e) {
                Log.e(TAG, "saveReportImage", e);
                return "";
            }
        }

        @JavascriptInterface
        public String loadReportImage(String name) {
            try {
                String fileName = safeReportImageName(name);
                if (fileName.isEmpty()) return "";
                File f = new File(reportImagesDir(), fileName);
                if (!f.exists() || !f.isFile()) return "";
                java.io.ByteArrayOutputStream bos = new java.io.ByteArrayOutputStream();
                try (java.io.InputStream in = new java.io.FileInputStream(f)) {
                    byte[] buf = new byte[16384];
                    int n;
                    while ((n = in.read(buf)) != -1) bos.write(buf, 0, n);
                }
                return "data:image/jpeg;base64," + Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP);
            } catch (Exception e) {
                Log.e(TAG, "loadReportImage", e);
                return "";
            }
        }

        @JavascriptInterface
        public void deleteReportImage(String name) {
            try {
                String fileName = safeReportImageName(name);
                if (fileName.isEmpty()) return;
                File f = new File(reportImagesDir(), fileName);
                if (f.exists() && f.isFile()) f.delete();
            } catch (Exception e) {
                Log.e(TAG, "deleteReportImage", e);
            }
        }

        private File reportImagesDir() {
            File dir = new File(getFilesDir(), "report_images");
            if (!dir.exists()) dir.mkdirs();
            return dir;
        }

        private String safeReportImageName(String name) {
            if (name == null) return "";
            String n = name.trim();
            if (n.isEmpty() || n.length() > 80) return "";
            if (n.startsWith(".") || n.contains("..")) return "";
            if (!n.matches("[A-Za-z0-9._-]+")) return "";
            return n;
        }
    }

    private void showToast(final String message) {
        runOnUiThread(() -> Toast.makeText(MainActivity.this, message, Toast.LENGTH_LONG).show());
    }

    private void notifyPrinterResult(final boolean ok, final String message) {
        runOnUiThread(() -> {
            try {
                if (webView != null) {
                    String js = "if (window.onPrinterResult) window.onPrinterResult(" + ok + "," +
                            JSONObject.quote(message == null ? "" : message) + ");";
                    webView.evaluateJavascript(js, null);
                }
            } catch (Exception ignored) {}
        });
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, @NonNull String[] permissions, @NonNull int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQUEST_AUDIO_PERMISSION) {
            if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
                showToast("Микрофон разрешен!");
                if (webView != null) webView.evaluateJavascript("if (window.AndroidApp && window.AndroidApp.startVosk) window.AndroidApp.startVosk();", null);
            }
        } else if (requestCode == REQUEST_BLUETOOTH_PERMISSION) {
            boolean ok = grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED;
            showToast(ok ? "Bluetooth разрешён" : "Bluetooth запрещён");
            if (webView != null) {
                webView.evaluateJavascript(
                        "if (window.onBluetoothPermissionResult) window.onBluetoothPermissionResult(" + ok + ");", null);
            }
        } else if (requestCode == REQUEST_CAMERA_PERMISSION) {
            boolean ok = grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED;
            String mode = pendingCameraMode;
            pendingCameraMode = null;
            if (ok && mode != null) {
                if (webAppInterface != null) webAppInterface.setCaptureMode(mode);
            } else if (!ok) {
                if (mFilePathCallback != null) {
                    try { mFilePathCallback.onReceiveValue(null); } catch (Exception ignored) {}
                    mFilePathCallback = null;
                }
                showToast("Без разрешения на камеру снимок не сделать");
            }
        }
    }

    private final android.os.Handler modelUnloadHandler =
            new android.os.Handler(android.os.Looper.getMainLooper());

    private final Runnable modelUnloadTask = new Runnable() {
        @Override
        public void run() {
            unloadVoskModel();
        }
    };

    private boolean modelLoading = false;
    private boolean appIsVisible = true;
    // Пока открыта камера/галерея/сканер, модель Vosk не выгружаем.
    private boolean externalActivityActive = false;
    private volatile boolean updateDownloading = false;
    private File updateApkFile = null;
    // SHA-256 APK из version.json; сверяем его с загруженным файлом.
    private volatile String updateExpectedSha256 = "";
    private boolean pendingUpdateInstall = false;
    private LinearLayout siteOverlay = null;
    private WebView siteWebView = null;

    private String currentVersionName() {
        try {
            String v = getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
            return v == null ? "" : v;
        } catch (Exception e) {
            return "";
        }
    }

    private int currentVersionCode() {
        try {
            PackageInfo p = getPackageManager().getPackageInfo(getPackageName(), 0);
            if (Build.VERSION.SDK_INT >= 28) return (int) p.getLongVersionCode();
            return p.versionCode;
        } catch (Exception e) {
            return 0;
        }
    }

    private static String sha256(File file) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new java.io.FileInputStream(file)) {
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) != -1) {
                md.update(buf, 0, n);
            }
        }
        byte[] d = md.digest();
        StringBuilder sb = new StringBuilder(d.length * 2);
        for (byte b : d) {
            sb.append(Character.forDigit((b >> 4) & 0xF, 16));
            sb.append(Character.forDigit(b & 0xF, 16));
        }
        return sb.toString();
    }

    private static String readHttpStream(InputStream in) throws IOException {
        StringBuilder sb = new StringBuilder();
        try (BufferedReader r = new BufferedReader(new InputStreamReader(in, "UTF-8"))) {
            String line;
            while ((line = r.readLine()) != null) sb.append(line);
        }
        return sb.toString();
    }

    private int[] parseVersionNumbers(String v) {
        String s = v == null ? "" : v.trim();
        if (s.startsWith("v") || s.startsWith("V")) s = s.substring(1);
        String[] parts = s.split("[^0-9]+");
        List<Integer> nums = new ArrayList<>();
        for (String p : parts) {
            if (p.isEmpty()) continue;
            try { nums.add(Integer.parseInt(p)); } catch (Exception ignored) {}
        }
        int[] out = new int[nums.size()];
        for (int i = 0; i < out.length; i++) out[i] = nums.get(i);
        return out;
    }

    private boolean isVersionNewer(String latest, String current) {
        int[] a = parseVersionNumbers(latest);
        int[] b = parseVersionNumbers(current);
        int n = Math.max(a.length, b.length);
        for (int i = 0; i < n; i++) {
            int x = i < a.length ? a[i] : 0;
            int y = i < b.length ? b[i] : 0;
            if (x != y) return x > y;
        }
        return false;
    }

    private void openUpdateInstaller(File apk) {
        try {
            Uri uri = FileProvider.getUriForFile(MainActivity.this,
                    getPackageName() + ".fileprovider", apk);
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(uri, "application/vnd.android.package-archive");
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
        } catch (Exception e) {
            showToast("Не удалось открыть установщик: " + e.getMessage());
        }
    }

    private void notifyUpdateCheck(final String json) {
        runOnUiThread(() -> {
            try {
                if (webView != null) webView.evaluateJavascript(
                        "if (window.onUpdateCheckResult) window.onUpdateCheckResult(" + json + ");", null);
            } catch (Exception ignored) {}
        });
    }

    private void notifyUpdateProgress(final int percent, final long downloaded, final long total) {
        runOnUiThread(() -> {
            try {
                if (webView != null) webView.evaluateJavascript(
                        "if (window.onUpdateProgress) window.onUpdateProgress(" + percent + "," +
                                downloaded + "," + total + ");", null);
            } catch (Exception ignored) {}
        });
    }

    private void notifyUpdateDownloaded(final boolean ok, final String message) {
        runOnUiThread(() -> {
            try {
                if (webView != null) {
                    String js = "if (window.onUpdateDownloaded) window.onUpdateDownloaded(" + ok + "," +
                            JSONObject.quote(message == null ? "" : message) + ");";
                    webView.evaluateJavascript(js, null);
                }
            } catch (Exception ignored) {}
        });
    }

    private void openAlvenimaSiteOverlay() {
        runOnUiThread(() -> {
            if (siteOverlay != null) {
                if (siteWebView != null) siteWebView.loadUrl("https://alvenima.ru");
                return;
            }
            final LinearLayout root = new LinearLayout(this);
            root.setOrientation(LinearLayout.VERTICAL);
            root.setBackgroundColor(Color.parseColor("#0b0c10"));

            LinearLayout bar = new LinearLayout(this);
            bar.setOrientation(LinearLayout.HORIZONTAL);
            bar.setBackgroundColor(Color.parseColor("#151515"));
            bar.setGravity(Gravity.CENTER_VERTICAL);
            bar.setPadding(dp(10), 0, dp(10), 0);
            root.addView(bar, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, dp(56)));

            TextView close = new TextView(this);
            close.setText("✕ Закрыть");
            close.setTextColor(Color.parseColor("#00c2ff"));
            close.setTextSize(15);
            close.setTypeface(Typeface.DEFAULT_BOLD);
            close.setGravity(Gravity.CENTER);
            close.setPadding(dp(14), dp(8), dp(14), dp(8));
            GradientDrawable closeBg = new GradientDrawable();
            closeBg.setColor(Color.parseColor("#12212a"));
            closeBg.setCornerRadius(dp(10));
            closeBg.setStroke(dp(1), Color.parseColor("#2e4a5a"));
            close.setBackground(closeBg);
            close.setClickable(true);
            close.setOnClickListener(v -> closeAlvenimaSiteOverlay());
            bar.addView(close, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));

            TextView title = new TextView(this);
            title.setText("alvenima.ru");
            title.setTextColor(Color.parseColor("#ffffff"));
            title.setTextSize(16);
            title.setTypeface(Typeface.DEFAULT_BOLD);
            title.setGravity(Gravity.CENTER);
            bar.addView(title, new LinearLayout.LayoutParams(
                    0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

            WebView wv = new WebView(this);
            WebSettings ws = wv.getSettings();
            ws.setJavaScriptEnabled(true);
            ws.setDomStorageEnabled(true);
            ws.setCacheMode(WebSettings.LOAD_DEFAULT);
            wv.setWebViewClient(new WebViewClient());
            wv.setWebChromeClient(new WebChromeClient());
            wv.loadUrl("https://alvenima.ru");

            root.addView(wv, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

            siteWebView = wv;
            siteOverlay = root;
            addContentView(root, new ViewGroup.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        });
    }

    private void closeAlvenimaSiteOverlay() {
        runOnUiThread(() -> {
            if (siteOverlay == null) return;
            try {
                ViewGroup parent = (ViewGroup) siteOverlay.getParent();
                if (parent != null) parent.removeView(siteOverlay);
            } catch (Exception ignored) {}
            try {
                if (siteWebView != null) {
                    siteWebView.stopLoading();
                    siteWebView.loadUrl("about:blank");
                    siteWebView.destroy();
                }
            } catch (Exception ignored) {}
            siteWebView = null;
            siteOverlay = null;
        });
    }

    @Override
    protected void onResume() {
        super.onResume();
        appIsVisible = true;
        externalActivityActive = false;
        modelUnloadHandler.removeCallbacks(modelUnloadTask);
        if (model == null) loadVoskModel();
        if (pendingUpdateInstall) {
            if (Build.VERSION.SDK_INT < 26 || getPackageManager().canRequestPackageInstalls()) {
                pendingUpdateInstall = false;
                File apk = new File(getCacheDir(), "alvenima-update.apk");
                if (apk.exists()) openUpdateInstaller(apk);
            }
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        appIsVisible = false;
        modelUnloadHandler.removeCallbacks(modelUnloadTask);
        if (!externalActivityActive) {
            modelUnloadHandler.postDelayed(modelUnloadTask, 3 * 60 * 1000);
        }
    }

    @Override
    public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (!appIsVisible && !externalActivityActive &&
                level >= android.content.ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW) {
            modelUnloadHandler.removeCallbacks(modelUnloadTask);
            unloadVoskModel();
        }
    }

    private void loadVoskModel() {
        if (model != null || modelLoading) return;
        modelLoading = true;

        if (webView != null) {
            webView.evaluateJavascript(
                    "var s=document.getElementById('status');if(s)s.innerText='Загружаю модель...';",
                    null);
        }

        File installedModel = ComponentManager.get(this, null).voskModelDir();

        if (installedModel != null) {
            new Thread(() -> {
                try {
                    org.vosk.Model m = new org.vosk.Model(installedModel.getAbsolutePath());
                    this.model = m;
                    modelLoading = false;
                    runOnUiThread(() -> {
                        if (webView != null) webView.evaluateJavascript("onModelLoaded()", null);
                    });
                } catch (Exception e) {
                    Log.e(TAG, "Не удалось загрузить скачанную модель", e);
                    loadVoskFromAssets();
                }
            }).start();
        } else {
            loadVoskFromAssets();
        }
    }

    private void loadVoskFromAssets() {
        StorageService.unpack(this, "vosk-model-small-ru-0.22off", "model",
                (m) -> {
                    this.model = m;
                    modelLoading = false;
                    runOnUiThread(() -> {
                        if (webView != null) webView.evaluateJavascript("onModelLoaded()", null);
                    });
                },
                (exception) -> {
                    modelLoading = false;
                    runOnUiThread(() -> Toast.makeText(
                            MainActivity.this,
                            "Ошибка загрузки модели: " + exception.getMessage(),
                            Toast.LENGTH_LONG).show());
                });
    }

    private void unloadVoskModel() {
        if (isRecording || modelLoading) return;

        try {
            if (recognizer != null) {
                recognizer.close();
                recognizer = null;
            }
            if (model != null) {
                model.close();
                model = null;
            }
        } catch (Exception e) {
            e.printStackTrace();
        }
    }

    private boolean pocketModeActive = false;

    @Override
    public boolean onKeyDown(int keyCode, android.view.KeyEvent event) {
        if (pocketModeActive &&
                (keyCode == android.view.KeyEvent.KEYCODE_VOLUME_DOWN ||
                        keyCode == android.view.KeyEvent.KEYCODE_VOLUME_UP)) {

            pocketModeActive = false;

            if (webView != null) {
                webView.evaluateJavascript(
                        "if(window.onPocketKeyUnlock)window.onPocketKeyUnlock();", null);
            }
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        try {
            isRecording = false;
            if (audioRecord != null) {
                audioRecord.stop();
                audioRecord.release();
            }
            if (recognizer != null) recognizer.close();
            if (tts != null) {
                tts.stop();
                tts.shutdown();
            }
        } catch (Exception e) {
            e.printStackTrace();
        }
    }
}
