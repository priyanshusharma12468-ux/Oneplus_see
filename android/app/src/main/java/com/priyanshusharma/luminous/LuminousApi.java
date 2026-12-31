package com.priyanshusharma.luminous;

import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.net.ssl.HttpsURLConnection;

/** First-party API only. Capacitor's native CookieHandler owns the HttpOnly guest cookie. */
@CapacitorPlugin(name="LuminousApi")
public class LuminousApi extends Plugin {
    private static final String BASE = "https://osee-ai-jade.vercel.app";
    private static final String[] REQUEST = {"accept","authorization","content-type",
        "x-luminous-guest","x-request-id","x-job-id"};
    private static final String[] RESPONSE = {"Content-Type","X-Luminous-Usage","Retry-After","X-Request-Id"};
    private final ExecutorService io = Executors.newFixedThreadPool(5);
    private final ConcurrentHashMap<String,HttpsURLConnection> active = new ConcurrentHashMap<>();

    @PluginMethod(returnType=PluginMethod.RETURN_CALLBACK)
    public void stream(PluginCall call) {
        String path=call.getString("path","");
        String method=call.getString("method","");
        String id=call.getString("id","");
        if (!path.startsWith("/api/") || path.contains("..") || path.contains("\\")
                || !method.matches("GET|POST|PATCH|PUT|DELETE") || id.isEmpty()) {
            call.reject("Invalid API request");
            return;
        }
        try {
            HttpsURLConnection connection=(HttpsURLConnection)new URL(BASE+path).openConnection();
            connection.setInstanceFollowRedirects(false);
            connection.setUseCaches(false);
            connection.setRequestMethod(method);
            connection.setConnectTimeout(12000);
            connection.setReadTimeout(65000);
            JSObject headers=call.getObject("headers",new JSObject());
            for(String key:REQUEST) {
                if(headers.has(key))connection.setRequestProperty(key,headers.getString(key));
            }
            if(active.putIfAbsent(id,connection)!=null){
                call.reject("Duplicate request");
                return;
            }
            call.setKeepAlive(true);
            io.execute(()->transfer(call,id,connection));
        } catch(Exception e) {
            active.remove(id);
            call.setKeepAlive(false);
            call.reject("Unable to start request");
        }
    }

    private void transfer(PluginCall call,String id,HttpsURLConnection c) {
        try {
            if(!active.containsKey(id))throw new java.io.InterruptedIOException();
            String body=call.getString("body");
            if(body!=null){
                byte[] bytes=Base64.decode(body,Base64.DEFAULT);
                c.setDoOutput(true);
                c.setFixedLengthStreamingMode(bytes.length);
                try(OutputStream out=c.getOutputStream()){out.write(bytes);}
            }
            int status=c.getResponseCode();
            JSObject head=new JSObject(),headers=new JSObject();
            for(String key:RESPONSE){
                String value=c.getHeaderField(key);
                if(value!=null)headers.put(key,value);
            }
            head.put("status",status);
            head.put("headers",headers);
            call.resolve(head);
            try(InputStream in=status>=400?c.getErrorStream():c.getInputStream()){
                byte[] buffer=new byte[49152];
                int count;
                while(in!=null && active.containsKey(id) && (count=in.read(buffer))!=-1){
                    JSObject chunk=new JSObject();
                    chunk.put("data",Base64.encodeToString(buffer,0,count,Base64.NO_WRAP));
                    call.resolve(chunk);
                }
            }
            call.setKeepAlive(false);
            call.resolve(new JSObject().put("done",true));
        } catch(Exception e) {
            call.setKeepAlive(false);
            call.reject("Connection interrupted");
        } finally {
            active.remove(id);
            c.disconnect();
        }
    }

    @PluginMethod public void cancel(PluginCall call){
        HttpsURLConnection c=active.remove(call.getString("id",""));
        if(c!=null)c.disconnect();
        call.resolve();
    }

    @Override protected void handleOnDestroy(){
        for(HttpsURLConnection c:active.values())c.disconnect();
        active.clear();
        io.shutdownNow();
        super.handleOnDestroy();
    }
}
