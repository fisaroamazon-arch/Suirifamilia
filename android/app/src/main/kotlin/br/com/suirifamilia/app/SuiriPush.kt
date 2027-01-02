package br.com.suirifamilia.app

import android.app.*
import android.content.Context
import android.os.Handler
import android.os.SystemClock
import android.webkit.WebView
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import org.json.JSONObject
import java.util.UUID

class SuiriPush : FirebaseMessagingService() {
    companion object {
        @Volatile var foreground = false
        private const val STORE = "push_vida"
        private const val CHANNEL = "novidades"
        private const val ID = 21021
        private var sent = ""
        private var next = 0L
        private var busy = false

        fun clear(context: Context) {
            context.getSharedPreferences(STORE, MODE_PRIVATE).edit().clear().apply()
            context.getSystemService(NotificationManager::class.java)?.cancel(ID)
            sent = ""
            next = 0L
        }

        fun sync(activity: Activity, web: WebView, url: String, profile: String) {
            val prefs = activity.getSharedPreferences(STORE, MODE_PRIVATE)
            val enabled = activity.getSystemService(NotificationManager::class.java)?.areNotificationsEnabled() == true
            if (!enabled || !PersonalRules.ownProfile(profile)) {
                if (prefs.contains("binding")) clear(activity)
                return
            }
            if (profile != prefs.getString("profile", "")) {
                clear(activity)
                prefs.edit().putString("profile", profile).putString("binding", UUID.randomUUID().toString()).apply()
            }
            val binding = prefs.getString("binding", null) ?: return
            val now = SystemClock.elapsedRealtime()
            if (busy || (binding == sent && now < next)) return
            busy = true
            sent = binding
            next = now + 30_000
            FirebaseMessaging.getInstance().token.addOnCompleteListener { task ->
                busy = false
                if (!task.isSuccessful || activity.isDestroyed || url != web.url ||
                    binding != prefs.getString("binding", null)) return@addOnCompleteListener
                val args = listOf(profile, binding, task.result).joinToString(",") { JSONObject.quote(it) }
                web.evaluateJavascript("window.SuiriAlertasAndroid?.registrarPush($args)", null)
            }
        }
    }

    override fun onNewToken(token: String) {
        Handler(mainLooper).post { next = 0L }
    }

    override fun onMessageReceived(msg: RemoteMessage) {
        val binding = msg.data["binding"]
        if (foreground || binding.isNullOrEmpty() ||
            binding != getSharedPreferences(STORE, MODE_PRIVATE).getString("binding", null)) return
        val body = when (msg.data["tipo"]) {
            "mural" -> "Você tem um novo recado."
            "missao" -> "Há uma nova missão para você."
            "caixa" -> "Há uma atualização na sua carteira."
            "teste" -> "Notificações do Suíri ativadas."
            else -> return
        }
        val manager = getSystemService(NotificationManager::class.java) ?: return
        if (!manager.areNotificationsEnabled()) return
        manager.createNotificationChannel(NotificationChannel(CHANNEL, "Novidades do lar", NotificationManager.IMPORTANCE_DEFAULT))
        manager.notify(ID, Notification.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.suiri_notificacao).setContentTitle("Suíri Organizador Pessoal")
            .setContentText(body).setContentIntent(openOrganizer(ID))
            .setVisibility(Notification.VISIBILITY_PRIVATE).setAutoCancel(true).build())
    }
}
