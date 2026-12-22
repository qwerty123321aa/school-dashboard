package io.github.qwerty123321aa.schooldashboard;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;
import org.json.JSONException;

public class ScheduleWidget extends AppWidgetProvider {
    private static PendingIntent refreshIntent(Context ctx) {
        return PendingIntent.getBroadcast(ctx, 7, new Intent(ctx, ScheduleWidget.class)
            .setAction("school.widget.REFRESH"), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }
    @Override public void onReceive(Context ctx, Intent intent) {
        super.onReceive(ctx,intent);
        if ("school.widget.REFRESH".equals(intent.getAction())) refresh(ctx);
    }
    @Override public void onUpdate(Context ctx, AppWidgetManager manager, int[] ids) { refresh(ctx); }
    @Override public void onDisabled(Context ctx) {
        ctx.getSystemService(AlarmManager.class).cancel(refreshIntent(ctx));
    }
    static void refresh(Context ctx) {
        AppWidgetManager manager = AppWidgetManager.getInstance(ctx);
        int[] ids = manager.getAppWidgetIds(new ComponentName(ctx, ScheduleWidget.class));
        if (ids.length == 0) return;
        RemoteViews view = new RemoteViews(ctx.getPackageName(), R.layout.school_widget);
        long now = System.currentTimeMillis(), boundary = 0;
        String title = "Уроков впереди нет", detail = "", task = "";
        try {
            JSONObject data = new JSONObject(ctx.getSharedPreferences("widget",0).getString("snapshot","{}"));
            task = data.optString("task");
            JSONArray lessons = data.optJSONArray("lessons");
            for (int i=0; lessons != null && i<lessons.length(); i++) {
                JSONObject l = lessons.getJSONObject(i);
                if (l.getLong("end") <= now) continue;
                boolean active = l.getLong("start") <= now;
                title = l.getString("name");
                detail = (active ? "Сейчас" : "Далее · " + l.optString("date") + " · " + l.getString("time"));
                if (!l.optString("room").isEmpty()) detail += " · каб. " + l.getString("room");
                if (active && i + 1 < lessons.length()) {
                    JSONObject next = lessons.getJSONObject(i+1);
                    if (next.getString("date").equals(l.getString("date")) && !next.optString("room").isEmpty())
                        detail += " · далее каб. " + next.getString("room");
                }
                boundary = l.getLong(active ? "end" : "start");
                break;
            }
        } catch (JSONException ignored) { title = "Откройте расписание"; }
        view.setTextViewText(R.id.widget_title,title);
        view.setTextViewText(R.id.widget_detail,detail);
        view.setTextViewText(R.id.widget_task,task.isEmpty() ? "" : "□  " + task);
        view.setOnClickPendingIntent(R.id.widget_root, PendingIntent.getActivity(ctx, 0,
            new Intent(ctx,MainActivity.class),PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        manager.updateAppWidget(ids,view);
        AlarmManager alarms = ctx.getSystemService(AlarmManager.class);
        if (boundary > now) alarms.set(AlarmManager.RTC,boundary,refreshIntent(ctx));
        else alarms.cancel(refreshIntent(ctx));
    }
}
