package com.priyanshusharma.luminous;

import static org.junit.Assert.*;
import android.content.Context;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.InputStream;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class BundleTest {
    @Test public void productionBundleIsInstalled() throws Exception {
        Context app = InstrumentationRegistry.getInstrumentation().getTargetContext();
        assertEquals("com.priyanshusharma.luminous", app.getPackageName());
        assertEquals("2.5.0", app.getPackageManager().getPackageInfo(app.getPackageName(), 0).versionName);
        try (InputStream index = app.getAssets().open("public/index.html")) {
            assertTrue(index.read() >= 0);
        }
    }
}
