package com.priyanshusharma.luminous;

import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.play.core.appupdate.*;
import com.google.android.play.core.install.InstallStateUpdatedListener;
import com.google.android.play.core.install.model.*;
import android.content.Intent;
import android.app.Activity;

@CapacitorPlugin(name="PlayUpdates",requestCodes={7542})
public class PlayUpdates extends Plugin {
    private AppUpdateManager manager;
    private final InstallStateUpdatedListener listener = state -> {
        JSObject event = new JSObject();
        if(state.installStatus()==InstallStatus.DOWNLOADED) event.put("ready",true);
        if(state.installStatus()==InstallStatus.DOWNLOADING && state.totalBytesToDownload()>0)
            event.put("percent",state.bytesDownloaded()*100L/state.totalBytesToDownload());
        if(state.installStatus()==InstallStatus.FAILED || state.installStatus()==InstallStatus.CANCELED)
            event.put("stopped",true);
        notifyListeners("state",event);
    };

    @Override public void load(){
        if(!BuildConfig.UPDATE_ORIGIN.isEmpty())return;
        manager=AppUpdateManagerFactory.create(getContext());
        manager.registerListener(listener);
    }
    @PluginMethod public void check(PluginCall call){
        if(manager==null){call.reject("Use direct updates");return;}
        manager.getAppUpdateInfo().addOnSuccessListener(info->{
            boolean pending=info.updateAvailability()==UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS;
            boolean ready=info.installStatus()==InstallStatus.DOWNLOADED;
            boolean available=info.updateAvailability()==UpdateAvailability.UPDATE_AVAILABLE;
            boolean immediate=pending || (available && info.updatePriority()==5 && info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE));
            int type=immediate?AppUpdateType.IMMEDIATE:AppUpdateType.FLEXIBLE;
            if(!ready && !pending && (!available || !info.isUpdateTypeAllowed(type))){
                call.resolve(new JSObject().put("available",false));return;
            }
            if(call.getBoolean("start",false)){
                if(call.getInt("code",0)!=info.availableVersionCode()){call.reject("Offer changed");return;}
                try{
                    if(ready){
                        manager.completeUpdate().addOnSuccessListener(v->call.resolve()).addOnFailureListener(e->call.reject("Restart failed"));
                    }else if(manager.startUpdateFlowForResult(info,type,getActivity(),7542))call.resolve();
                    else call.reject("Play could not start the update");
                }catch(Exception e){call.reject("Play update unavailable");}
                return;
            }
            call.resolve(new JSObject().put("available",true).put("code",info.availableVersionCode())
                .put("ready",ready).put("immediate",immediate));
        }).addOnFailureListener(e->call.reject("Check Google Play for updates"));
    }
    @Override protected void handleOnActivityResult(int requestCode,int resultCode,Intent intent){
        if(requestCode==7542 && resultCode!=Activity.RESULT_OK)notifyListeners("state",new JSObject().put("stopped",true));
    }
    @Override protected void handleOnDestroy(){
        if(manager!=null)manager.unregisterListener(listener);
        super.handleOnDestroy();
    }
}
