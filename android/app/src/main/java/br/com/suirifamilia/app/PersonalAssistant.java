package br.com.suirifamilia.app;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.SystemClock;
import android.util.Base64;
import android.webkit.WebView;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.Collections;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

/** Messages only from the first-party top-level organizer. No database access. */
final class PersonalAssistant {
    private final MainActivity owner;
    private final ExecutorService images=Executors.newSingleThreadExecutor();
    private LocalAi ai;
    private VoiceAssistant voice;
    private Uri photo;
    private String shared;
    private long expires;
    private volatile int epoch;
    private boolean processing;
    private final String origin="https://fisaroamazon-arch.github.io";
    PersonalAssistant(MainActivity owner,WebView view){
        this.owner=owner;
        if(!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER))return;
        WebViewCompat.addWebMessageListener(view,"SuiriLocal",Collections.singleton(origin),
            (web,message,source,mainFrame,reply)->{
                if(!mainFrame||!(origin.equals(source.toString())||(origin+"/").equals(source.toString()))||!owner.assistantAllowed())return;
                String id="";
                try{
                    String data=message.getData();
                    if(data==null||data.length()>6900000)return;
                    JSONObject q=new JSONObject(data);
                    id=q.getString("id");
                    if(!id.matches("[a-zA-Z0-9_-]{1,72}"))return;
                    run(q,id,reply);
                }catch(Exception e){send(reply,id,null,"Não foi possível concluir a operação local.");}
            });
    }
    void receive(Intent intent){
        if(intent==null||!Intent.ACTION_SEND.equals(intent.getAction()))return;
        discard();
        try{
            String mime=intent.getType();
            if("text/plain".equals(mime)){
                CharSequence raw=intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
                if(raw!=null)shared=raw.subSequence(0,Math.min(3000,raw.length())).toString();
            }else if(mime!=null&&mime.startsWith("image/")){
                Uri u=intent.getParcelableExtra(Intent.EXTRA_STREAM);
                if(u!=null&&"content".equals(u.getScheme())&&(intent.getFlags()&Intent.FLAG_GRANT_READ_URI_PERMISSION)!=0)photo=u;
            }
            expires=SystemClock.elapsedRealtime()+120000;
        }catch(Exception e){discard();}
        intent.removeExtra(Intent.EXTRA_STREAM);intent.removeExtra(Intent.EXTRA_TEXT);intent.setClipData(null);intent.setAction(null);
    }
    private void discard(){shared=null;photo=null;expires=0;}
    private void send(JavaScriptReplyProxy r,String id,Object data,String error){
        try{r.postMessage(new JSONObject().put("id",id).put("value",data).put("error",error).toString());}catch(Exception ignored){}
    }
    private void run(JSONObject q,String id,JavaScriptReplyProxy reply)throws Exception{
        String op=q.getString("op"),model=q.optString("model"),job=q.optString("job");
        if(SystemClock.elapsedRealtime()>expires)discard();
        if(op.equals("pending")){send(reply,id,photo!=null||shared!=null,null);return;}
        if(op.equals("clear")){stop();discard();send(reply,id,true,null);return;}
        if(op.equals("share")){
            if(photo!=null){
                Uri uri=photo;discard();image(reply,id,uri,null);return;
            }
            String t=shared;discard();
            send(reply,id,new JSONObject().put("text",t),t==null?"Compartilhamento expirado.":null);return;
        }
        if(op.equals("ocr")){image(reply,id,null,q.getString("image"));return;}
        if(ai==null)ai=new LocalAi(owner);
        if(voice==null)voice=new VoiceAssistant(owner);
        Object out=true;
        switch(op){
            case "status":out=new JSONObject(ai.status()).put("voice",new JSONObject(voice.status()));break;
            case "ask":out=ai.ask(model,q.optString("prompt"),q.optString("image"),job);break;
            case "download":out=ai.fetch(model,job,q.optBoolean("metered"));break;
            case "play":out=ai.retryPack();break;
            case "remove":out=ai.remove(model);break;
            case "cancel":ai.cancel();voice.stop();break;
            case "take":out=ai.take(job);break;
            case "listen":voice.listen(q.optBoolean("network"));break;
            case "finish":voice.finishListening();break;
            case "speak":voice.speak(q.optString("text"));break;
            case "voice":out=voice.take();break;
            default:throw new IllegalArgumentException();
        }
        send(reply,id,out,Boolean.FALSE.equals(out)?(ai.lastError().isEmpty()?"Operação indisponível.":ai.lastError()):null);
    }
    private void image(JavaScriptReplyProxy reply,String id,Uri uri,String image){
        if(processing){send(reply,id,null,"Aguarde a leitura anterior.");return;}
        processing=true;
        final int ticket=epoch;
        images.execute(()->{
            try{
                byte[] data;
                if(uri!=null){
                    try(InputStream in=owner.getContentResolver().openInputStream(uri);ByteArrayOutputStream buf=new ByteArrayOutputStream()){
                        byte[] chunk=new byte[32768];int n;
                        while((n=in.read(chunk))!=-1){if(ticket!=epoch||buf.size()+n>15000000)throw new Exception();buf.write(chunk,0,n);}
                        data=buf.toByteArray();
                    }
                }else data=Base64.decode(image,Base64.DEFAULT);
                BitmapFactory.Options o=new BitmapFactory.Options();o.inJustDecodeBounds=true;
                BitmapFactory.decodeByteArray(data,0,data.length,o);
                if(o.outWidth<=0||o.outHeight<=0||Math.max(o.outWidth,o.outHeight)>20000)throw new Exception();
                o.inJustDecodeBounds=false;o.inSampleSize=1;
                while(Math.max(o.outWidth,o.outHeight)/o.inSampleSize>1920)o.inSampleSize*=2;
                Bitmap bitmap=BitmapFactory.decodeByteArray(data,0,data.length,o);
                if(bitmap==null||ticket!=epoch)throw new Exception();
                JSONObject out=new JSONObject();
                if(uri!=null){
                    ByteArrayOutputStream jpeg=new ByteArrayOutputStream();bitmap.compress(Bitmap.CompressFormat.JPEG,85,jpeg);
                    out.put("image",Base64.encodeToString(jpeg.toByteArray(),Base64.NO_WRAP));
                }else{
                    try(com.google.mlkit.vision.text.TextRecognizer reader=TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)){
                        String text=com.google.android.gms.tasks.Tasks.await(reader.process(InputImage.fromBitmap(bitmap,0)),25,java.util.concurrent.TimeUnit.SECONDS).getText();
                        out.put("text",text.substring(0,Math.min(text.length(),8500)));
                    }
                }
                owner.runOnUiThread(()->finish(reply,id,ticket,out));
            }catch(Exception|OutOfMemoryError e){owner.runOnUiThread(()->finish(reply,id,ticket,null));}
        });
    }
    private void finish(JavaScriptReplyProxy r,String id,int ticket,JSONObject out){
        processing=false;
        if(ticket==epoch&&owner.assistantAllowed())send(r,id,out,out==null?"Imagem ilegível ou muito grande.":null);
    }
    void permission(boolean ok){if(voice!=null)voice.permissionResult(ok);}
    void stop(){epoch++;if(ai!=null)ai.clear();if(voice!=null)voice.stop();}
    void close(){stop();discard();images.shutdownNow();if(ai!=null)ai.close();if(voice!=null)voice.close();}
}
