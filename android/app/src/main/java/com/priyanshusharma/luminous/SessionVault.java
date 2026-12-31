package com.priyanshusharma.luminous;

import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.JSObject;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.security.KeyStore;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name="SessionVault")
public class SessionVault extends Plugin {
    private static final String alias = "luminous.session";
    private synchronized SecretKey key() throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if (store.containsAlias(alias)) return (SecretKey) store.getKey(alias, null);
        KeyGenerator generator = KeyGenerator.getInstance("AES", "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(alias,
            KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        return generator.generateKey();
    }

    @PluginMethod public void access(PluginCall call) {
        String name = call.getString("key");
        String action = call.getString("action");
        android.content.SharedPreferences prefs = getContext().getSharedPreferences(alias, 0);
        JSObject result = new JSObject();
        try {
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            byte[] aad = name.getBytes(StandardCharsets.UTF_8);
            if ("set".equals(action)) {
                cipher.init(Cipher.ENCRYPT_MODE, key());
                cipher.updateAAD(aad);
                byte[] data = cipher.doFinal(call.getString("value").getBytes(StandardCharsets.UTF_8));
                String encoded = Base64.encodeToString(cipher.getIV(), 2) + ":" + Base64.encodeToString(data, 2);
                if (!prefs.edit().putString(name, encoded).commit()) throw new java.io.IOException();
            } else if ("remove".equals(action)) {
                if (!prefs.edit().remove(name).commit()) throw new java.io.IOException();
            } else if (prefs.contains(name)) {
                String[] fields = prefs.getString(name, "").split(":");
                cipher.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, Base64.decode(fields[0], 2)));
                cipher.updateAAD(aad);
                result.put("value", new String(cipher.doFinal(Base64.decode(fields[1], 2)), StandardCharsets.UTF_8));
            }
            call.resolve(result);
        } catch (Exception ignored) { call.reject("Secure session storage unavailable"); }
    }
}
