package br.com.suirifamilia.app

import android.app.Activity
import androidx.credentials.*
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential

internal object GoogleSuiri {
    // Contrato da interface existente: vazio = cancelado, null = indisponível.
    fun start(activity: Activity, clientId: String, nonce: String, done: (String?) -> Unit) {
        val option = GetSignInWithGoogleOption.Builder(clientId).setNonce(nonce).build()
        val request = GetCredentialRequest.Builder().addCredentialOption(option).build()
        CredentialManager.create(activity).getCredentialAsync(
            activity, request, null, activity::runOnUiThread,
            object : CredentialManagerCallback<GetCredentialResponse, GetCredentialException> {
                override fun onResult(result: GetCredentialResponse) {
                    val token = try {
                        GoogleIdTokenCredential.createFrom(result.credential.data).idToken
                    } catch (_: Exception) { null }
                    done(token)
                }
                override fun onError(e: GetCredentialException) {
                    when (e) {
                        is GetCredentialCancellationException -> done("")
                        is NoCredentialException -> done(null) // permite o fluxo alternativo do site
                        else -> done(null)
                    }
                }
            }
        )
    }
}
