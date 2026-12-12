package br.com.suirifamilia.app;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.IpPrefix;
import android.net.LinkAddress;
import android.net.LinkProperties;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.net.nsd.NsdManager;
import android.net.nsd.NsdServiceInfo;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.ext.SdkExtensions;
import android.util.Base64;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.Closeable;
import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.IOException;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;

/** Descobre salas do Arcade e entrega o convite e a resposta à conexão WebRTC da partida. */
final class ArcadeWifi {
    private static final String TIPO = "_suiriarcade._tcp.";
    private static final String PREFIXO = "Suiri-1-";
    private static final int LIMITE_SALAS = 20;
    private static final int PRAZO_BUSCA = 35000, PRAZO_SALA = 180000, PRAZO_ENTRADA = 28000;
    private static final Pattern JOGO = Pattern.compile("flappy|pong|bolhas|velha|memoria|simon");
    private static final Pattern CHAVE = Pattern.compile("[0-9a-f]{32}");
    private static final Pattern CODIGO = Pattern.compile("suiri:[a-zA-Z0-9+/]{64,5600}");
    private static final String FALHA_ENTRADA = "Não foi possível entrar. Confira o Wi-Fi e busque a sala novamente.";

    interface Eventos {
        void receber(String chave, String evento, String dado);
    }

    private final Handler tela = new Handler(Looper.getMainLooper());
    private final ExecutorService rede = Executors.newFixedThreadPool(2);
    private final NsdManager nsd;
    private final ConnectivityManager conectividade;
    private final WifiManager wifi;
    private final Eventos eventos;
    private final int extensao = Build.VERSION.SDK_INT >= 33 ? SdkExtensions.getExtensionVersion(33) : 0;
    private Sessao atual;

    ArcadeWifi(Context contexto, Eventos eventos) {
        Context app = contexto.getApplicationContext();
        nsd = app.getSystemService(NsdManager.class);
        conectividade = app.getSystemService(ConnectivityManager.class);
        wifi = app.getSystemService(WifiManager.class);
        this.eventos = eventos;
    }

    void tratar(Uri url) {
        String chave = url.getQueryParameter("chave");
        if (!valido(CHAVE, chave)) return;
        String comando = url.getHost();
        if (comando == null) return;
        String jogo = url.getQueryParameter("jogo");
        String codigo = url.getQueryParameter("codigo");
        if ("arcade-wifi-publicar".equals(comando) && valido(JOGO, jogo)) {
            String sala = lerIdSala(codigo, jogo, "convite");
            if (sala != null) publicar(chave, jogo, codigo, sala);
            else eventos.receber(chave, "erro", "Não foi possível anunciar esta sala. Use o QR.");
        } else if ("arcade-wifi-buscar".equals(comando) && valido(JOGO, jogo)) {
            buscar(chave, jogo);
        } else if (atual != null && atual.chave.equals(chave)) {
            switch (comando) {
                case "arcade-wifi-entrar": entrar(atual, url.getQueryParameter("nome")); break;
                case "arcade-wifi-responder":
                    if (atual.entrando && valido(CODIGO, codigo)) atual.resposta.offer(codigo);
                    break;
                case "arcade-wifi-parar": parar(); break;
            }
        }
    }

    private Sessao iniciar(String chave, String jogo) {
        parar();
        Sessao sessao = null;
        if (conectividade != null && nsd != null) {
            for (Network network : conectividade.getAllNetworks()) {
                NetworkCapabilities capacidades = conectividade.getNetworkCapabilities(network);
                if (capacidades == null || !capacidades.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)
                        || capacidades.hasTransport(NetworkCapabilities.TRANSPORT_VPN)) continue;
                LinkProperties propriedades = conectividade.getLinkProperties(network);
                if (propriedades == null || propriedades.getLinkAddresses().isEmpty()) continue;
                sessao = new Sessao(chave, jogo, network, propriedades.getLinkAddresses());
                break;
            }
        }
        if (sessao == null) {
            eventos.receber(chave, "erro", "Conecte os dois celulares ao mesmo Wi-Fi.");
            return null;
        }
        atual = sessao;
        if (extensao < 7 && wifi != null) {
            try {
                sessao.multicast = wifi.createMulticastLock("SuiriArcade");
                sessao.multicast.acquire();
            } catch (RuntimeException erro) {
                falha(sessao, "Não foi possível usar a descoberta no Wi-Fi. Use o QR.");
                return null;
            }
        }
        return sessao;
    }

    private void publicar(String chave, String jogo, String codigo, String sala) {
        Sessao sessao = iniciar(chave, jogo);
        if (sessao == null) return;
        String nome = PREFIXO + jogo + "-" + UUID.randomUUID().toString().substring(0, 8);
        prazo(sessao, PRAZO_SALA, "O anúncio expirou. Você pode usar o QR ou criar a sala novamente.");
        rede.execute(() -> {
            try (ServerSocket servidor = new ServerSocket(0, 4, sessao.enderecoLocal())) {
                sessao.guardarServidor(servidor);
                tela.post(() -> registrar(sessao, nome, servidor.getLocalPort()));
                while (!sessao.fechada) {
                    Socket conexao = servidor.accept();
                    try (Socket visitante = conexao) {
                        if (!sessao.vizinho(visitante.getInetAddress())) continue;
                        sessao.guardarSocket(visitante);
                        visitante.setSoTimeout(11000);
                        DataInputStream entrada = new DataInputStream(visitante.getInputStream());
                        DataOutputStream saida = new DataOutputStream(visitante.getOutputStream());
                        if (!nome.equals(entrada.readUTF())) continue;
                        saida.writeUTF(codigo);
                        String resposta = entrada.readUTF();
                        if (!sala.equals(lerIdSala(resposta, jogo, "resposta"))) continue;
                        saida.writeUTF("ok");
                        tela.post(() -> concluir(sessao, "resposta", resposta));
                        return;
                    } catch (IOException erro) {
                        if (servidor.isClosed()) throw erro;
                    }
                }
            } catch (IOException | RuntimeException erro) {
                tela.post(() -> falha(sessao, "Não foi possível anunciar a sala no Wi-Fi. Use o QR."));
            }
        });
    }

    private void registrar(Sessao sessao, String nome, int porta) {
        if (atual != sessao) return;
        NsdServiceInfo servico = new NsdServiceInfo();
        servico.setServiceName(nome);
        servico.setServiceType(TIPO);
        servico.setPort(porta);
        if (extensao >= 3) servico.setNetwork(sessao.network);
        sessao.registro = new NsdManager.RegistrationListener() {
            @Override public void onServiceRegistered(NsdServiceInfo info) {
                tela.post(() -> {
                    if (atual != sessao) return;
                    if (nome.equals(info.getServiceName())) eventos.receber(sessao.chave, "publicada", nome);
                    else falha(sessao, "Crie uma nova sala ou use o QR.");
                });
            }
            @Override public void onRegistrationFailed(NsdServiceInfo info, int erro) {
                tela.post(() -> falha(sessao, "Não foi possível anunciar a sala no Wi-Fi. Use o QR."));
            }
            @Override public void onServiceUnregistered(NsdServiceInfo info) {}
            @Override public void onUnregistrationFailed(NsdServiceInfo info, int erro) {}
        };
        try {
            nsd.registerService(servico, NsdManager.PROTOCOL_DNS_SD, sessao.registro);
        } catch (RuntimeException erro) {
            falha(sessao, "Não foi possível anunciar a sala no Wi-Fi. Use o QR.");
        }
    }

    private void buscar(String chave, String jogo) {
        Sessao sessao = iniciar(chave, jogo);
        if (sessao == null) return;
        prazo(sessao, PRAZO_BUSCA, "Toque em Buscar salas para atualizar a lista do Wi-Fi.");
        String erroBusca = "Não foi possível buscar salas no Wi-Fi. Tente novamente ou use o QR.";
        sessao.busca = new NsdManager.DiscoveryListener() {
            @Override public void onDiscoveryStarted(String tipo) {}
            @Override public void onDiscoveryStopped(String tipo) {}
            @Override public void onStartDiscoveryFailed(String tipo, int erro) {
                tela.post(() -> falha(sessao, erroBusca));
            }
            @Override public void onStopDiscoveryFailed(String tipo, int erro) {}
            @Override public void onServiceFound(NsdServiceInfo info) {
                tela.post(() -> atualizarLista(sessao, info, true));
            }
            @Override public void onServiceLost(NsdServiceInfo info) {
                tela.post(() -> atualizarLista(sessao, info, false));
            }
        };
        try {
            if (extensao >= 3) {
                nsd.discoverServices(TIPO, NsdManager.PROTOCOL_DNS_SD, sessao.network, tela::post, sessao.busca);
            } else {
                nsd.discoverServices(TIPO, NsdManager.PROTOCOL_DNS_SD, sessao.busca);
            }
        } catch (RuntimeException erro) {
            falha(sessao, erroBusca);
        }
    }

    private void atualizarLista(Sessao sessao, NsdServiceInfo info, boolean encontrada) {
        if (atual != sessao || sessao.entrando) return;
        String nome = info.getServiceName();
        if (nome == null || !nome.matches(PREFIXO + sessao.jogo + "-[0-9a-f]{8}")) return;
        if (encontrada && sessao.salas.size() < LIMITE_SALAS && sessao.salas.put(nome, info) == null) {
            eventos.receber(sessao.chave, "encontrada", nome);
        } else if (!encontrada && sessao.salas.remove(nome) != null) {
            eventos.receber(sessao.chave, "perdida", nome);
        }
    }

    @SuppressWarnings("deprecation")
    private void entrar(Sessao sessao, String nome) {
        if (sessao.busca == null || sessao.entrando) return;
        NsdServiceInfo servico = sessao.salas.get(nome);
        if (servico == null) {
            falha(sessao, "A sala saiu da lista. Toque em Buscar salas novamente.");
            return;
        }
        sessao.entrando = true;
        prazo(sessao, PRAZO_ENTRADA, FALHA_ENTRADA);
        sessao.resolucao = new NsdManager.ResolveListener() {
            @Override public void onResolveFailed(NsdServiceInfo info, int erro) {
                tela.post(() -> falha(sessao, FALHA_ENTRADA));
            }
            @Override public void onServiceResolved(NsdServiceInfo info) {
                tela.post(() -> {
                    if (atual != sessao) return;
                    sessao.resolucao = null;
                    rede.execute(() -> trocarCodigos(sessao, nome, info));
                });
            }
        };
        try {
            nsd.resolveService(servico, sessao.resolucao);
        } catch (RuntimeException erro) {
            falha(sessao, FALHA_ENTRADA);
        }
    }

    @SuppressWarnings("deprecation")
    private void trocarCodigos(Sessao sessao, String nome, NsdServiceInfo info) {
        try {
            List<InetAddress> enderecos = extensao >= 7 ? info.getHostAddresses() : Collections.singletonList(info.getHost());
            if (info.getPort() < 1 || info.getPort() > 65535) throw new IOException();
            try (Socket socket = conectar(sessao, enderecos, info.getPort())) {
                socket.setSoTimeout(5000);
                DataOutputStream saida = new DataOutputStream(socket.getOutputStream());
                DataInputStream entrada = new DataInputStream(socket.getInputStream());
                saida.writeUTF(nome);
                String oferta = entrada.readUTF();
                String sala = lerIdSala(oferta, sessao.jogo, "convite");
                if (sala == null) throw new IOException();
                tela.post(() -> {
                    if (atual == sessao) eventos.receber(sessao.chave, "oferta", oferta);
                });
                String resposta = sessao.resposta.poll(9000, TimeUnit.MILLISECONDS);
                if (!sala.equals(lerIdSala(resposta, sessao.jogo, "resposta"))) throw new IOException();
                saida.writeUTF(resposta);
                if (!"ok".equals(entrada.readUTF())) throw new IOException();
                tela.post(() -> concluir(sessao, "enviada", ""));
            }
        } catch (InterruptedException erro) {
            Thread.currentThread().interrupt();
        } catch (IOException | RuntimeException erro) {
            tela.post(() -> falha(sessao, FALHA_ENTRADA));
        }
    }

    private static Socket conectar(Sessao sessao, List<InetAddress> enderecos, int porta) throws IOException {
        for (InetAddress endereco : enderecos) {
            if (sessao.fechada) break;
            if (!sessao.vizinho(endereco)) continue;
            Socket socket = sessao.network.getSocketFactory().createSocket();
            try {
                sessao.guardarSocket(socket);
                socket.connect(new InetSocketAddress(endereco, porta), 2200);
                return socket;
            } catch (IOException erro) {
                fechar(socket);
            }
        }
        throw new IOException();
    }

    private void prazo(Sessao sessao, int ms, String motivo) {
        if (sessao.prazo != null) tela.removeCallbacks(sessao.prazo);
        sessao.prazo = () -> falha(sessao, motivo);
        tela.postDelayed(sessao.prazo, ms);
    }

    private void falha(Sessao sessao, String motivo) {
        concluir(sessao, "erro", motivo);
    }

    private void concluir(Sessao sessao, String evento, String dado) {
        if (atual != sessao) return;
        parar();
        eventos.receber(sessao.chave, evento, dado);
    }

    void suspender() {
        if (atual != null) falha(atual, "O Wi-Fi foi pausado. Busque salas novamente ou use o QR.");
    }

    void parar() {
        Sessao sessao = atual;
        if (sessao == null) return;
        atual = null;
        sessao.fechar();
        if (sessao.prazo != null) tela.removeCallbacks(sessao.prazo);
        if (extensao >= 7 && sessao.resolucao != null) {
            try { nsd.stopServiceResolution(sessao.resolucao); }
            catch (IllegalArgumentException ignored) {}
        }
        if (sessao.busca != null) {
            try { nsd.stopServiceDiscovery(sessao.busca); }
            catch (IllegalArgumentException ignored) {}
        }
        if (sessao.registro != null) {
            try { nsd.unregisterService(sessao.registro); }
            catch (IllegalArgumentException ignored) {}
        }
        if (sessao.multicast != null && sessao.multicast.isHeld()) sessao.multicast.release();
    }

    void destruir() {
        parar();
        rede.shutdownNow();
    }

    private static boolean valido(Pattern padrao, String texto) {
        return texto != null && padrao.matcher(texto).matches();
    }

    private static String lerIdSala(String codigo, String jogo, String tipo) {
        if (!valido(CODIGO, codigo)) return null;
        try {
            byte[] bytes = Base64.decode(codigo.substring(6), Base64.DEFAULT);
            JSONObject dados = new JSONObject(new String(bytes, StandardCharsets.UTF_8));
            String sala = dados.optString("codigo");
            if (tipo.equals(dados.optString("tipo")) && jogo.equals(dados.optString("jogo")) && valido(CHAVE, sala)) return sala;
        } catch (IllegalArgumentException | JSONException ignored) {}
        return null;
    }

    private static void fechar(Closeable recurso) {
        if (recurso == null) return;
        try { recurso.close(); } catch (IOException ignored) {}
    }

    private static final class Sessao {
        final String chave, jogo;
        final Network network;
        final List<LinkAddress> enderecos;
        final Map<String, NsdServiceInfo> salas = new HashMap<>();
        final ArrayBlockingQueue<String> resposta = new ArrayBlockingQueue<>(1);
        volatile boolean fechada;
        boolean entrando;
        NsdManager.RegistrationListener registro;
        NsdManager.DiscoveryListener busca;
        NsdManager.ResolveListener resolucao;
        WifiManager.MulticastLock multicast;
        Runnable prazo;
        private ServerSocket servidor;
        private Socket socket;

        Sessao(String chave, String jogo, Network network, List<LinkAddress> enderecos) {
            this.chave = chave;
            this.jogo = jogo;
            this.network = network;
            this.enderecos = enderecos;
        }

        InetAddress enderecoLocal() {
            for (LinkAddress endereco : enderecos) {
                if (endereco.getAddress() instanceof Inet4Address) return endereco.getAddress();
            }
            return enderecos.get(0).getAddress();
        }

        boolean vizinho(InetAddress remoto) {
            if (remoto == null || remoto.isAnyLocalAddress() || remoto.isLoopbackAddress() || remoto.isMulticastAddress()) return false;
            for (LinkAddress endereco : enderecos) {
                InetAddress local = endereco.getAddress();
                if (!local.equals(remoto) && new IpPrefix(local, endereco.getPrefixLength()).contains(remoto)) return true;
            }
            return false;
        }

        synchronized void guardarServidor(ServerSocket servidor) throws IOException {
            if (fechada) throw new IOException();
            this.servidor = servidor;
        }

        synchronized void guardarSocket(Socket socket) throws IOException {
            if (fechada) throw new IOException();
            this.socket = socket;
        }

        synchronized void fechar() {
            fechada = true;
            ArcadeWifi.fechar(servidor);
            ArcadeWifi.fechar(socket);
            resposta.offer("");
        }
    }
}
