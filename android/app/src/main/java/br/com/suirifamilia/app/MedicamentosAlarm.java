package br.com.suirifamilia.app;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.HashSet;
import java.util.Set;
import java.util.ArrayList;
import java.util.Collections;

/** Alarmes locais discretos; nunca guarda nomes, doses, sintomas ou perfis. */
public final class MedicamentosAlarm extends BroadcastReceiver {
    private static final String PREF="suiri_medicamentos_alarm", CHANNEL="medicamentos", ACTION="br.com.suirifamilia.MED_ALARM";
    private static final int MAX=4000, ACTIVE=120, ID=9201;
    private static final long HORIZON=92L*24*60*60*1000;
    private static SharedPreferences prefs(Context c){return c.getSharedPreferences(PREF,Context.MODE_PRIVATE);}
    private static PendingIntent intent(Context c,long at,int flags){
        Intent i=new Intent(c,MedicamentosAlarm.class).setAction(ACTION)
            .setData(Uri.parse("suiri-med://alarm/"+at)).putExtra("at",at);
        return PendingIntent.getBroadcast(c,0,i,flags|PendingIntent.FLAG_IMMUTABLE);
    }
    private static Set<Long> saved(Context c){
        Set<Long> out=new HashSet<>();try{
            JSONArray a=new JSONArray(prefs(c).getString("agenda","[]"));
            for(int i=0;i<a.length()&&i<MAX;i++)out.add(a.getLong(i));
        }catch(Exception ignored){}
        return out;
    }
    static void cancel(Context c){
        AlarmManager am=c.getSystemService(AlarmManager.class);
        for(Long t:saved(c)){
            PendingIntent pi=intent(c,t,PendingIntent.FLAG_NO_CREATE);
            if(pi!=null){am.cancel(pi);pi.cancel();}
        }
        prefs(c).edit().clear().apply();
        c.getSystemService(NotificationManager.class).cancel(ID);
    }
    @Override public void onReceive(Context c,Intent i){ cancel(c); }
}
