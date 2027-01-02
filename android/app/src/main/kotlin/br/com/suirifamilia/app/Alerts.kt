package br.com.suirifamilia.app

import android.app.*
import androidx.activity.result.contract.ActivityResultContracts
import android.content.Context
import android.content.Intent
import android.os.Build
import android.provider.Settings
import android.webkit.WebView
import org.json.*
import java.time.LocalDate

internal fun Context.openOrganizer(id: Int, screen: String? = null): PendingIntent {
    val intent = Intent(this, MainActivity::class.java)
        .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    if (screen != null) intent.putExtra("suiri_tela", screen)
    return PendingIntent.getActivity(this, id, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
}

internal class Alerts(private val owner: MainActivity, private val web: WebView) {
    private val manager = requireNotNull(owner.getSystemService(NotificationManager::class.java))
    private val prefs = owner.getPreferences(Context.MODE_PRIVATE)
    private var generation = 0
    private val permission = owner.registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) enable()
    }

    private fun channel(id: String, name: String) =
        manager.createNotificationChannel(NotificationChannel(id, name, NotificationManager.IMPORTANCE_DEFAULT))

    private fun channels() {
        channel("missoes", "Missões da família")
        channel("caixa", "Fluxo de caixa")
    }

    fun enable() {
        if (manager.areNotificationsEnabled()) {
            channels()
            owner.message("Notificações ativadas. As pendências aparecem após sincronizar.")
            web.evaluateJavascript("if (window.SuiriAlertasAndroid) window.SuiriAlertasAndroid.atualizar(); " +
                "else window.atualizarNotificacoesGeraisPainel?.()", null)
            sync()
        } else if (Build.VERSION.SDK_INT >= 33 && !owner.has(android.Manifest.permission.POST_NOTIFICATIONS)
            && !prefs.getBoolean("asked_notifications", false)) {
            prefs.edit().putBoolean("asked_notifications", true).apply()
            permission.launch(android.Manifest.permission.POST_NOTIFICATIONS)
        } else {
            owner.startActivity(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                .putExtra(Settings.EXTRA_APP_PACKAGE, owner.packageName))
        }
    }

    fun remind() {
        if (!manager.areNotificationsEnabled()) return
        channel("agenda", "Agenda")
        if (manager.getNotificationChannel("agenda")?.importance == NotificationManager.IMPORTANCE_NONE) return
        val today = LocalDate.now().toString()
        if (today == prefs.getString("last_reminder", "")) return
        manager.notify(1, Notification.Builder(owner, "agenda")
            .setSmallIcon(R.drawable.suiri_notificacao)
            .setContentTitle("Suíri Organizador Pessoal").setContentText("Confira os lembretes de hoje no aplicativo.")
            .setContentIntent(owner.openOrganizer(0)).setAutoCancel(true)
            .setVisibility(Notification.VISIBILITY_PRIVATE).build())
        prefs.edit().putString("last_reminder", today).apply()
    }

    private fun clearLocal() {
        manager.cancel(1)
        manager.activeNotifications.filter { it.id == 2 }.forEach { manager.cancel(it.tag, it.id) }
    }

    fun clear() {
        generation++
        SuiriPush.clear(owner)
        clearLocal()
        prefs.edit().remove("perfil_alertas").apply()
    }

    fun sync() {
        val request = ++generation
        val page = web.url ?: return
        if (!isSite(page)) return
        web.evaluateJavascript("window.SuiriAlertasAndroid?.ler()") { response ->
            if (request != generation || page != web.url || response == null || owner.isDestroyed) return@evaluateJavascript
            try {
                val value = JSONTokener(response).nextValue()
                if (value is String) publish(JSONObject(value), page)
            } catch (_: JSONException) {
                android.util.Log.w("SuiriAlertas", "Resposta de alertas indisponível.")
            }
        }
    }

    private fun publish(snapshot: JSONObject, page: String) {
        val profile = snapshot.optString("perfil")
        SuiriPush.sync(owner, web, page, if (snapshot.optBoolean("pushAdulto")) profile else "")
        if (profile != prefs.getString("perfil_alertas", "")) {
            clearLocal()
            prefs.edit().putString("perfil_alertas", profile).apply()
        }
        if (profile.length !in 1..150 || !manager.areNotificationsEnabled()) return
        channels()
        for (group in listOf("missoes", "contas", "lancamentos")) {
            val rows = snapshot.optJSONArray(group) ?: continue
            val channel = if (group == "missoes") group else "caixa"
            if (manager.getNotificationChannel(channel)?.importance != NotificationManager.IMPORTANCE_NONE)
                update(profile, group, channel, rows)
        }
    }

    private fun update(profile: String, group: String, channel: String, rows: JSONArray) {
        val key = "lidos:$profile:$group"
        val day = LocalDate.now().toString() + ":"
        val read = prefs.getStringSet(key, emptySet()).orEmpty().filterTo(mutableSetOf()) { it.startsWith(day) }
        val active = mutableSetOf<String>()
        val current = manager.activeNotifications.filter { it.id == 2 && it.tag?.startsWith("$group:") == true }
            .associateBy { it.tag }
        for (i in 0 until minOf(rows.length(), 120)) {
            val item = rows.optJSONObject(i) ?: continue
            val id = item.optString("id")
            val screen = item.optString("tela")
            if (!PersonalRules.alertId.matches(id) || screen !in PersonalRules.screens) continue
            val tag = "$group:$id"
            active.add(tag)
            val existing = current[tag]
            if (day + id in read && existing == null) continue
            val title = item.optString("titulo")
            val body = item.optString("corpo")
            val extras = existing?.notification?.extras
            if (extras != null && title.contentEquals(extras.getCharSequence(Notification.EXTRA_TITLE, "")) &&
                body.contentEquals(extras.getCharSequence(Notification.EXTRA_BIG_TEXT, ""))) continue
            manager.notify(tag, 2, Notification.Builder(owner, channel)
                .setSmallIcon(R.drawable.suiri_notificacao).setContentTitle(title).setContentText(body.substringBefore('\n'))
                .setStyle(Notification.BigTextStyle().bigText(body)).setContentIntent(owner.openOrganizer(screen.hashCode(), screen))
                .setAutoCancel(true).setOnlyAlertOnce(true).setVisibility(Notification.VISIBILITY_PRIVATE).build())
            read.add(day + id)
        }
        current.keys.filterNotNull().filterNot(active::contains).forEach { manager.cancel(it, 2) }
        prefs.edit().putStringSet(key, read).apply()
    }
}
