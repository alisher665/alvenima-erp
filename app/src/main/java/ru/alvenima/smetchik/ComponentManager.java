package ru.alvenima.smetchik;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.NetworkCapabilities;
import android.webkit.WebView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

public class ComponentManager {

    public static final String VOSK_ID = "vosk-ru";
    public static final String VOSK_VERSION = "0.22";
    public static final long VOSK_SIZE = 87100000L;

    private static final String VOSK_URL =
            "https://disk.yandex.ru/d/qHsTWpbcB_nMDw";

    private static ComponentManager instance;

    private final Context context;
    private WebView webView;

    private boolean wifiOnly = true;
    private volatile boolean downloading = false;
    private volatile int progress = 0;

    public ComponentManager(Context context, WebView webView) {
        this.context = context.getApplicationContext();
        this.webView = webView;
    }

    public static synchronized ComponentManager get(Context context, WebView webView) {
        if (instance == null) {
            instance = new ComponentManager(context, webView);
        }
        if (webView != null) instance.webView = webView;
        return instance;
    }

    public void setWifiOnly(boolean value) { this.wifiOnly = value; }
    public boolean isWifiOnly() { return wifiOnly; }

    public String getComponentsJson() {
        JSONArray arr = new JSONArray();
        try { arr.put(voskJson()); } catch (Exception ignored) {}
        return arr.toString();
    }

    private JSONObject voskJson() throws Exception {
        JSONObject o = new JSONObject();
        o.put("id", VOSK_ID);
        o.put("title", "Русская модель распознавания");
        o.put("description", "Голосовые команды без интернета");
        o.put("size", VOSK_SIZE);
        o.put("version", VOSK_VERSION);
        o.put("progress", progress);
        o.put("state", voskState());
        return o;
    }

    private String voskState() {
        if (downloading) return "downloading";
        if (isVoskInstalled()) return "installed";
        if (isVoskInAssets()) return "builtin";
        return "not_installed";
    }

    public boolean isVoskInstalled() {
        File dir = new File(context.getFilesDir(),
                "components/" + VOSK_ID + "/" + VOSK_VERSION);
        String[] files = dir.list();
        return dir.isDirectory() && files != null && files.length > 0;
    }

    public boolean isVoskInAssets() {
        try {
            String[] list = context.getAssets().list("vosk-model-small-ru-0.22off");
            return list != null && list.length > 0;
        } catch (Exception e) {
            return false;
        }
    }

    public File voskModelDir() {
        File dir = new File(context.getFilesDir(),
                "components/" + VOSK_ID + "/" + VOSK_VERSION);
        return dir.isDirectory() ? dir : null;
    }

    public void download(String id) {
        if (!VOSK_ID.equals(id) || downloading) return;

        if (wifiOnly && !isOnWifi()) {
            sendState("error", "Включите Wi-Fi или отключите ограничение в настройках");
            return;
        }

        downloading = true;
        progress = 0;
        sendState("downloading", "");

        new Thread(() -> {
            File zipFile = new File(context.getCacheDir(), "vosk_model.zip");
            File tmpDir = new File(context.getCacheDir(), "vosk_tmp");
            HttpURLConnection conn = null;

            try {
                deleteRecursive(tmpDir);
                tmpDir.mkdirs();

                conn = openConnection(VOSK_URL);
                int total = conn.getContentLength();
                InputStream in = conn.getInputStream();
                FileOutputStream out = new FileOutputStream(zipFile);

                byte[] buffer = new byte[8192];
                long read = 0;
                int n;
                int lastPct = -1;

                while ((n = in.read(buffer)) > 0) {
                    out.write(buffer, 0, n);
                    read += n;
                    if (total > 0) {
                        int pct = (int) (read * 100 / total);
                        if (pct != lastPct) {
                            lastPct = pct;
                            progress = pct;
                            sendProgress(pct);
                        }
                    }
                }

                out.close();
                in.close();
                if (conn != null) conn.disconnect();

                unzipStripRoot(zipFile, tmpDir);

                File target = new File(context.getFilesDir(),
                        "components/" + VOSK_ID + "/" + VOSK_VERSION);

                deleteRecursive(target);
                File parent = target.getParentFile();
                if (parent != null) parent.mkdirs();

                if (!tmpDir.renameTo(target)) {
                    copyDir(tmpDir, target);
                    deleteRecursive(tmpDir);
                }

                zipFile.delete();

                downloading = false;
                progress = 100;
                sendState("installed", "");

            } catch (Exception e) {
                downloading = false;
                sendState("error", e.getMessage() == null ? "Ошибка загрузки" : e.getMessage());
            }
        }).start();
    }

    private HttpURLConnection openConnection(String urlStr) throws Exception {
        String target = urlStr;

        if (urlStr.contains("disk.yandex") || urlStr.contains("yadi.sk")) {
            target = resolveYandex(urlStr);
        }

        HttpURLConnection c = (HttpURLConnection) new URL(target).openConnection();
        c.setConnectTimeout(60000);
        c.setReadTimeout(60000);
        c.setInstanceFollowRedirects(true);
        c.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 12)");
        c.connect();

        String type = c.getContentType();
        if (type != null && type.toLowerCase().contains("text/html")) {
            InputStream in = c.getInputStream();
            String html = readAll(in);
            in.close();

            String confirm = findInputValue(html, "confirm");
            String uuid = findInputValue(html, "uuid");
            String fileId = findInputValue(html, "id");
            String export = findInputValue(html, "export");

            if (confirm != null && uuid != null && fileId != null) {
                String direct = "https://drive.usercontent.google.com/download?id=" + fileId
                        + "&export=" + (export == null ? "download" : export)
                        + "&confirm=" + confirm
                        + "&uuid=" + uuid;

                HttpURLConnection c2 = (HttpURLConnection) new URL(direct).openConnection();
                c2.setConnectTimeout(60000);
                c2.setReadTimeout(60000);
                c2.setInstanceFollowRedirects(true);
                c2.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 12)");
                c2.connect();
                return c2;
            }

            throw new Exception("Сервер вернул страницу вместо файла");
        }

        return c;
    }

    private String resolveYandex(String publicUrl) throws Exception {
        String api = "https://cloud-api.yandex.net/v1/disk/public/resources/download?public_key="
                + java.net.URLEncoder.encode(publicUrl, "UTF-8");

        HttpURLConnection c = (HttpURLConnection) new URL(api).openConnection();
        c.setConnectTimeout(60000);
        c.setReadTimeout(60000);
        c.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 12)");
        c.connect();

        InputStream in = c.getInputStream();
        String json = readAll(in);
        in.close();
        c.disconnect();

        try {
            JSONObject o = new JSONObject(json.trim());
            if (o.has("href")) return o.getString("href");
            if (o.has("message")) throw new Exception(o.getString("message"));
            if (o.has("description")) throw new Exception(o.getString("description"));
        } catch (org.json.JSONException e) {
            throw new Exception("Яндекс вернул неожиданный ответ");
        }

        throw new Exception("Яндекс не вернул ссылку на файл");
    }

    private String readAll(InputStream in) throws Exception {
        java.io.ByteArrayOutputStream bos = new java.io.ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) > 0) bos.write(buf, 0, n);
        return new String(bos.toByteArray(), "UTF-8");
    }

    private String findInputValue(String html, String name) {
        try {
            java.util.regex.Matcher tags =
                    java.util.regex.Pattern.compile("<input[^>]*>").matcher(html);

            while (tags.find()) {
                String tag = tags.group();
                if (!tag.contains("name=\"" + name + "\"")) continue;

                java.util.regex.Matcher value =
                        java.util.regex.Pattern.compile("value=\"([^\"]*)\"").matcher(tag);
                if (value.find()) return value.group(1);
            }
        } catch (Exception ignored) {}
        return null;
    }

    public void remove(String id) {
        if (!VOSK_ID.equals(id) || downloading) return;

        File target = new File(context.getFilesDir(),
                "components/" + VOSK_ID + "/" + VOSK_VERSION);
        deleteRecursive(target);

        sendState(isVoskInAssets() ? "builtin" : "not_installed", "");
    }

    private boolean isOnWifi() {
        try {
            ConnectivityManager cm =
                    (ConnectivityManager) context.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return true;
            NetworkCapabilities caps = cm.getNetworkCapabilities(cm.getActiveNetwork());
            if (caps == null) return false;
            return caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)
                    || caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET);
        } catch (Exception e) {
            return true;
        }
    }

    private void unzipStripRoot(File zipFile, File targetDir) throws Exception {
        ZipInputStream zis = new ZipInputStream(new java.io.FileInputStream(zipFile));
        ZipEntry entry;
        String rootPrefix = null;

        while ((entry = zis.getNextEntry()) != null) {
            String name = entry.getName().replace('\\', '/');

            if (rootPrefix == null) {
                int slash = name.indexOf('/');
                rootPrefix = slash > 0 ? name.substring(0, slash + 1) : "";
            }

            if (!rootPrefix.isEmpty() && name.startsWith(rootPrefix)) {
                name = name.substring(rootPrefix.length());
            }
            if (name.isEmpty()) continue;

            File outFile = new File(targetDir, name);
            if (!outFile.getCanonicalPath().startsWith(targetDir.getCanonicalPath())) {
                throw new Exception("Некорректный архив");
            }

            if (entry.isDirectory()) {
                outFile.mkdirs();
                continue;
            }

            File parent = outFile.getParentFile();
            if (parent != null) parent.mkdirs();

            FileOutputStream fos = new FileOutputStream(outFile);
            byte[] buf = new byte[8192];
            int n;
            while ((n = zis.read(buf)) > 0) fos.write(buf, 0, n);
            fos.close();
        }

        zis.close();
    }

    private void copyDir(File src, File dst) throws Exception {
        if (!src.isDirectory()) return;
        if (!dst.exists()) dst.mkdirs();

        File[] files = src.listFiles();
        if (files == null) return;

        for (File f : files) {
            File out = new File(dst, f.getName());
            if (f.isDirectory()) copyDir(f, out);
            else {
                InputStream in = new java.io.FileInputStream(f);
                FileOutputStream os = new FileOutputStream(out);
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) > 0) os.write(buf, 0, n);
                in.close();
                os.close();
            }
        }
    }

    private void deleteRecursive(File f) {
        if (f == null || !f.exists()) return;
        if (f.isDirectory()) {
            File[] files = f.listFiles();
            if (files != null) for (File c : files) deleteRecursive(c);
        }
        f.delete();
    }

    private void sendProgress(int pct) {
        js("if(window.onComponentProgress)window.onComponentProgress('" +
                VOSK_ID + "'," + pct + ");");
    }

    private void sendState(String state, String error) {
        js("if(window.onComponentState)window.onComponentState('" +
                VOSK_ID + "','" + state + "','" +
                (error == null ? "" : error.replace("'", " ")) + "');");
    }

    private void js(String code) {
        WebView w = webView;
        if (w == null) return;
        w.post(() -> {
            try { w.evaluateJavascript(code, null); } catch (Exception ignored) {}
        });
    }
}
