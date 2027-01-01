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
    @Test public void rejectIncompatibleUpdates() throws Exception {
        android.content.pm.Signature[] signer = {new android.content.pm.Signature(new byte[]{1})};
        android.content.pm.Signature[] other = {new android.content.pm.Signature(new byte[]{2})};
        int next=BuildConfig.VERSION_CODE+1;
        ReleaseInstaller.verifyIdentity("app","app",next,next,signer,signer);
        try { ReleaseInstaller.verifyIdentity("app","other",next,next,signer,signer); fail(); } catch(java.io.IOException expected){}
        try { ReleaseInstaller.verifyIdentity("app","app",next,next,signer,other); fail(); } catch(java.io.IOException expected){}
        try { ReleaseInstaller.verifyIdentity("app","app",next-1,next-1,signer,signer); fail(); } catch(java.io.IOException expected){}
        try { ReleaseInstaller.verifyIdentity("app","app",next,next+1,signer,signer); fail(); } catch(java.io.IOException expected){}
    }
    @Test public void productionBundleIsInstalled() throws Exception {
        Context app = InstrumentationRegistry.getInstrumentation().getTargetContext();
        assertEquals("com.priyanshusharma.luminous", app.getPackageName());
        assertEquals(BuildConfig.VERSION_NAME, app.getPackageManager().getPackageInfo(app.getPackageName(), 0).versionName);
        try (InputStream index = app.getAssets().open("public/index.html")) {
            assertTrue(index.read() >= 0);
        }
    }
}
