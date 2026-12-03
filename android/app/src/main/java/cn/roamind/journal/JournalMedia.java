package cn.roamind.journal;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.util.Base64;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Public artwork is fetched without account credentials and cached in the app's disposable cache. */
final class JournalMedia {
    final Context context;
    final ExecutorService workers = Executors.newFixedThreadPool(3);
    private final File folder;
    JournalMedia(Context context) {
        this.context = context.getApplicationContext();
        folder = new File(context.getCacheDir(), "public-journal");
    }
    static String hash(String s) throws Exception {
        byte[] bytes=MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8));
        StringBuilder hex=new StringBuilder();
        for(byte b:bytes)hex.append(String.format(java.util.Locale.ROOT,"%02x",b & 255));
        return hex.toString();
    }
    File material(String ref,String origin,String revision,String kind) throws Exception {
        if(ref.isEmpty())throw new IOException("缺少素材");
        if(!folder.isDirectory()&&!folder.mkdirs()&&!folder.isDirectory())throw new IOException("无法缓存素材");
        File target=new File(folder,hash(origin+"\n"+revision+"\n"+kind+"\n"+ref));
        if(target.isFile()&&target.length()>0)return target;
        File tmp=File.createTempFile("material-", ".part", folder);
        HttpURLConnection conn=null;
        try {
            InputStream in;
            if(origin.isEmpty()&&ref.matches("asset:journal/[a-z0-9.-]+")) {
                in=context.getAssets().open(ref.substring(6));
            } else if(ref.startsWith("data:"+kind+"/")&&ref.indexOf(";base64,")>0) {
                int offset=ref.indexOf(";base64,")+8;
                if(ref.length()-offset>36*1024*1024)throw new IOException("素材过大");
                in=new ByteArrayInputStream(Base64.decode(ref.substring(offset),Base64.DEFAULT));
            } else {
                if(origin.isEmpty())throw new IOException("缺少服务地址");
                URI uri=new URI(origin).resolve(ref);
                if(uri.getHost()==null||uri.getUserInfo()!=null||
                    !("https".equals(uri.getScheme())||("http".equals(uri.getScheme())&&uri.getRawAuthority().equals(new URI(origin).getRawAuthority())&&origin.startsWith("http://"))))
                    throw new IOException("不支持此素材地址");
                conn=(HttpURLConnection)uri.toURL().openConnection();
                conn.setInstanceFollowRedirects(false);conn.setConnectTimeout(7000);conn.setReadTimeout(20000);
                if(conn.getResponseCode()!=200)throw new IOException("未取得素材");
                in=conn.getInputStream();
            }
            try(InputStream source=in;OutputStream out=new FileOutputStream(tmp)) {
                byte[] buf=new byte[32768];int count,total=0;
                while((count=source.read(buf))!=-1){total+=count;if(total>26*1024*1024)throw new IOException("素材过大");out.write(buf,0,count);}
                if(total==0)throw new IOException("素材为空");
            }
            if(!tmp.renameTo(target)&&!target.isFile())throw new IOException("无法保存素材");
            return target;
        } finally {tmp.delete();if(conn!=null)conn.disconnect();}
    }
    interface ImageResult {void accept(Bitmap image);}
    void image(MainActivity a,String ref,String origin,String revision,ImageResult done) {
        workers.execute(()->{
            Bitmap result=null;
            try {
                File f=material(ref,origin,revision,"image");
                BitmapFactory.Options o=new BitmapFactory.Options();o.inJustDecodeBounds=true;
                BitmapFactory.decodeFile(f.getPath(),o);
                o.inSampleSize=1;while(Math.max(o.outWidth,o.outHeight)/o.inSampleSize>2000)o.inSampleSize*=2;
                o.inJustDecodeBounds=false; result=BitmapFactory.decodeFile(f.getPath(),o);
            }catch(Exception ignored){}
            Bitmap image=result; a.main.post(()->{if(!a.isDestroyed()&&!a.isFinishing())done.accept(image);});
        });
    }
}
