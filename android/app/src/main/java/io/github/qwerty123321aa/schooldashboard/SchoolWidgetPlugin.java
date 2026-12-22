package io.github.qwerty123321aa.schooldashboard;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "SchoolWidget")
public class SchoolWidgetPlugin extends Plugin {
    @PluginMethod public void write(PluginCall call) {
        getContext().getSharedPreferences("widget", 0).edit()
            .putString("snapshot", call.getString("json", "{}")).apply();
        ScheduleWidget.refresh(getContext());
        call.resolve();
    }
}
