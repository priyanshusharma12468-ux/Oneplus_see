package com.priyanshusharma.luminous;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.*;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.concurrent.atomic.AtomicBoolean;
import javax.net.ssl.HttpsURLConnection;

@CapacitorPlugin(name="ReleaseInstaller")
public class ReleaseInstaller extends Plugin {
    private final AtomicBoolean busy = new AtomicBoolean();
    private volatile boolean cancelled;
    private volatile HttpsURLConnection active;
    private static final String origin = BuildConfig.UPDATE_ORIGIN;

    @PluginMethod public void channel(PluginCall call) {
        call.resolve(new JSObject().put("provider", origin.isEmpty() ? "play" : "direct"));
    }
    @PluginMethod public void cancel(PluginCall call) {
        cancelled = true;
        HttpsURLConnection conn = active;
        if (conn != null) new Thread(conn::disconnect).start();
        call.resolve();
    }
    @Override protected void handleOnDestroy() {
        cancelled = true;
        super.handleOnDestroy();
    }
    static void verifyIdentity(String expected, String actual, long code, int target,
            android.content.pm.Signature[] a, android.content.pm.Signature[] b) throws IOException {
        if (!expected.equals(actual)) throw new IOException("Incompatible application");
        if (code<=BuildConfig.VERSION_CODE || code!=target) throw new IOException("Incompatible version");
        if (a==null || a.length==0 || !Arrays.equals(a,b)) throw new IOException("Signing identity mismatch");
    }
    private File location(String hash) throws IOException {
        if (origin.isEmpty() || hash == null || !hash.matches("[a-f0-9]{64}")) throw new IOException("Unavailable channel");
        File dir = new File(getContext().getCacheDir(), "updates");
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("Cannot open update folder");
        return new File(dir, hash+".apk");
    }
    private void verify(File file, PluginCall call) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        byte[] block = new byte[65536];
        try (InputStream in = new FileInputStream(file)) {
            int n;
            while ((n=in.read(block))!=-1) {
                if (cancelled) throw new IOException("Cancelled");
                digest.update(block,0,n);
            }
        }
        StringBuilder hex = new StringBuilder();
        for(byte b:digest.digest()) hex.append(String.format("%02x",b));
        if (!hex.toString().equals(call.getString("sha256"))) throw new IOException("Checksum mismatch");
        PackageManager pm = getContext().getPackageManager();
        int flags = Build.VERSION.SDK_INT>=28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
        PackageInfo installed = pm.getPackageInfo(getContext().getPackageName(),flags);
        PackageInfo next = pm.getPackageArchiveInfo(file.getAbsolutePath(),flags);
        if (next==null || !installed.packageName.equals(next.packageName) || next.applicationInfo==null ||
            next.applicationInfo.minSdkVersion>Build.VERSION.SDK_INT || !call.getString("version","").equals(next.versionName))
            throw new IOException("Incompatible application");
        long code = Build.VERSION.SDK_INT>=28 ? next.getLongVersionCode() : next.versionCode;

        android.content.pm.Signature[] a = Build.VERSION.SDK_INT>=28 ? installed.signingInfo.getApkContentsSigners() : installed.signatures;
        android.content.pm.Signature[] b = Build.VERSION.SDK_INT>=28 ? next.signingInfo.getApkContentsSigners() : next.signatures;
        verifyIdentity(installed.packageName,next.packageName,code,call.getInt("code",0),a,b);
    }
    @PluginMethod public void download(PluginCall call) {
        run(call,false);
    }
    @PluginMethod public void install(PluginCall call) {
        run(call,true);
    }
    private void run(PluginCall call, boolean install) {
        if (!busy.compareAndSet(false,true)) { call.reject("Update already in progress"); return; }
        cancelled=false;
        new Thread(()->{
            File apk=null;
            try {
                String hash=call.getString("sha256");
                apk=location(hash);
                if (!install) {
                    int bytes=call.getInt("bytes",0);
                    if (bytes<=0 || bytes>536870912 || apk.getParentFile().getUsableSpace()<bytes*2L)
                        throw new IOException("Check available storage");
                    active=(HttpsURLConnection)new URL(origin+"/releases/"+hash+".apk").openConnection();
                    active.setInstanceFollowRedirects(false);
                    active.setReadTimeout(20000);
                    active.setConnectTimeout(12000);
                    if (active.getResponseCode()!=200) throw new IOException("Download unavailable");
                    try(InputStream in=active.getInputStream(); OutputStream out=new FileOutputStream(apk)){
                        int n,total=0,last=-1;
                        byte[] buffer=new byte[65536];
                        while((n=in.read(buffer))!=-1){
                            if (cancelled || (total+=n)>bytes) throw new IOException("Download stopped");
                            out.write(buffer,0,n);
                            int percent=(int)(100L*total/bytes);
                            if(percent!=last) notifyListeners("progress",new JSObject().put("percent",last=percent));
                        }
                        if(total!=bytes) throw new IOException("Incomplete download");
                    }
                }
                verify(apk,call);
                if(cancelled) throw new IOException("Cancelled");
                if(install){
                    if(Build.VERSION.SDK_INT>=26 && !getContext().getPackageManager().canRequestPackageInstalls()){
                        getActivity().startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                            Uri.parse("package:"+getContext().getPackageName())));
                        call.resolve(new JSObject().put("permission",true));
                        return;
                    }
                    Uri uri=FileProvider.getUriForFile(getContext(),getContext().getPackageName()+".fileprovider",apk);
                    getActivity().startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(uri,"application/vnd.android.package-archive")
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
                }
                call.resolve();
            }catch(Exception e){
                if(apk!=null) apk.delete();
                call.reject(cancelled?"Cancelled":e instanceof IOException?e.getMessage():"Update unavailable");
            }finally{
                if(active!=null) active.disconnect();
                active=null;
                busy.set(false);
            }
        },"LuminousUpdate").start();
    }
}
