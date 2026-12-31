package com.priyanshusharma.luminous;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(android.os.Bundle state) {
        registerPlugin(SessionVault.class);
        registerPlugin(LuminousApi.class);
        super.onCreate(state);
    }
}
