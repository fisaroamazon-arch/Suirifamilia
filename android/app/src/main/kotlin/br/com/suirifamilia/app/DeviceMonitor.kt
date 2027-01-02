package br.com.suirifamilia.app

import android.app.ActivityManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.BatteryManager
import android.os.Build
import android.os.PowerManager
import org.json.JSONObject
import kotlin.math.roundToInt

internal data class DeviceState(
    val battery: Int, val charging: Boolean, val thermal: Int, val powerSave: Boolean,
    val lowMemory: Boolean, val total: Long, val available: Long, val free: Long
) {
    fun policy(previousEconomic: Boolean): ResourcePolicy {
        val low = lowMemory || available < 450L * 1024 * 1024
        return when {
            low -> ResourcePolicy(true, false, "Memória crítica")
            thermal >= 3 -> ResourcePolicy(true, false, "Aquecimento elevado")
            !charging && battery in 0..5 -> ResourcePolicy(true, false, "Bateria crítica")
            thermal >= 2 -> ResourcePolicy(false, true, "Aquecimento")
            powerSave -> ResourcePolicy(false, true, "Economia de energia")
            !charging && (battery in 0..20 || previousEconomic && battery in 21..24) ->
                ResourcePolicy(false, true, "Bateria baixa")
            else -> ResourcePolicy(false, false, "")
        }
    }

    fun legacy(): JSONObject = JSONObject().put("battery", battery).put("charging", charging)
        .put("thermal", thermal).put("powerSave", powerSave).put("lowMemory", lowMemory)
        .put("ramGB", (total / 1073741824.0 * 10).roundToInt() / 10.0)
        .put("freeMB", free / 1_000_000).put("nativeReady", false)
}

internal data class ResourcePolicy(val paused: Boolean, val economic: Boolean, val reason: String)

internal class DeviceMonitor(private val context: Context) {
    private var economic = false
    companion object {
        fun read(context: Context): DeviceState {
            val memory = ActivityManager.MemoryInfo()
            requireNotNull(context.getSystemService(ActivityManager::class.java)).getMemoryInfo(memory)
            val power = requireNotNull(context.getSystemService(PowerManager::class.java))
            val intent = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
            fun extra(key: String) = intent?.getIntExtra(key, -1) ?: -1
            val level = extra(BatteryManager.EXTRA_LEVEL)
            val scale = extra(BatteryManager.EXTRA_SCALE)
            val status = extra(BatteryManager.EXTRA_STATUS)
            return DeviceState(
                if (level < 0 || scale <= 0) -1 else (100f * level / scale).roundToInt(),
                status == BatteryManager.BATTERY_STATUS_CHARGING || status == BatteryManager.BATTERY_STATUS_FULL,
                if (Build.VERSION.SDK_INT >= 29) power.currentThermalStatus else -1,
                power.isPowerSaveMode, memory.lowMemory, memory.totalMem, memory.availMem, context.noBackupFilesDir.usableSpace
            )
        }
    }

    @Synchronized fun metrics(): JSONObject {
        val state = read(context)
        val policy = state.policy(economic)
        economic = policy.economic
        val network = try {
            val cm = requireNotNull(context.getSystemService(ConnectivityManager::class.java))
            val caps = cm.getNetworkCapabilities(cm.activeNetwork)
            val wifi = caps?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true && !cm.isActiveNetworkMetered
            wifi to (caps?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) == true)
        } catch (_: Exception) { false to false }
        return JSONObject().put("battery", state.battery).put("charging", state.charging).put("thermal", state.thermal)
            .put("ram", state.total).put("available", state.available).put("free", state.free)
            .put("lowMemory", state.lowMemory).put("powerSave", state.powerSave)
            .put("paused", policy.paused).put("economic", policy.economic).put("reason", policy.reason)
            .put("wifi", network.first).put("online", network.second)
    }
}
