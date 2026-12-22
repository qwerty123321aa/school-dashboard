import WidgetKit
import SwiftUI

private struct Lesson: Decodable {
    let name, room, time, date: String
    let start, end: Double
}
private struct Snapshot: Decodable { let lessons: [Lesson]; let task: String }
private struct Entry: TimelineEntry { let date: Date; let title, detail, task: String }
private struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> Entry {
        Entry(date: Date(), title: "Расписание", detail: "Учебный день", task: "")
    }
    func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) {
        completion(entries().first ?? placeholder(in: context))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
        let timeline = entries()
        completion(Timeline(entries: timeline, policy: timeline.count > 1 ? .atEnd : .never))
    }
    private func entries() -> [Entry] {
        let now = Date()
        let json = UserDefaults(suiteName: "group.io.github.qwerty123321aa.schooldashboard")?.string(forKey: "agenda") ?? ""
        let data = try? JSONDecoder().decode(Snapshot.self, from: Data(json.utf8))
        let lessons = data?.lessons ?? []
        let dates = lessons.flatMap { [$0.start, $0.end] }.map { Date(timeIntervalSince1970: $0/1000) }.filter { $0 > now }
        return ([now] + Array(Set(dates)).sorted().prefix(32)).map { date in
            let ms = date.timeIntervalSince1970 * 1000
            let lesson = lessons.first { $0.end > ms }
            var detail = lesson.map { ($0.start <= ms ? "Сейчас" : "Далее · " + $0.date + " · " + $0.time) + ($0.room.isEmpty ? "" : " · каб. " + $0.room) }
            if let current = lesson, current.start <= ms,
               let next = lessons.first(where: { $0.start >= current.end && $0.date == current.date }), !next.room.isEmpty {
                detail = (detail ?? "") + " · далее каб. " + next.room
            }
            return Entry(date: date, title: lesson?.name ?? "Уроков впереди нет", detail: detail ?? "Учебный день", task: data?.task ?? "")
        }
    }
}
private struct Content: View {
    let entry: Entry
    var body: some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(entry.detail).font(.caption)
            Text(entry.title).font(.headline).lineLimit(2)
            if !entry.task.isEmpty { Text("□  " + entry.task).font(.caption).lineLimit(2) }
        }.frame(maxWidth: .infinity, alignment: .leading)
    }
}
@main struct StudyWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "StudyWidget", provider: Provider()) { entry in
            if #available(iOS 17, *) {
                Content(entry: entry).containerBackground(.fill.tertiary, for: .widget)
            } else { Content(entry: entry).padding() }
        }.configurationDisplayName("Учебный день").description("Урок, кабинет и ближайшее задание.")
         .supportedFamilies([.systemSmall, .systemMedium])
    }
}
