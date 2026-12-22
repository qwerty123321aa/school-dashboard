package io.github.qwerty123321aa.schooldashboard;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.*;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;

@CapacitorPlugin(name="SchoolUpdates")
public class SchoolUpdates extends Plugin {
    private static final String REPO = "qwerty123321aa/school-dashboard";
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private volatile Release latest;

    private static class Release {
        int code;
        String version, url, hash, notes;
        long bytes;
    }

    private PackageInfo current() throws Exception {
        return getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), PackageManager.GET_SIGNATURES);
    }
    private static long code(PackageInfo p) {
        return Build.VERSION.SDK_INT >= 28 ? p.getLongVersionCode() : p.versionCode;
    }
    private File target() { return new File(getContext().getCacheDir(), "school-update.apk"); }

    private static HttpsURLConnection open(String address) throws Exception {
        for (int i=0; i<5; i++) {
            URL url = new URL(address);
            if (!"https".equals(url.getProtocol()) || !Arrays.asList("api.github.com", "github.com",
                "release-assets.githubusercontent.com", "objects.githubusercontent.com").contains(url.getHost()))
                throw new IOException();
            HttpsURLConnection c=(HttpsURLConnection)url.openConnection();
            c.setInstanceFollowRedirects(false);
            c.setUseCaches(false);
            c.setRequestProperty("User-Agent","SchoolDashboard-Android");
            c.setConnectTimeout(12000);
            c.setReadTimeout(30000);
            int status=c.getResponseCode();
            if (status==200) return c;
            String next=c.getHeaderField("Location");
            c.disconnect();
            if(status<300 || status>=400 || next==null) throw new IOException();
            address=next;
        }
        throw new IOException();
    }

    private Release fetch() throws Exception {
        HttpsURLConnection c=open("https://api.github.com/repos/"+REPO+"/releases/latest");
        ByteArrayOutputStream body=new ByteArrayOutputStream();
        try(InputStream in=c.getInputStream()) {
            byte[] buf=new byte[8192];
            int n;
            while((n=in.read(buf))!=-1) {
                if(body.size()+n>1024*1024) throw new IOException();
                body.write(buf,0,n);
            }
        } finally { c.disconnect(); }
        JSONObject info=new JSONObject(body.toString("UTF-8"));
        String tag=info.getString("tag_name");
        if (!tag.matches("android-[0-9]+[.][0-9]+[.][0-9]+-[0-9]+") ||
            info.getBoolean("draft") || info.getBoolean("prerelease")) throw new IOException();
        Release r=new Release();
        r.code=Integer.parseInt(tag.split("-")[2]);
        r.version=tag.split("-")[1];
        r.notes=info.optString("body","").trim();
        if (r.notes.length()>1800) r.notes=r.notes.substring(0,1800);
        JSONArray assets=info.getJSONArray("assets");
        for(int i=0;i<assets.length();i++) {
            JSONObject a=assets.getJSONObject(i);
            if(!"School-Dashboard.apk".equals(a.getString("name"))) continue;
            r.bytes=a.getLong("size");
            r.hash=a.getString("digest");
            r.url="https://github.com/"+REPO+"/releases/download/"+tag+"/School-Dashboard.apk";
            if(r.bytes>0 && r.bytes<=134217728 && r.hash.matches("sha256:[0-9a-f]{64}")) return r;
        }
        throw new IOException();
    }

    @PluginMethod public void check(PluginCall call) {
        worker.execute(()->{
            try {
                PackageInfo installed=current();
                Release r=fetch();
                JSObject result=new JSObject();
                result.put("installed",installed.versionName);
                result.put("build",code(installed));
                result.put("code",r.code);
                result.put("version",r.version);
                result.put("notes",r.notes);
                result.put("bytes",r.bytes);
                latest=r;
                if(r.code<=code(installed)) target().delete();
                call.resolve(result);
            } catch(Exception e) { call.reject("Не удалось проверить версию. Проверьте доступ к GitHub и повторите позже."); }
        });
    }

    private boolean valid(File f, Release r) throws Exception {
        if(f.length()!=r.bytes) return false;
        MessageDigest sha=MessageDigest.getInstance("SHA-256");
        try(InputStream in=new FileInputStream(f)) {
            byte[] buf=new byte[65536];
            int n;
            while((n=in.read(buf))!=-1) sha.update(buf,0,n);
        }
        StringBuilder hash=new StringBuilder("sha256:");
        for(byte b:sha.digest()) hash.append(String.format("%02x",b & 255));
        if(!hash.toString().equals(r.hash)) return false;
        PackageInfo apk=getContext().getPackageManager().getPackageArchiveInfo(f.getPath(),PackageManager.GET_SIGNATURES);
        PackageInfo old=current();
        return apk!=null && old.packageName.equals(apk.packageName) && code(apk)==r.code &&
            code(apk)>code(old) && r.version.equals(apk.versionName) &&
            old.signatures!=null && old.signatures.length==1 && Arrays.equals(old.signatures,apk.signatures);
    }

    @PluginMethod public void prepare(PluginCall call) {
        worker.execute(()->{
            Release r=latest;
            File f=target();
            try {
                if(r==null || r.code!=call.getInt("code",-1) || r.code<=code(current())) {
                    call.reject("Проверьте версию ещё раз."); return;
                }
                if(!valid(f,r)) {
                    f.delete();
                    HttpsURLConnection c=open(r.url);
                    try(InputStream in=c.getInputStream(); OutputStream out=new FileOutputStream(f)) {
                        byte[] buf=new byte[65536];
                        long total=0;
                        int n;
                        while((n=in.read(buf))!=-1) {
                            total+=n;
                            if(total>r.bytes) throw new IOException();
                            out.write(buf,0,n);
                        }
                    } finally { c.disconnect(); }
                    if(!valid(f,r)) {
                        f.delete(); call.reject("Файл, версия или подпись не совпадают. Установка отменена."); return;
                    }
                }
                call.resolve();
            } catch(Exception e) {
                f.delete(); call.reject("Не удалось загрузить обновление. Проверьте сеть и свободное место.");
            }
        });
    }

    @PluginMethod public void install(PluginCall call) {
        worker.execute(()->{
            Release r=latest;
            File f=target();
            try {
                if(r==null || r.code!=call.getInt("code",-1) || !valid(f,r)) throw new IOException();
                getActivity().runOnUiThread(()->{
                    try {
                        boolean permission=Build.VERSION.SDK_INT>=26 && !getContext().getPackageManager().canRequestPackageInstalls();
                        Intent intent;
                        if(permission) {
                            intent=new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+getContext().getPackageName()));
                        } else {
                            Uri uri=FileProvider.getUriForFile(getContext(),getContext().getPackageName()+".fileprovider",f);
                            intent=new Intent(Intent.ACTION_VIEW).setDataAndType(uri,"application/vnd.android.package-archive")
                                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        }
                        getActivity().startActivity(intent);
                        JSObject result=new JSObject();
                        result.put("permission",permission);
                        call.resolve(result);
                    } catch(Exception e) { call.reject("Android не открыл установщик. Проверьте разрешение на установку приложений."); }
                });
            } catch(Exception e) { call.reject("Проверка APK не пройдена. Загрузите обновление заново."); }
        });
    }
    @Override protected void handleOnDestroy() { worker.shutdownNow(); }
}
