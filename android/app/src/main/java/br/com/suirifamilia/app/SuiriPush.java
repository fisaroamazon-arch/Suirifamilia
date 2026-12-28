package br.com.suirifamilia.app;

import android.app.*;
import android.content.*;
import android.webkit.WebView;
import com.google.firebase.messaging.*;
import java.util.UUID;
import org.json.JSONObject;

/** Only generic, data-only alerts addressed to the current adult profile. */
public final class SuiriPush extends FirebaseMessagingService {
    static volatile boolean foreground;
    private static final String STORE = "push_vida";
    private static final String CHANNEL = "novidades";
    private static final int ID = 21021;
    private static String sent = "";
    private static long next;
    private static boolean busy;

    static void clear(Context c) {
        c.getSharedPreferences(STORE, MODE_PRIVATE).edit().clear().apply();
        c.getSystemService(NotificationManager.class).cancel(ID);
        sent = "";
        next = 0;
    }

    static void sync(Activity a, WebView w, String url, String profile) {
        SharedPreferences p = a.getSharedPreferences(STORE, MODE_PRIVATE);
        String[] ids = profile.split(":");
        if (ids.length != 3 || !ids[1].equals(ids[2]) ||
                !a.getSystemService(NotificationManager.class).areNotificationsEnabled()) {
            if (p.contains("binding")) clear(a);
            return;
        }
        if (!profile.equals(p.getString("profile",""))) {
            clear(a);
            p.edit().putString("profile",profile).putString("binding",UUID.randomUUID().toString()).apply();
        }
        String binding = p.getString("binding","");
        long now = android.os.SystemClock.elapsedRealtime();
        if (busy || (binding.equals(sent) && now < next)) return;
        busy = true;
        sent = binding;
        next = now + 30000;
        FirebaseMessaging.getInstance().getToken().addOnCompleteListener(task -> {
            busy = false;
            if (!task.isSuccessful() || a.isDestroyed() || !url.equals(w.getUrl())
                    || !binding.equals(p.getString("binding",""))) return;
            w.evaluateJavascript("window.SuiriAlertasAndroid?.registrarPush(" +
                JSONObject.quote(profile) + "," + JSONObject.quote(binding) + "," +
                JSONObject.quote(task.getResult()) + ")", null);
        });
    }

    @Override public void onNewToken(String token) {
        // Register again on the next authenticated sync. Never persist a session here.
        new android.os.Handler(getMainLooper()).post(() -> next = 0);
    }

    @Override public void onMessageReceived(RemoteMessage msg) {
        String binding = msg.getData().get("binding");
        if (foreground || binding == null || binding.isEmpty() ||
            !binding.equals(getSharedPreferences(STORE, MODE_PRIVATE).getString("binding",""))) return;
        String body;
        switch (String.valueOf(msg.getData().get("tipo"))) {
            case "mural": body = "Você tem um novo recado."; break;
            case "missao": body = "Há uma nova missão para você."; break;
            case "caixa": body = "Há uma atualização na sua carteira."; break;
            case "teste": body = "Notificações do Suíri ativadas."; break;
            default: return;
        }
        NotificationManager n = getSystemService(NotificationManager.class);
        if (!n.areNotificationsEnabled()) return;
        n.createNotificationChannel(new NotificationChannel(CHANNEL, "Novidades do lar", NotificationManager.IMPORTANCE_DEFAULT));
        Intent open = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent tap = PendingIntent.getActivity(this,ID,open,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
        n.notify(ID,new Notification.Builder(this,CHANNEL).setSmallIcon(R.drawable.suiri_notificacao)
            .setContentTitle("Suíri Organizador Pessoal").setContentText(body)
            .setContentIntent(tap).setVisibility(Notification.VISIBILITY_PRIVATE).setAutoCancel(true).build());
    }
}
