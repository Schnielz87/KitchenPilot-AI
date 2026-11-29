package de.kitchenpilot.app;

import android.content.Context;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraManager;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.ar.core.ArCoreApk;

/** Automatische Geräteprüfung: ARCore-Verfügbarkeit, Tiefenkamera, Kamera. */
@CapacitorPlugin(name = "KpDevice")
public class KpDevicePlugin extends Plugin {
    @PluginMethod
    public void capabilities(PluginCall call) {
        JSObject r = new JSObject();
        String ar = "unknown";
        try {
            ArCoreApk.Availability a = ArCoreApk.getInstance().checkAvailability(getContext());
            if (a.isSupported()) ar = "supported";
            else if (a == ArCoreApk.Availability.UNSUPPORTED_DEVICE_NOT_CAPABLE) ar = "unsupported";
            else ar = a.name().toLowerCase();
        } catch (Exception e) { ar = "unknown"; }
        boolean depth = false;
        boolean camera = false;
        try {
            CameraManager cm = (CameraManager) getContext().getSystemService(Context.CAMERA_SERVICE);
            for (String id : cm.getCameraIdList()) {
                camera = true;
                int[] caps = cm.getCameraCharacteristics(id).get(CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES);
                if (caps != null) for (int c : caps) if (c == CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES_DEPTH_OUTPUT) depth = true;
            }
        } catch (Exception ignored) { }
        r.put("arcore", ar);
        r.put("depth", depth);
        r.put("camera", camera);
        r.put("sdk", Build.VERSION.SDK_INT);
        r.put("model", Build.MANUFACTURER + " " + Build.MODEL);
        call.resolve(r);
    }
}
