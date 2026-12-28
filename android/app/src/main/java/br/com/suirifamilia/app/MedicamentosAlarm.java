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
    private static void persist(Context c,Set<Long> times){
        JSONArray json=new JSONArray();for(Long t:times)json.put(t);
        prefs(c).edit().putString("agenda",json.toString()).apply();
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
    private static void schedule(Context c,long t){
        AlarmManager am=c.getSystemService(AlarmManager.class);
        PendingIntent pi=intent(c,t,PendingIntent.FLAG_UPDATE_CURRENT);
        try{
            if(Build.VERSION.SDK_INT<31||am.canScheduleExactAlarms())am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,t,pi);
            else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,t,pi);
        }catch(SecurityException e){am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,t,pi);}
    }
    private static void scheduleNext(Context c,Set<Long> times){
        ArrayList<Long> sorted=new ArrayList<>(times);
        Collections.sort(sorted);
        long now=System.currentTimeMillis();int count=0;
        for(Long t:sorted)if(t>now && count++<ACTIVE)schedule(c,t);
    }
    static void replace(Context c,String json){
        // Rejeitar payloads inválidos sem apagar a programação anterior.
        try{
            JSONArray a=new JSONArray(json);if(a.length()>MAX)return;
            Set<Long> next=new HashSet<>();long now=System.currentTimeMillis();
            for(int i=0;i<a.length();i++){
                JSONObject x=a.getJSONObject(i);long t=x.getLong("at");
                if(t>now&&t<=now+HORIZON)next.add(t);
            }
            AlarmManager am=c.getSystemService(AlarmManager.class);
            Set<Long> old=saved(c);
            for(Long t:old)if(!next.contains(t)){
                PendingIntent pi=intent(c,t,PendingIntent.FLAG_NO_CREATE);
                if(pi!=null){am.cancel(pi);pi.cancel();}
            }
            persist(c,next);
            scheduleNext(c,next);
            if(next.isEmpty())c.getSystemService(NotificationManager.class).cancel(ID);
        }catch(Exception ignored){}
    }
    @Override public void onReceive(Context c,Intent i){
        if(Intent.ACTION_BOOT_COMPLETED.equals(i.getAction())){
            Set<Long> next=saved(c);long now=System.currentTimeMillis();
            next.removeIf(t->t<=now||t>now+HORIZON);
            persist(c,next);scheduleNext(c,next);return;
        }
        if(!ACTION.equals(i.getAction()))return;
        long at=i.getLongExtra("at",0);Set<Long> times=saved(c);
        if(!times.remove(at))return;
        persist(c,times);
        scheduleNext(c,times);
        // Evita uma notificação obsoleta após reinício/atraso longo.
        if(at<=0||System.currentTimeMillis()-at>2*60*60*1000L)return;
        NotificationManager nm=c.getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel(CHANNEL,"Lembretes de cuidado",NotificationManager.IMPORTANCE_HIGH));
        if(!nm.areNotificationsEnabled()||nm.getNotificationChannel(CHANNEL).getImportance()==NotificationManager.IMPORTANCE_NONE)return;
        Intent open=new Intent(c,MainActivity.class).putExtra("suiri_tela","medicamentos")
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi=PendingIntent.getActivity(c,ID,open,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        nm.notify(ID,new Notification.Builder(c,CHANNEL).setSmallIcon(R.drawable.suiri_notificacao)
            .setContentTitle("Suíri Organizador Pessoal").setContentText("Você tem um lembrete de cuidado. Confira no aplicativo.")
            .setVisibility(Notification.VISIBILITY_PRIVATE).setAutoCancel(true).setContentIntent(pi).build());
    }
}
