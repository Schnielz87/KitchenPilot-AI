package de.kitchenpilot.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(KpSecurePlugin.class);
        registerPlugin(KpUpdaterPlugin.class);
        registerPlugin(KpDevicePlugin.class);
        registerPlugin(KpChatGptPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
