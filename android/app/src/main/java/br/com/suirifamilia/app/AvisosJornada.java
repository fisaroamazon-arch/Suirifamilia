package br.com.suirifamilia.app;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;

public final class AvisosJornada extends JobService {
    private static final int TRABALHO = 21408;
    private static final String PAGINA = ConteudoLocal.RAIZ + "avisos.html";
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable expirou = () -> concluir(true);
    private WebView web;
    private JobParameters ativo;

    static void agendar(Context contexto, boolean revogar) {
        JobScheduler agenda = contexto.getSystemService(JobScheduler.class);
        NotificationManager nm = contexto.getSystemService(NotificationManager.class);
        if (agenda == null || nm == null || (!revogar && !nm.areNotificationsEnabled())) return;
        nm.createNotificationChannel(new NotificationChannel("jornada", "Avisos pessoais", NotificationManager.IMPORTANCE_DEFAULT));
        if (agenda.getPendingJob(TRABALHO) != null && !revogar) return;
        android.os.PersistableBundle opcoes = new android.os.PersistableBundle();
        opcoes.putBoolean("revogar", revogar);
        agenda.schedule(new JobInfo.Builder(TRABALHO, new ComponentName(contexto, AvisosJornada.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setExtras(opcoes).setPeriodic(15 * 60 * 1000L).setPersisted(true).build());
    }

    static void limpar(Context contexto) {
        contexto.getSystemService(JobScheduler.class).cancel(TRABALHO);
        NotificationManager nm = contexto.getSystemService(NotificationManager.class);
        nm.cancel(21409);
        nm.cancel(21410);
    }

    private void publicar(String tela, boolean remover) {
        if (!"contribuicoes".equals(tela) && !"jornada".equals(tela)) return;
        NotificationManager nm = getSystemService(NotificationManager.class);
        int id = "contribuicoes".equals(tela) ? 21409 : 21410;
        if (remover) { nm.cancel(id); return; }
        PendingIntent abrir = PendingIntent.getActivity(this, id, new Intent(this, MainActivity.class)
                .putExtra("suiri_tela", tela).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        nm.notify(id, new Notification.Builder(this, "jornada").setContentTitle("Suíri Família")
                .setContentText("Há uma novidade para você.").setVisibility(Notification.VISIBILITY_SECRET)
                .setSmallIcon(R.drawable.suiri_notificacao).setOnlyAlertOnce(true).setContentIntent(abrir)
                .setTimeoutAfter(6 * 60 * 60 * 1000L).setAutoCancel(true).build());
    }

    @Override public boolean onStartJob(JobParameters parametros) {
        NotificationManager nm = getSystemService(NotificationManager.class);
        boolean revogar = parametros.getExtras().getBoolean("revogar", false);
        if (!revogar && (!nm.areNotificationsEnabled() || nm.getNotificationChannel("jornada") == null ||
                nm.getNotificationChannel("jornada").getImportance() == NotificationManager.IMPORTANCE_NONE)) return false;
        ativo = parametros;
        ConteudoLocal conteudo = new ConteudoLocal(this);
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setUserAgentString(web.getSettings().getUserAgentString() + " SuiriFamiliaLocal/1");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return conteudo.responder(request);
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri destino = request.getUrl();
                if (request.isForMainFrame() && (PAGINA + (revogar ? "#revogar" : "")).equals(view.getUrl()) &&
                        "suiri-native".equals(destino.getScheme()) && "sincronizacao-concluida".equals(destino.getHost())) {
                    for (String tela : new String[]{"contribuicoes", "jornada"}) {
                        String acao = destino.getQueryParameter(tela);
                        if ("enviar".equals(acao) || "remover".equals(acao)) publicar(tela, "remover".equals(acao));
                    }
                    boolean tentar = "1".equals(destino.getQueryParameter("tentar"));
                    main.post(() -> {
                        concluir(tentar);
                        if (revogar && !tentar) {
                            getSystemService(JobScheduler.class).cancel(TRABALHO);
                            if ("1".equals(destino.getQueryParameter("manter"))) agendar(AvisosJornada.this, false);
                        }
                    });
                }
                return true;
            }
            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) {
                    main.post(() -> concluir(true));
                }
            }
        });
        web.loadUrl(PAGINA + (revogar ? "#revogar" : ""));
        main.postDelayed(expirou, 90000L);
        return true;
    }

    private void concluir(boolean tentar) {
        if (ativo == null) return;
        JobParameters parametros = ativo;
        liberar();
        jobFinished(parametros, tentar);
    }

    private void liberar() {
        ativo = null;
        main.removeCallbacks(expirou);
        if (web != null) {
            web.stopLoading();
            web.destroy();
            web = null;
        }
    }

    @Override public boolean onStopJob(JobParameters parametros) {
        liberar();
        return true;
    }
}
