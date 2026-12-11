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

import java.time.Duration;
import java.time.ZonedDateTime;

public final class SincronizacaoDiaria extends JobService {
    private static final int TRABALHO = 21407;
    private static final int HORA_LOCAL = 21;
    private static final String PAGINA = ConteudoLocal.RAIZ + "sincronizar.html";
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable expirou = () -> concluir(true);
    private WebView web;
    private JobParameters ativo;

    static void agendar(Context contexto, boolean reagendar) {
        JobScheduler agenda = contexto.getSystemService(JobScheduler.class);
        if (agenda == null || (!reagendar && agenda.getPendingJob(TRABALHO) != null)) return;
        ZonedDateTime agora = ZonedDateTime.now();
        ZonedDateTime quando = agora.withHour(HORA_LOCAL).withMinute(0).withSecond(0).withNano(0);
        if (!quando.isAfter(agora)) quando = quando.plusDays(1);
        JobInfo trabalho = new JobInfo.Builder(TRABALHO, new ComponentName(contexto, SincronizacaoDiaria.class))
                .setMinimumLatency(Duration.between(agora, quando).toMillis())
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setBackoffCriteria(30 * 60 * 1000L, JobInfo.BACKOFF_POLICY_EXPONENTIAL)
                .setPersisted(true)
                .build();
        agenda.schedule(trabalho);
    }

    @Override public boolean onStartJob(JobParameters parametros) {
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
                if (request.isForMainFrame() && PAGINA.equals(view.getUrl()) &&
                        "suiri-native".equals(destino.getScheme()) && "sincronizacao-concluida".equals(destino.getHost())) {
                    boolean tentar = "1".equals(destino.getQueryParameter("tentar"));
                    main.post(() -> concluir(tentar));
                }
                return true;
            }
            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame() && PAGINA.equals(request.getUrl().toString())) {
                    main.post(() -> concluir(true));
                }
            }
        });
        web.loadUrl(PAGINA);
        main.postDelayed(expirou, 90000L);
        return true;
    }

    private void concluir(boolean tentar) {
        if (ativo == null) return;
        JobParameters parametros = ativo;
        liberar();
        jobFinished(parametros, tentar);
        if (!tentar) main.post(() -> agendar(this, true));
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
