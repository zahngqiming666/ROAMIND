package cn.roamind.journal;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.view.View;
import android.widget.ImageView;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.lang.ref.WeakReference;
import java.net.HttpURLConnection;
import java.net.URI;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

/** A supplier may replace its image at the same URL. HTTP revalidation is left to its origin. */
final class CatalogueCover {
    private static final int MAX_BYTES=8*1024*1024;
    private static final ThreadPoolExecutor decoders=new ThreadPoolExecutor(2,3,20,TimeUnit.SECONDS,
            new ArrayBlockingQueue<Runnable>(100),r->{Thread t=new Thread(r,"roamind-catalogue-image");t.setDaemon(true);return t;});
    static final class Picture extends ImageView {
        View host;
        Picture(MainActivity activity){super(activity);}
        void bind(View container){
            host=container;
            host.setVisibility(getDrawable()==null?View.GONE:View.VISIBLE);
        }
        void display(Bitmap bitmap){
            setImageBitmap(bitmap);
            if(host!=null)host.setVisibility(bitmap==null?View.GONE:View.VISIBLE);
        }
    }
    static void load(MainActivity a,Picture image,String path,int width,int height){
        if(path==null||path.trim().isEmpty())return;
        String origin=a.api!=null?a.api.base:a.allowLocalConnection()?a.prefs.getString("base",""):a.marketOrigin();
        URI base=origin.isEmpty()?null:URI.create(origin+"/");
        final URI uri;
        try {
            URI requested=new URI(path.trim());
            uri=requested.isAbsolute()?requested:base==null?null:base.resolve(requested);
        }catch(Exception badUrl){return;}
        if(!allowed(uri,base,a.allowLocalConnection()))return;
        String owner=a.owner;
        String token=a.api==null?"":a.api.token;
        boolean local=a.allowLocalConnection();
        WeakReference<Picture> view=new WeakReference<>(image);
        try{
            decoders.execute(()->{
                if(view.get()==null)return;
                Bitmap decoded=null;
                try{decoded=fetch(uri,base,local,token,width,height);}catch(IOException | IllegalArgumentException ignored){}
                final Bitmap result=decoded;
                a.main.post(()->{
                    Picture target=view.get();
                    if(target!=null && !a.isDestroyed() && owner.equals(a.owner))target.display(result);
                });
            });
        }catch(java.util.concurrent.RejectedExecutionException busy){/* A subsequent screen refresh will retry. */}
    }
    private static boolean sameOrigin(URI a,URI b){
        if(a==null||b==null||a.getHost()==null||b.getHost()==null)return false;
        return a.getScheme().equalsIgnoreCase(b.getScheme())&&a.getHost().equalsIgnoreCase(b.getHost())
                && port(a)==port(b);
    }
    private static int port(URI uri){return uri.getPort()<0?("https".equalsIgnoreCase(uri.getScheme())?443:80):uri.getPort();}
    private static boolean allowed(URI uri,URI base,boolean local){
        if(uri==null||uri.getHost()==null||uri.getUserInfo()!=null||uri.getFragment()!=null)return false;
        return "https".equalsIgnoreCase(uri.getScheme()) || local && "http".equalsIgnoreCase(uri.getScheme()) && sameOrigin(uri,base);
    }
    private static Bitmap fetch(URI uri,URI base,boolean local,String token,int width,int height)throws IOException{
        for(int hop=0;hop<4;hop++){
            HttpURLConnection c=(HttpURLConnection)uri.toURL().openConnection();
            c.setInstanceFollowRedirects(false);c.setUseCaches(false);
            c.setConnectTimeout(5000);c.setReadTimeout(7000);c.setRequestProperty("Accept","image/*");
            if(sameOrigin(uri,base)&&uri.getPath().startsWith("/api/v1/")&&!token.isEmpty())c.setRequestProperty("Authorization","Bearer "+token);
            try{
                int status=c.getResponseCode();
                if(status==301||status==302||status==303||status==307||status==308){
                    String dest=c.getHeaderField("Location");if(dest==null)return null;
                    URI next=uri.resolve(dest);
                    if(!allowed(next,base,local)||("https".equalsIgnoreCase(uri.getScheme())&&!"https".equalsIgnoreCase(next.getScheme())))return null;
                    uri=next;continue;
                }
                if(status!=200 || c.getContentLengthLong()>MAX_BYTES)return null;
                try(InputStream in=c.getInputStream();ByteArrayOutputStream bytes=new ByteArrayOutputStream()){
                    byte[] chunk=new byte[16384];int n;
                    while((n=in.read(chunk))!=-1){
                        if(bytes.size()+n>MAX_BYTES)return null;
                        bytes.write(chunk,0,n);
                    }
                    byte[] source=bytes.toByteArray();BitmapFactory.Options opts=new BitmapFactory.Options();
                    opts.inJustDecodeBounds=true;BitmapFactory.decodeByteArray(source,0,source.length,opts);
                    if(opts.outWidth<1||opts.outHeight<1 || (long)opts.outWidth*opts.outHeight>120000000L)return null;
                    opts.inJustDecodeBounds=false;opts.inSampleSize=1;
                    while(Math.max(opts.outWidth,opts.outHeight)/opts.inSampleSize>2304 ||
                        opts.outWidth/(2*opts.inSampleSize)>=width&&opts.outHeight/(2*opts.inSampleSize)>=height)opts.inSampleSize*=2;
                    return BitmapFactory.decodeByteArray(source,0,source.length,opts);
                }
            }finally{c.disconnect();}
        }
        return null;
    }
}
