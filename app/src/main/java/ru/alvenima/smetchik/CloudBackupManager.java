package ru.alvenima.smetchik;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.security.SecureRandom;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Comparator;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.GZIPInputStream;
import java.util.zip.GZIPOutputStream;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.PBEKeySpec;
import javax.crypto.spec.SecretKeySpec;

import okhttp3.Credentials;
import okhttp3.MediaType;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.RequestBody;
import okhttp3.Response;
import okhttp3.ResponseBody;
import java.util.concurrent.TimeUnit;

/**
 * Резервные копии в личное облако через WebDAV.
 *
 * Формат файла:
 *   "ALV1" + salt(16) + iv(12) + AES-GCM(gzip(json))
 *
 * Пароли WebDAV и пароль шифрования хранятся в SharedPreferences
 * в зашифрованном виде через Android Keystore.
 */
public class CloudBackupManager {

    public static class Result {
        public final boolean ok;
        public final String message;
        public final String data;

        public Result(boolean ok, String message, String data) {
            this.ok = ok;
            this.message = message;
            this.data = data;
        }
    }

    private static final String PREFS = "cloud_backup";
    private static final String KEY_ALIAS = "alvenima_cloud_config";

    private static final String REMOTE_ROOT = "ALVENIMA";
    private static final String REMOTE_FOLDER = "ALVENIMA/backups";
    private static final int MAX_VERSIONS = 30;

    private static final int PBKDF2_ITERATIONS = 120000;
    private static final int SALT_LEN = 16;
    private static final int IV_LEN = 12;
    private static final byte[] MAGIC = new byte[]{'A', 'L', 'V', '1'};

    private static final Pattern RESPONSE_PATTERN = Pattern.compile(
            "<(?:[a-zA-Z0-9]+:)?response[^>]*>(.*?)</(?:[a-zA-Z0-9]+:)?response>",
            Pattern.DOTALL | Pattern.CASE_INSENSITIVE);

    private static final Pattern HREF_PATTERN = Pattern.compile(
            "<(?:[a-zA-Z0-9]+:)?href[^>]*>(.*?)</(?:[a-zA-Z0-9]+:)?href>",
            Pattern.DOTALL | Pattern.CASE_INSENSITIVE);

    private static final Pattern LENGTH_PATTERN = Pattern.compile(
            "<(?:[a-zA-Z0-9]+:)?getcontentlength[^>]*>(.*?)</(?:[a-zA-Z0-9]+:)?getcontentlength>",
            Pattern.DOTALL | Pattern.CASE_INSENSITIVE);

    private final Context context;
    private final SharedPreferences prefs;
    private final SecureRandom random = new SecureRandom();
    private final OkHttpClient http;

    public CloudBackupManager(Context context) {
        this.context = context.getApplicationContext();
        this.prefs = this.context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        this.http = new OkHttpClient.Builder()
                .connectTimeout(20, TimeUnit.SECONDS)
                .readTimeout(90, TimeUnit.SECONDS)
                .writeTimeout(90, TimeUnit.SECONDS)
                .followRedirects(true)
                .build();
    }

    /* ------------------------------------------------------------
       Настройки
       ------------------------------------------------------------ */

    public Result saveConfig(String url, String login, String appPassword, String backupPassword) {
        try {
            String u = normalizeUrl(url);
            String l = login == null ? "" : login.trim();
            String p = appPassword == null ? "" : appPassword;
            String bp = backupPassword == null ? "" : backupPassword;

            if (u.isEmpty()) return fail("Введите адрес облака");
            if (l.isEmpty()) return fail("Введите логин");
            if (p.isEmpty()) return fail("Введите пароль приложения");
            if (bp.length() < 6) return fail("Пароль шифрования — минимум 6 символов");

            prefs.edit()
                    .putString("url", encryptPref(u))
                    .putString("login", encryptPref(l))
                    .putString("app_password", encryptPref(p))
                    .putString("backup_password", encryptPref(bp))
                    .apply();

            return ok("Настройки сохранены", "");
        } catch (Exception e) {
            return fail("Не удалось сохранить настройки: " + e.getMessage());
        }
    }

    public Result getStatus() {
        try {
            JSONObject o = new JSONObject();
            o.put("configured", hasConfig());
            o.put("url", safeDecrypt("url"));
            o.put("login", safeDecrypt("login"));
            o.put("hasPassword", !safeDecrypt("app_password").isEmpty());
            o.put("hasBackupPassword", !safeDecrypt("backup_password").isEmpty());
            o.put("device", Build.MANUFACTURER + " " + Build.MODEL);
            o.put("lastBackup", prefs.getLong("last_backup", 0L));
            return ok("", o.toString());
        } catch (Exception e) {
            return fail("Ошибка настроек: " + e.getMessage());
        }
    }

    public Result clearConfig() {
        prefs.edit().clear().apply();
        return ok("Настройки облака удалены", "");
    }

    public boolean hasConfig() {
        return !safeDecrypt("url").isEmpty()
                && !safeDecrypt("login").isEmpty()
                && !safeDecrypt("app_password").isEmpty()
                && !safeDecrypt("backup_password").isEmpty();
    }

    /* ------------------------------------------------------------
       Проверка и копирование
       ------------------------------------------------------------ */

    public Result testConnection() {
        try {
            requireConfig();
            ensureFolder();
            propfind();
            return ok("Подключение работает", "");
        } catch (Exception e) {
            return fail(friendlyError(e));
        }
    }

    public Result backup(String json, boolean silent) {
        try {
            requireConfig();
            if (json == null || json.trim().isEmpty()) {
                return fail("Нет данных для копии");
            }

            String backupPassword = safeDecrypt("backup_password");
            if (backupPassword.isEmpty()) return fail("Не задан пароль шифрования");

            byte[] gz = gzip(json.getBytes(StandardCharsets.UTF_8));
            byte[] encrypted = encrypt(gz, backupPassword);

            String name = "alvenima_" +
                    new SimpleDateFormat("yyyy-MM-dd_HH-mm-ss", Locale.US).format(new Date()) +
                    ".json.enc";

            ensureFolder();
            put(folderUrl() + "/" + name, encrypted);

            prefs.edit().putLong("last_backup", System.currentTimeMillis()).apply();
            try { cleanupOld(); } catch (Exception ignored) {}

            return ok(silent ? "Копия создана" : "Сохранено в облако", name);
        } catch (Exception e) {
            return fail(friendlyError(e));
        }
    }

    public Result listVersions() {
        try {
            requireConfig();
            ensureFolder();

            List<Version> versions = listVersionsRaw();
            Collections.sort(versions, new Comparator<Version>() {
                @Override
                public int compare(Version a, Version b) {
                    return b.name.compareTo(a.name);
                }
            });

            JSONArray arr = new JSONArray();
            int limit = Math.min(versions.size(), MAX_VERSIONS);
            for (int i = 0; i < limit; i++) {
                Version v = versions.get(i);
                JSONObject o = new JSONObject();
                o.put("name", v.name);
                o.put("size", v.size);
                o.put("date", prettyDate(v.name));
                arr.put(o);
            }

            return ok("", arr.toString());
        } catch (Exception e) {
            return fail(friendlyError(e));
        }
    }

    public Result restore(String name) {
        try {
            requireConfig();
            String safe = safeVersionName(name);
            String backupPassword = safeDecrypt("backup_password");
            if (backupPassword.isEmpty()) return fail("Не задан пароль шифрования");

            ensureFolder();
            byte[] encrypted = get(folderUrl() + "/" + safe);
            byte[] gz = decrypt(encrypted, backupPassword);
            String json = new String(gunzip(gz), StandardCharsets.UTF_8);

            return ok("Копия расшифрована", json);
        } catch (Exception e) {
            return fail(friendlyError(e));
        }
    }

    public Result deleteVersion(String name) {
        try {
            requireConfig();
            String safe = safeVersionName(name);
            ensureFolder();
            delete(folderUrl() + "/" + safe);
            return ok("Версия удалена", "");
        } catch (Exception e) {
            return fail(friendlyError(e));
        }
    }

    /* ------------------------------------------------------------
       WebDAV
       ------------------------------------------------------------ */

    private void requireConfig() {
        if (!hasConfig()) {
            throw new IllegalStateException("Сначала настройте облако");
        }
    }

    private String baseUrl() {
        String u = safeDecrypt("url").trim();
        while (u.endsWith("/")) u = u.substring(0, u.length() - 1);
        if (!u.startsWith("https://")) {
            throw new IllegalStateException("Нужен адрес https://");
        }
        return u;
    }

    private String folderUrl() {
        return baseUrl() + "/" + REMOTE_FOLDER;
    }

    private void ensureFolder() throws Exception {
        mkcol(baseUrl() + "/" + REMOTE_ROOT);
        mkcol(folderUrl());
    }

    private void mkcol(String url) throws Exception {
        HttpResult r = request("MKCOL", url, null, null, null);
        int code = r.code;

        if (code == 201 || code == 200 || code == 204 || code == 405) {
            return;
        }
        if (code == 401 || code == 403) {
            throw new IllegalStateException("Неверный логин или пароль приложения");
        }
        if (code == 409) {
            throw new IllegalStateException("Не удалось создать папку в облаке");
        }
        if (code >= 400) {
            throw new IllegalStateException("Облако ответило: HTTP " + code);
        }
    }

    private String propfind() throws Exception {
        String body = "<?xml version=\"1.0\" encoding=\"utf-8\"?>"
                + "<d:propfind xmlns:d=\"DAV:\">"
                + "<d:prop><d:getcontentlength/><d:getlastmodified/></d:prop>"
                + "</d:propfind>";

        HttpResult r = request("PROPFIND", folderUrl() + "/",
                body.getBytes(StandardCharsets.UTF_8),
                "application/xml; charset=utf-8", "1");

        if (r.code == 207 || r.code == 200) return r.text;
        if (r.code == 401 || r.code == 403) {
            throw new IllegalStateException("Неверный логин или пароль приложения");
        }
        if (r.code == 404) {
            throw new IllegalStateException("Папка копий не найдена");
        }
        throw new IllegalStateException("Облако ответило: HTTP " + r.code);
    }

    private void put(String url, byte[] data) throws Exception {
        HttpResult r = request("PUT", url, data, "application/octet-stream", null);
        int code = r.code;

        if (code == 200 || code == 201 || code == 204) return;
        if (code == 401 || code == 403) {
            throw new IllegalStateException("Неверный логин или пароль приложения");
        }
        throw new IllegalStateException("Не удалось загрузить копию: HTTP " + code);
    }

    private byte[] get(String url) throws Exception {
        HttpResult r = request("GET", url, null, null, null);
        int code = r.code;

        if (code == 200) return r.bytes;
        if (code == 404) {
            throw new IllegalStateException("Копия не найдена");
        }
        if (code == 401 || code == 403) {
            throw new IllegalStateException("Неверный логин или пароль приложения");
        }
        throw new IllegalStateException("Не удалось скачать копию: HTTP " + code);
    }

    private void delete(String url) throws Exception {
        HttpResult r = request("DELETE", url, null, null, null);
        int code = r.code;

        if (code == 200 || code == 204 || code == 404) return;
        if (code == 401 || code == 403) {
            throw new IllegalStateException("Неверный логин или пароль приложения");
        }
        throw new IllegalStateException("Не удалось удалить копию: HTTP " + code);
    }

    private HttpResult request(String method, String url,
                               byte[] body, String contentType, String depth) throws Exception {
        RequestBody requestBody = null;

        if (body != null) {
            MediaType type = contentType == null ? null : MediaType.parse(contentType);
            requestBody = RequestBody.create(body, type);
        } else if ("MKCOL".equals(method) || "PROPFIND".equals(method)) {
            requestBody = RequestBody.create(new byte[0], null);
        }

        Request.Builder builder = new Request.Builder()
                .url(url)
                .method(method, requestBody)
                .header("User-Agent", "AlvenimaBackup/1.0")
                .header("Accept", "*/*")
                .header("Authorization", Credentials.basic(
                        safeDecrypt("login"), safeDecrypt("app_password")));

        if (depth != null) builder.header("Depth", depth);

        try (Response response = http.newCall(builder.build()).execute()) {
            HttpResult result = new HttpResult();
            result.code = response.code();

            ResponseBody responseBody = response.body();
            if (responseBody != null) {
                result.bytes = responseBody.bytes();
                result.text = new String(result.bytes, StandardCharsets.UTF_8);
            } else {
                result.bytes = new byte[0];
                result.text = "";
            }

            return result;
        }
    }

    private static class HttpResult {
        int code;
        String text;
        byte[] bytes;
    }

    private List<Version> listVersionsRaw() throws Exception {
        String xml = propfind();
        List<Version> result = new ArrayList<>();

        Matcher rm = RESPONSE_PATTERN.matcher(xml);
        while (rm.find()) {
            String block = rm.group(1);

            Matcher hm = HREF_PATTERN.matcher(block);
            if (!hm.find()) continue;

            String href = decodeXml(hm.group(1)).trim();
            try {
                href = URLDecoder.decode(href, "UTF-8");
            } catch (Exception ignored) {}

            int slash = href.lastIndexOf('/');
            String name = slash >= 0 ? href.substring(slash + 1) : href;
            if (!name.endsWith(".enc")) continue;

            long size = 0;
            Matcher lm = LENGTH_PATTERN.matcher(block);
            if (lm.find()) {
                try { size = Long.parseLong(lm.group(1).trim()); } catch (Exception ignored) {}
            }

            result.add(new Version(name, size));
        }

        return result;
    }

    private void cleanupOld() throws Exception {
        List<Version> versions = listVersionsRaw();
        Collections.sort(versions, new Comparator<Version>() {
            @Override
            public int compare(Version a, Version b) {
                return b.name.compareTo(a.name);
            }
        });

        for (int i = MAX_VERSIONS; i < versions.size(); i++) {
            try {
                delete(folderUrl() + "/" + versions.get(i).name);
            } catch (Exception ignored) {}
        }
    }

    private static class Version {
        final String name;
        final long size;

        Version(String name, long size) {
            this.name = name;
            this.size = size;
        }
    }

    /* ------------------------------------------------------------
       Шифрование
       ------------------------------------------------------------ */

    private byte[] encrypt(byte[] plain, String password) throws Exception {
        byte[] salt = new byte[SALT_LEN];
        byte[] iv = new byte[IV_LEN];
        random.nextBytes(salt);
        random.nextBytes(iv);

        SecretKey key = deriveKey(password, salt);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, key, new GCMParameterSpec(128, iv));
        byte[] encrypted = cipher.doFinal(plain);

        ByteArrayOutputStream out = new ByteArrayOutputStream();
        out.write(MAGIC);
        out.write(salt);
        out.write(iv);
        out.write(encrypted);
        return out.toByteArray();
    }

    private byte[] decrypt(byte[] data, String password) throws Exception {
        int min = MAGIC.length + SALT_LEN + IV_LEN + 16;
        if (data == null || data.length < min) {
            throw new IllegalStateException("Файл копии повреждён");
        }

        for (int i = 0; i < MAGIC.length; i++) {
            if (data[i] != MAGIC[i]) {
                throw new IllegalStateException("Это не файл копии ALVENIMA");
            }
        }

        int pos = MAGIC.length;
        byte[] salt = Arrays.copyOfRange(data, pos, pos + SALT_LEN);
        pos += SALT_LEN;
        byte[] iv = Arrays.copyOfRange(data, pos, pos + IV_LEN);
        pos += IV_LEN;
        byte[] encrypted = Arrays.copyOfRange(data, pos, data.length);

        SecretKey key = deriveKey(password, salt);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, iv));
        return cipher.doFinal(encrypted);
    }

    private SecretKey deriveKey(String password, byte[] salt) throws Exception {
        SecretKeyFactory factory;
        try {
            factory = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256");
        } catch (Exception e) {
            factory = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA1");
        }

        PBEKeySpec spec = new PBEKeySpec(password.toCharArray(), salt,
                PBKDF2_ITERATIONS, 256);
        byte[] key = factory.generateSecret(spec).getEncoded();
        spec.clearPassword();
        return new SecretKeySpec(key, "AES");
    }

    private byte[] gzip(byte[] data) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (GZIPOutputStream gz = new GZIPOutputStream(out)) {
            gz.write(data);
        }
        return out.toByteArray();
    }

    private byte[] gunzip(byte[] data) throws Exception {
        try (GZIPInputStream gz = new GZIPInputStream(new ByteArrayInputStream(data));
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192];
            int n;
            while ((n = gz.read(buffer)) > 0) out.write(buffer, 0, n);
            return out.toByteArray();
        }
    }

    /* ------------------------------------------------------------
       Пароли настроек через Android Keystore
       ------------------------------------------------------------ */

    private String encryptPref(String value) throws Exception {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey());
        byte[] iv = cipher.getIV();
        byte[] encrypted = cipher.doFinal(value.getBytes(StandardCharsets.UTF_8));

        ByteArrayOutputStream out = new ByteArrayOutputStream();
        out.write(iv);
        out.write(encrypted);
        return Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
    }

    private String decryptPref(String value) throws Exception {
        byte[] data = Base64.decode(value, Base64.NO_WRAP);
        if (data.length < IV_LEN + 16) throw new IllegalStateException("Повреждённые настройки");

        byte[] iv = Arrays.copyOfRange(data, 0, IV_LEN);
        byte[] encrypted = Arrays.copyOfRange(data, IV_LEN, data.length);

        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, getOrCreateKey(), new GCMParameterSpec(128, iv));
        return new String(cipher.doFinal(encrypted), StandardCharsets.UTF_8);
    }

    private SecretKey getOrCreateKey() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);

        if (ks.containsAlias(KEY_ALIAS)) {
            KeyStore.Entry entry = ks.getEntry(KEY_ALIAS, null);
            if (entry instanceof KeyStore.SecretKeyEntry) {
                return ((KeyStore.SecretKeyEntry) entry).getSecretKey();
            }
        }

        KeyGenerator kg = KeyGenerator.getInstance(
                KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        kg.init(new KeyGenParameterSpec.Builder(
                KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build());

        return kg.generateKey();
    }

    private String safeDecrypt(String key) {
        String value = prefs.getString(key, "");
        if (value == null || value.isEmpty()) return "";
        try {
            return decryptPref(value);
        } catch (Exception e) {
            return "";
        }
    }

    /* ------------------------------------------------------------
       Утилиты
       ------------------------------------------------------------ */

    private String normalizeUrl(String url) {
        String u = url == null ? "" : url.trim();
        if (u.isEmpty()) return "";
        if (!u.startsWith("http://") && !u.startsWith("https://")) {
            u = "https://" + u;
        }
        while (u.endsWith("/")) u = u.substring(0, u.length() - 1);
        if (!u.startsWith("https://")) {
            throw new IllegalStateException("Нужен адрес https://");
        }
        return u;
    }

    private String safeVersionName(String name) {
        String n = name == null ? "" : name.trim();
        if (n.isEmpty() || n.contains("/") || n.contains("\\")
                || n.contains("..") || !n.endsWith(".enc")) {
            throw new IllegalStateException("Некорректное имя копии");
        }
        return n;
    }

    private String prettyDate(String name) {
        String base = name.replace("alvenima_", "").replace(".json.enc", "");
        try {
            Date d = new SimpleDateFormat("yyyy-MM-dd_HH-mm-ss", Locale.US).parse(base);
            if (d != null) {
                return new SimpleDateFormat("dd.MM.yyyy HH:mm", Locale.getDefault()).format(d);
            }
        } catch (Exception ignored) {}
        return base;
    }

    private static String decodeXml(String s) {
        return s.replace("&amp;", "&")
                .replace("&lt;", "<")
                .replace("&gt;", ">")
                .replace("&quot;", "\"")
                .replace("&#39;", "'");
    }

    private static String readAll(InputStream is) throws Exception {
        if (is == null) return "";
        StringBuilder sb = new StringBuilder();
        try (BufferedReader br = new BufferedReader(
                new InputStreamReader(is, StandardCharsets.UTF_8))) {
            String line;
            while ((line = br.readLine()) != null) sb.append(line).append('\n');
        }
        return sb.toString();
    }

    private static byte[] readAllBytes(InputStream is) throws Exception {
        if (is == null) return new byte[0];
        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192];
            int n;
            while ((n = is.read(buffer)) > 0) out.write(buffer, 0, n);
            return out.toByteArray();
        }
    }

    private String friendlyError(Exception e) {
        String m = e.getMessage();
        if (m == null || m.isEmpty()) m = "Неизвестная ошибка";
        if (m.contains("401") || m.contains("403")) return "Неверный логин или пароль приложения";
        if (m.contains("UnknownHost")) return "Нет связи с облаком. Проверьте интернет и адрес.";
        if (m.contains("SSL") || m.contains("Certificate")) return "Ошибка защищённого соединения";
        return m;
    }

    private static Result ok(String message, String data) {
        return new Result(true, message, data);
    }

    private static Result fail(String message) {
        return new Result(false, message, "");
    }
}
