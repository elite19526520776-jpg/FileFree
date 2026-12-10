package io.github.filefree.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(FileFreeFilesPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
