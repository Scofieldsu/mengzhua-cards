package com.mengzhua.kahe;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import androidx.activity.result.ActivityResult;
import androidx.annotation.RequiresApi;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * 存档文件：导出、导入走系统的文件选择器，自动备份写进「下载/应用名/」。都不需要申请权限。
 * 卸载 App 不会删掉这些文件；重装后用导入选回来。
 */
@CapacitorPlugin(name = "SaveFiles")
public class SaveFilesPlugin extends Plugin {

    private static final String MIME = "application/json";
    /** 正常存档不到 1 MB，超过这个大小就是选错了文件 */
    private static final int MAX_BYTES = 8 * 1024 * 1024;

    /** 等玩家选好位置再写的内容 */
    private String pendingExport;

    @PluginMethod
    public void exportFile(PluginCall call) {
        String name = call.getString("name");
        String text = call.getString("text");
        if (name == null || text == null) {
            call.reject("缺少文件名或内容");
            return;
        }
        pendingExport = text;
        // 打开选择器时系统会保存这次调用的参数，存档太长会超过上限而闪退，所以拿掉
        call.getData().remove("text");
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(MIME);
        intent.putExtra(Intent.EXTRA_TITLE, name);
        open(call, intent, "exportPicked");
    }

    @ActivityCallback
    private void exportPicked(PluginCall call, ActivityResult result) {
        String text = pendingExport;
        pendingExport = null;
        if (call == null) return;
        Uri uri = pickedUri(result);
        if (uri == null) {
            call.resolve(new JSObject().put("saved", false));
            return;
        }
        if (text == null) {
            call.reject("内容已经不在了，请重新导出");
            return;
        }
        execute(() -> {
            try {
                write(uri, text);
                call.resolve(new JSObject().put("saved", true));
            } catch (Exception e) {
                call.reject("写入失败", e);
            }
        });
    }

    @PluginMethod
    public void importFile(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        // 有的文件管理器不认识 json，按类型筛会把存档变灰
        intent.setType("*/*");
        open(call, intent, "importPicked");
    }

    @ActivityCallback
    private void importPicked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri uri = pickedUri(result);
        if (uri == null) {
            call.resolve(new JSObject());
            return;
        }
        execute(() -> {
            try {
                call.resolve(new JSObject().put("text", read(uri)));
            } catch (Exception e) {
                call.reject("读取失败", e);
            }
        });
    }

    @PluginMethod
    public void autoSupported(PluginCall call) {
        call.resolve(new JSObject().put("supported", Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q));
    }

    @PluginMethod
    public void autoBackup(PluginCall call) {
        String name = call.getString("name");
        String text = call.getString("text");
        if (name == null || text == null) {
            call.reject("缺少文件名或内容");
            return;
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            call.reject("安卓 10 以上才能自动备份");
            return;
        }
        try {
            writeDownload(name, text);
            call.resolve();
        } catch (Exception e) {
            call.reject("自动备份失败", e);
        }
    }

    private void open(PluginCall call, Intent intent, String callback) {
        // 选择器默认停在「最近」，重装后那里是空的；直接打开自动备份的文件夹。文件夹还没有时系统会自己退回默认位置
        intent.putExtra(
            DocumentsContract.EXTRA_INITIAL_URI,
            DocumentsContract.buildDocumentUri("com.android.externalstorage.documents", "primary:" + folder())
        );
        try {
            startActivityForResult(call, intent, callback);
        } catch (ActivityNotFoundException e) {
            pendingExport = null;
            call.reject("手机上没有文件管理器", e);
        }
    }

    private String folder() {
        return Environment.DIRECTORY_DOWNLOADS + "/" + getContext().getString(R.string.app_name);
    }

    private static Uri pickedUri(ActivityResult result) {
        Intent data = result.getData();
        return result.getResultCode() == Activity.RESULT_OK && data != null ? data.getData() : null;
    }

    @RequiresApi(Build.VERSION_CODES.Q)
    private void writeDownload(String name, String text) throws IOException {
        ContentResolver resolver = getContext().getContentResolver();
        Uri downloads = MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
        String folder = folder() + "/";
        Uri existing = findDownload(resolver, downloads, folder, name);
        if (existing != null) {
            try {
                write(existing, text);
                return;
            } catch (FileNotFoundException e) {
                // 玩家在文件管理器里删掉了文件，记录还在：清掉记录重新建
                resolver.delete(existing, null, null);
            }
        }
        ContentValues values = new ContentValues();
        values.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
        values.put(MediaStore.MediaColumns.MIME_TYPE, MIME);
        values.put(MediaStore.MediaColumns.RELATIVE_PATH, folder);
        Uri created = resolver.insert(downloads, values);
        if (created == null) throw new IOException("下载目录建不了文件");
        try {
            write(created, text);
        } catch (IOException e) {
            resolver.delete(created, null, null);
            throw e;
        }
    }

    /**
     * 只查得到这次安装自己写的文件，重装前留下的不会被覆盖。
     * 旧文件占着原名时系统会把新文件改名成「自动备份-周六 (1).json」，所以按开头和结尾找，不然每次都会多建一个
     */
    @RequiresApi(Build.VERSION_CODES.Q)
    private static Uri findDownload(ContentResolver resolver, Uri downloads, String folder, String name) {
        String where = MediaStore.MediaColumns.RELATIVE_PATH + "=? AND " + MediaStore.MediaColumns.DISPLAY_NAME + " LIKE ?";
        String pattern = name.replace(".json", "%.json");
        try (Cursor cursor = resolver.query(downloads, new String[] { MediaStore.MediaColumns._ID }, where, new String[] { folder, pattern }, null)) {
            return cursor != null && cursor.moveToFirst() ? ContentUris.withAppendedId(downloads, cursor.getLong(0)) : null;
        }
    }

    private void write(Uri uri, String text) throws IOException {
        // "wt"：先清空再写，新内容比旧的短时不会留下尾巴
        try (OutputStream out = getContext().getContentResolver().openOutputStream(uri, "wt")) {
            if (out == null) throw new IOException("打不开文件");
            out.write(text.getBytes(StandardCharsets.UTF_8));
        }
    }

    private String read(Uri uri) throws IOException {
        try (InputStream in = getContext().getContentResolver().openInputStream(uri)) {
            if (in == null) throw new IOException("打不开文件");
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[16 * 1024];
            int n;
            while ((n = in.read(buffer)) > 0) {
                out.write(buffer, 0, n);
                if (out.size() > MAX_BYTES) throw new IOException("文件太大，不是存档");
            }
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        }
    }
}
