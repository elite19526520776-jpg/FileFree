package io.github.filefree.app;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Environment;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(name = "FileFreeFiles")
public class FileFreeFilesPlugin extends Plugin {
    private final AtomicBoolean saving = new AtomicBoolean();

    @Override
    public void load() {
        getBridge().execute(() -> {
            File pictures = getContext().getExternalFilesDir(Environment.DIRECTORY_PICTURES);
            if (pictures == null) return;
            long expired = System.currentTimeMillis() - 10 * 60_000L;
            File[] captures = pictures.listFiles((folder, name) -> name.matches("JPEG_\\d{8}_\\d{6}_\\d+\\.jpg"));
            if (captures == null) return;
            for (File capture : captures) {
                if (capture.lastModified() < expired) capture.delete();
            }
        });
    }

    private File stagedFile(PluginCall call) throws IOException {
        String value = call.getString("uri");
        if (value == null) throw new IOException();
        Uri uri = Uri.parse(value);
        String path = uri.getPath();
        if (!"file".equals(uri.getScheme()) || path == null || (uri.getAuthority() != null && !uri.getAuthority().isEmpty())) {
            throw new IOException();
        }
        File folder = new File(getContext().getCacheDir(), "filefree-save").getCanonicalFile();
        File file = new File(path).getCanonicalFile();
        if (!file.getPath().startsWith(folder.getPath() + File.separator) || !file.isFile()) throw new IOException();
        return file;
    }

    @PluginMethod
    public void save(PluginCall call) {
        if (!saving.compareAndSet(false, true)) {
            call.reject("File picker already active");
            return;
        }
        try {
            File file = stagedFile(call);
            Intent picker = new Intent(Intent.ACTION_CREATE_DOCUMENT);
            picker.addCategory(Intent.CATEGORY_OPENABLE);
            picker.setType(call.getString("type", "application/octet-stream"));
            picker.putExtra(Intent.EXTRA_TITLE, file.getName());
            startActivityForResult(call, picker, "saveResult");
        } catch (Exception error) {
            finish(call, "File picker unavailable");
        }
    }

    @ActivityCallback
    private void saveResult(PluginCall call, ActivityResult result) {
        if (call == null || result.getResultCode() != Activity.RESULT_OK) {
            finish(call, null);
            return;
        }
        Intent data = result.getData();
        Uri destination = data == null ? null : data.getData();
        if (destination == null || !"content".equals(destination.getScheme())) {
            finish(call, "Invalid export destination");
            return;
        }
        getBridge().execute(() -> {
            try (var input = new FileInputStream(stagedFile(call));
                 var output = getContext().getContentResolver().openOutputStream(destination, "w")) {
                if (output == null) throw new IOException();
                byte[] buffer = new byte[65536];
                int read;
                while ((read = input.read(buffer)) != -1) output.write(buffer, 0, read);
            } catch (Exception error) {
                finish(call, "Could not save export");
                return;
            }
            finish(call, null);
        });
    }

    private void finish(PluginCall call, String error) {
        saving.set(false);
        if (call == null) return;
        if (error == null) call.resolve();
        else call.reject(error);
    }
}
