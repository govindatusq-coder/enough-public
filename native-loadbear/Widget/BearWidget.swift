import WidgetKit
import SwiftUI
import Security

// Load Bear's home-screen and lock-screen widget. It shows what the app last saved for it (in a keychain item the two share,
// written whenever the app syncs with Load Bear), so it is as fresh as the last time the app was open.
// "Today" is worked out here on the phone, so it's right after midnight too. The lock-screen sizes show a count only:
// nothing she's carrying is readable on a locked phone.

struct BearItem: Decodable, Hashable {
    let id: String
    let title: String
    let dueAt: String?
}

struct BearDigest: Decodable {
    let count: Int
    let items: [BearItem]
}

enum DigestStore {
    /// The app saves it in a keychain item the two share; read from whichever of the widget's keychain groups holds it.
    static func load() -> BearDigest? {
        let query: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "au.loadbear.widget",
                                    kSecAttrAccount as String: "today", kSecReturnData as String: true]
        var found: AnyObject?
        guard SecItemCopyMatching(query as CFDictionary, &found) == errSecSuccess, let data = found as? Data else { return nil }
        return try? JSONDecoder().decode(BearDigest.self, from: data)
    }
}

struct BearEntry: TimelineEntry {
    let date: Date
    let digest: BearDigest?

    private static func day(_ d: Date) -> String {
        let f = DateFormatter()
        f.calendar = Calendar(identifier: .gregorian)
        f.locale = Locale(identifier: "en_AU_POSIX")
        f.timeZone = TimeZone.current
        f.dateFormat = "yyyy-MM-dd"
        return f.string(from: d)
    }
    var today: String { BearEntry.day(date) }
    var tomorrow: String { BearEntry.day(date.addingTimeInterval(86400)) }
    /// Due today (or already past): never called "overdue", no guilt.
    var forToday: [BearItem] { (digest?.items ?? []).filter { ($0.dueAt ?? "9999") <= today } }
    var count: Int { digest?.count ?? 0 }

    var headline: String {
        guard digest != nil else { return "Load Bear" }
        if count == 0 { return "All clear" }
        let n = forToday.count
        return n > 0 ? "\(n) for today" : "Nothing due today"
    }
    var line: String {
        guard digest != nil else { return "Open the app to see your day here." }
        if count == 0 { return "Bear’s got the rest." }
        return forToday.isEmpty ? "\(count) on your lists, when you’re ready." : "One at a time."
    }
    func when(_ item: BearItem) -> String? {
        guard let d = item.dueAt else { return nil }
        if d <= today { return "Today" }
        if d == tomorrow { return "Tomorrow" }
        let inF = DateFormatter(); inF.locale = Locale(identifier: "en_AU_POSIX"); inF.dateFormat = "yyyy-MM-dd"
        guard let date = inF.date(from: d) else { return nil }
        let out = DateFormatter(); out.locale = Locale(identifier: "en_AU"); out.dateFormat = "EEE d MMM"
        return out.string(from: date)
    }
}

struct BearProvider: TimelineProvider {
    func placeholder(in context: Context) -> BearEntry {
        BearEntry(date: Date(), digest: BearDigest(count: 2, items: [BearItem(id: "a", title: "Change the sheets", dueAt: nil), BearItem(id: "b", title: "Call the dentist", dueAt: nil)]))
    }
    func getSnapshot(in context: Context, completion: @escaping (BearEntry) -> Void) {
        completion(context.isPreview && DigestStore.load() == nil ? placeholder(in: context) : BearEntry(date: Date(), digest: DigestStore.load()))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<BearEntry>) -> Void) {
        let now = Date()
        let digest = DigestStore.load()
        // Again at midnight, so "today" moves on by itself; the app refreshes it whenever it syncs.
        let midnight = Calendar.current.startOfDay(for: now.addingTimeInterval(86400))
        completion(Timeline(entries: [BearEntry(date: now, digest: digest), BearEntry(date: midnight, digest: digest)], policy: .after(midnight.addingTimeInterval(60))))
    }
}

extension Color {
    static let bearCream = Color(red: 1.0, green: 0.969, blue: 0.91)      // #FFF7E8
    static let bearNavy = Color(red: 0.063, green: 0.165, blue: 0.263)    // #102A43
    static let bearCoral = Color(red: 1.0, green: 0.318, blue: 0.278)     // #FF5147
    static let bearSoft = Color(red: 0.063, green: 0.165, blue: 0.263).opacity(0.62)
}

func openURL(_ path: String) -> URL {
    var c = URLComponents()
    c.scheme = "loadbear"; c.host = "open"; c.queryItems = [URLQueryItem(name: "path", value: path)]
    return c.url ?? URL(string: "loadbear://open")!
}

struct BearFace: View {
    var size: CGFloat
    var body: some View {
        if let img = UIImage(named: "bear-widget") {
            Image(uiImage: img).resizable().scaledToFit().frame(width: size, height: size)
        } else {
            Text("🐻").font(.system(size: size * 0.7))
        }
    }
}

struct SmallView: View {
    let entry: BearEntry
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(alignment: .top) {
                Text(entry.headline).font(.system(size: 19, weight: .heavy, design: .rounded)).foregroundColor(.bearNavy).lineLimit(2).minimumScaleFactor(0.8)
                Spacer(minLength: 2)
                BearFace(size: 38)
            }
            Spacer(minLength: 0)
            let shown = Array((entry.forToday.isEmpty ? (entry.digest?.items ?? []) : entry.forToday).prefix(2))
            if shown.isEmpty {
                Text(entry.line).font(.system(size: 13, weight: .medium)).foregroundColor(.bearSoft).lineLimit(3)
            } else {
                ForEach(shown, id: \.self) { item in
                    HStack(spacing: 5) {
                        Circle().fill(Color.bearCoral).frame(width: 6, height: 6)
                        Text(item.title).font(.system(size: 13, weight: .semibold)).foregroundColor(.bearNavy).lineLimit(1)
                    }
                }
            }
        }
        .padding(2)
        .widgetURL(openURL("/bear/home"))
    }
}

struct MediumView: View {
    let entry: BearEntry
    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            VStack(alignment: .leading, spacing: 4) {
                BearFace(size: 52)
                Spacer(minLength: 0)
                Text(entry.headline).font(.system(size: 18, weight: .heavy, design: .rounded)).foregroundColor(.bearNavy).lineLimit(2).minimumScaleFactor(0.8)
                Text(entry.line).font(.system(size: 12, weight: .medium)).foregroundColor(.bearSoft).lineLimit(2)
            }
            .frame(width: 118, alignment: .leading)
            VStack(alignment: .leading, spacing: 7) {
                let items = Array((entry.digest?.items ?? []).prefix(4))
                if items.isEmpty {
                    Spacer()
                    Text(entry.digest == nil ? "Your next jobs will show here." : "Nothing on your lists. Enjoy it.").font(.system(size: 13, weight: .medium)).foregroundColor(.bearSoft)
                    Spacer()
                } else {
                    ForEach(items, id: \.self) { item in
                        Link(destination: openURL("/bear/brain/\(item.id)")) {
                            HStack(spacing: 6) {
                                Circle().fill((item.dueAt ?? "9999") <= entry.today ? Color.bearCoral : Color.bearSoft.opacity(0.5)).frame(width: 7, height: 7)
                                Text(item.title).font(.system(size: 13, weight: .semibold)).foregroundColor(.bearNavy).lineLimit(1)
                                Spacer(minLength: 4)
                                if let w = entry.when(item) { Text(w).font(.system(size: 11, weight: .medium)).foregroundColor(.bearSoft) }
                            }
                        }
                    }
                    Spacer(minLength: 0)
                }
            }
        }
        .padding(2)
        .widgetURL(openURL("/bear/home"))
    }
}

struct LockCircleView: View {
    let entry: BearEntry
    var body: some View {
        ZStack {
            AccessoryWidgetBackground()
            VStack(spacing: 0) {
                Text(entry.digest == nil ? "🐻" : "\(entry.forToday.count)").font(.system(size: 20, weight: .heavy, design: .rounded))
                Text("today").font(.system(size: 9, weight: .semibold))
            }
        }
        .widgetURL(openURL("/bear/home"))
    }
}

struct LockRectView: View {
    let entry: BearEntry
    var body: some View {
        VStack(alignment: .leading, spacing: 1) {
            Text("Load Bear").font(.system(size: 12, weight: .semibold)).opacity(0.75)
            Text(entry.headline).font(.system(size: 16, weight: .heavy, design: .rounded))
            Text(entry.count == 0 || entry.digest == nil ? entry.line : "\(entry.count) on your lists").font(.system(size: 12)).lineLimit(1)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .widgetURL(openURL("/bear/home"))
    }
}

struct BearWidgetView: View {
    @Environment(\.widgetFamily) var family
    let entry: BearEntry
    var body: some View {
        switch family {
        case .accessoryCircular: LockCircleView(entry: entry).bearBackground(clear: true)
        case .accessoryRectangular: LockRectView(entry: entry).bearBackground(clear: true)
        case .accessoryInline: Text(entry.digest == nil ? "Load Bear" : "\(entry.headline) · Load Bear").bearBackground(clear: true)
        case .systemMedium: MediumView(entry: entry).bearBackground(clear: false)
        default: SmallView(entry: entry).bearBackground(clear: false)
        }
    }
}

extension View {
    /// iOS 17 and later draw the widget's background themselves (and ask for it this way); earlier ones take a plain background.
    @ViewBuilder func bearBackground(clear: Bool) -> some View {
        if #available(iOSApplicationExtension 17.0, *) {
            self.containerBackground(for: .widget) { clear ? Color.clear : Color.bearCream }
        } else {
            self.padding(clear ? 0 : 12).background(clear ? Color.clear : Color.bearCream)
        }
    }
}

@main
struct BearWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "BearToday", provider: BearProvider()) { entry in
            BearWidgetView(entry: entry)
        }
        .configurationDisplayName("Load Bear")
        .description("What’s on today, at a glance. The lock screen shows a count only.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular, .accessoryInline])
    }
}
