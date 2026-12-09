package cn.roamind.journal;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import java.io.*;
import java.util.UUID;
import java.util.function.BooleanSupplier;
import org.json.JSONObject;
import static cn.roamind.journal.Json.*;

/** Copies a selected photo into a new private file before queue publication. No gallery write. */
final class QuickCaptureMedia {
    private QuickCaptureMedia(){}
    static File file(Context context,String name)throws IOException{return privateFile(context.getFilesDir(),name);}
    static File privateFile(File root,String name)throws IOException{
        if(!QuickCaptureDraft.filename(name))throw new IOException("照片文件无效。");File value=new File(root,name);
        if(!value.getCanonicalFile().getParentFile().equals(root.getCanonicalFile()))throw new IOException("照片文件无效。");return value;
    }
    static String reserveCamera(Context context)throws IOException{
        String name=UUID.randomUUID()+".jpg";if(!file(context,name).createNewFile())throw new IOException("暂时无法准备相机，请检查本机空间。");return name;
    }
    static JSONObject copy(Context context,Uri source,BooleanSupplier cancelled)throws Exception{
        if(source==null||!"content".equals(source.getScheme()))throw new IOException("请选择一张本机照片。");
        try(InputStream input=context.getContentResolver().openInputStream(source)){if(input==null)throw new IOException("这张照片暂时无法读取。");return finish(context,input,cancelled);}
    }
    static JSONObject copyCamera(Context context,String name,BooleanSupplier cancelled)throws Exception{
        File source=file(context,name);if(!source.isFile()||source.length()==0)throw new IOException("相机还没有保存照片，可以重新拍摄或从相册选择。");
        try(InputStream input=new FileInputStream(source)){return finish(context,input,cancelled);}
    }
    private static JSONObject finish(Context context,InputStream input,BooleanSupplier cancelled)throws Exception{
        File saved=copyBounded(input,context.getFilesDir(),cancelled);boolean ready=false;
        try{BitmapFactory.Options bounds=new BitmapFactory.Options();bounds.inJustDecodeBounds=true;BitmapFactory.decodeFile(saved.getPath(),bounds);
            if(bounds.outWidth<=0||bounds.outHeight<=0||bounds.outWidth>16000||bounds.outHeight>16000||(long)bounds.outWidth*bounds.outHeight>100000000L)throw new IOException("这张照片暂时无法读取，请换一张常规尺寸的照片。");
            if(cancelled.getAsBoolean())throw new IOException("本次照片快记已取消。");String mime=mime(saved.getName());JSONObject value=obj("file",saved.getName(),"uri",PrivateFileProvider.uri(context,saved.getName()).toString(),"mime",mime,"size",saved.length());ready=true;return value;
        }finally{if(!ready)saved.delete();}
    }
    static String mime(String filename)throws IOException{
        if(!QuickCaptureDraft.filename(filename))throw new IOException("照片格式无效。");return filename.endsWith(".jpg")?"image/jpeg":filename.endsWith(".png")?"image/png":"image/webp";
    }
    /** Actual production bounded/atomic copy, also exercised with faulting streams on the JVM. */
    static File copyBounded(InputStream source,File root,BooleanSupplier cancelled)throws IOException{
        BufferedInputStream input=new BufferedInputStream(source);input.mark(32);byte[] header=new byte[12];int count=0;
        while(count<header.length){int n=input.read(header,count,header.length-count);if(n<0)break;if(n==0){int one=input.read();if(one<0)break;header[count++]=(byte)one;}else count+=n;}
        input.reset();String ext=extension(header,count),stem=UUID.randomUUID().toString();File target=privateFile(root,stem+ext),temporary=new File(root,stem+".part");boolean complete=false;
        try{
            if(!temporary.createNewFile())throw new IOException("暂时无法保存照片，请检查本机空间。");
            try(FileOutputStream output=new FileOutputStream(temporary)){
                byte[] buffer=new byte[65536];long total=0;int n;
                while((n=input.read(buffer))!=-1){if(cancelled.getAsBoolean())throw new IOException("本次照片快记已取消。");if(n==0){int one=input.read();if(one<0)break;buffer[0]=(byte)one;n=1;}total+=n;if(total>QuickCaptureDraft.MAX_IMAGE)throw new IOException("照片大于 20 MB，请选择小一点的照片。");output.write(buffer,0,n);}
                if(total==0)throw new IOException("照片内容为空。");output.flush();output.getFD().sync();
            }
            if(cancelled.getAsBoolean())throw new IOException("本次照片快记已取消。");if(target.exists()||!temporary.renameTo(target))throw new IOException("照片尚未保存完成，请检查本机空间。");complete=true;return target;
        }finally{if(!complete)temporary.delete();}
    }
    private static String extension(byte[] value,int length)throws IOException{
        if(length>=3&&(value[0]&255)==255&&(value[1]&255)==216&&(value[2]&255)==255)return ".jpg";
        if(length>=8&&(value[0]&255)==137&&value[1]==80&&value[2]==78&&value[3]==71&&value[4]==13&&value[5]==10&&value[6]==26&&value[7]==10)return ".png";
        if(length>=12&&value[0]==82&&value[1]==73&&value[2]==70&&value[3]==70&&value[8]==87&&value[9]==69&&value[10]==66&&value[11]==80)return ".webp";
        throw new IOException("请选择 JPEG、PNG 或 WebP 照片。");
    }
    static void delete(Context context,String name){try{if(name!=null&&!name.isEmpty())file(context,name).delete();}catch(IOException ignored){}}
    static Bitmap avatar(Context context,int pixels){
        try{BitmapFactory.Options bounds=new BitmapFactory.Options();bounds.inJustDecodeBounds=true;try(InputStream input=context.getAssets().open("client/art/youxin-avatar.png")){BitmapFactory.decodeStream(input,null,bounds);}
            BitmapFactory.Options sample=new BitmapFactory.Options();sample.inSampleSize=1;while(bounds.outWidth/sample.inSampleSize>pixels*2||bounds.outHeight/sample.inSampleSize>pixels*2)sample.inSampleSize*=2;
            try(InputStream input=context.getAssets().open("client/art/youxin-avatar.png")){return BitmapFactory.decodeStream(input,null,sample);}
        }catch(Exception ignored){return null;}
    }
}
