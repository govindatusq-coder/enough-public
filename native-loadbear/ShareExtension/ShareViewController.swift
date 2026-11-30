import UIKit
import UniformTypeIdentifiers
import UserNotifications
import Vision
import PDFKit
import ImageIO

// Give to Bear, from the iPhone share sheet (Messages, Mail, Safari, Photos, Files, WhatsApp…).
//
// 1. Read what was shared, on the phone: text and links as they are; photos through Apple's on-device text recognition (Vision);
//    PDFs through their own text (PDFKit). Nothing leaves the phone here.
// 2. Show what Bear will do, using Load Bear's own list recognition (bear-core.js in JavaScriptCore) against her lists as the app
//    last synced them: "Add 3 items to Woolies", "Save school notice", "Call the dentist". She can move a list's items to another
//    list or a new one, or fix the words, then Save. A question is shown only when two lists fit equally (the answer decides
//    where it goes); Bear's own limit of three questions per responsibility is kept by the app.
// 3. Save it into the shared App Group under a new capture id BEFORE closing (files first, payload.json last). The app saves it
//    to Load Bear by that id when it next opens (so a retry never adds it twice), then removes the phone's copy.
// 4. A notification ("Saved to Load Bear") opens the app on exactly what was saved. iOS doesn't let a share extension open its
//    app directly; the notification is the supported route.
final class ShareViewController: UIViewController, UITextViewDelegate {
    private let maxFiles = 5
    private let maxFileBytes = 10 * 1024 * 1024
    private let navy = UIColor(red: 0.063, green: 0.165, blue: 0.263, alpha: 1)
    private let coral = UIColor(red: 1.0, green: 0.318, blue: 0.278, alpha: 1)

    // What was shared
    private var texts: [String] = []
    private var files: [(name: String, mime: String, data: Data)] = []
    private var kind = "text"
    private var link: String?
    private var originalAt: Date?
    private var skipped = 0
    // What Bear will do with it
    private var preview: [String: Any] = [:]
    private var choices: [Int: SharedCapture.Choice] = [:]
    private var previewTimer: Timer?

    private let card = UIView()
    private let scroll = UIScrollView()
    private let stack = UIStackView()
    private let spinner = UIActivityIndicatorView(style: .medium)
    private let heading = UILabel()
    private let headline = UILabel()
    private let lines = UIStackView()
    private let question = UILabel()
    private let editToggle = UIButton(type: .system)
    private let textView = UITextView()
    private let status = UILabel()
    private let saveButton = UIButton(type: .system)
    private let cancelButton = UIButton(type: .system)

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(red: 0.063, green: 0.165, blue: 0.263, alpha: 0.35)
        card.backgroundColor = UIColor(red: 1.0, green: 0.969, blue: 0.91, alpha: 1.0)
        card.layer.cornerRadius = 26
        card.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(card)
        scroll.translatesAutoresizingMaskIntoConstraints = false
        card.addSubview(scroll)

        heading.text = "Give to Bear"
        heading.font = .systemFont(ofSize: 15, weight: .semibold)
        heading.textColor = navy.withAlphaComponent(0.7)
        headline.font = .systemFont(ofSize: 21, weight: .bold)
        headline.textColor = navy
        headline.numberOfLines = 0
        headline.text = "Reading it…"
        lines.axis = .vertical
        lines.spacing = 8
        question.font = .systemFont(ofSize: 15, weight: .semibold)
        question.textColor = coral
        question.numberOfLines = 0
        question.isHidden = true
        editToggle.setTitle("Edit what Bear read", for: .normal)
        editToggle.contentHorizontalAlignment = .leading
        editToggle.addTarget(self, action: #selector(toggleEdit), for: .touchUpInside)
        editToggle.isHidden = true
        textView.font = .systemFont(ofSize: 15)
        textView.textColor = navy
        textView.backgroundColor = UIColor.white.withAlphaComponent(0.7)
        textView.layer.cornerRadius = 12
        textView.isScrollEnabled = false
        textView.delegate = self
        textView.isHidden = true
        textView.accessibilityLabel = "What Bear read"
        status.font = .systemFont(ofSize: 14)
        status.textColor = navy.withAlphaComponent(0.75)
        status.numberOfLines = 0
        status.isHidden = true
        saveButton.setTitle("Save", for: .normal)
        saveButton.titleLabel?.font = .systemFont(ofSize: 17, weight: .bold)
        saveButton.backgroundColor = coral
        saveButton.setTitleColor(.white, for: .normal)
        saveButton.layer.cornerRadius = 22
        saveButton.heightAnchor.constraint(equalToConstant: 44).isActive = true
        saveButton.addTarget(self, action: #selector(save), for: .touchUpInside)
        saveButton.isEnabled = false
        saveButton.alpha = 0.5
        cancelButton.setTitle("Cancel", for: .normal)
        cancelButton.setTitleColor(navy, for: .normal)
        cancelButton.addTarget(self, action: #selector(cancel), for: .touchUpInside)
        spinner.startAnimating()

        stack.axis = .vertical
        stack.spacing = 12
        stack.translatesAutoresizingMaskIntoConstraints = false
        for v in [heading, spinner, headline, lines, question, editToggle, textView, status, saveButton, cancelButton] as [UIView] { stack.addArrangedSubview(v) }
        scroll.addSubview(stack)

        NSLayoutConstraint.activate([
            card.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 16),
            card.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -16),
            card.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            card.heightAnchor.constraint(lessThanOrEqualTo: view.heightAnchor, multiplier: 0.82),
            card.heightAnchor.constraint(greaterThanOrEqualToConstant: 220),
            scroll.topAnchor.constraint(equalTo: card.topAnchor),
            scroll.bottomAnchor.constraint(equalTo: card.bottomAnchor),
            scroll.leadingAnchor.constraint(equalTo: card.leadingAnchor),
            scroll.trailingAnchor.constraint(equalTo: card.trailingAnchor),
            stack.topAnchor.constraint(equalTo: scroll.contentLayoutGuide.topAnchor, constant: 22),
            stack.bottomAnchor.constraint(equalTo: scroll.contentLayoutGuide.bottomAnchor, constant: -18),
            stack.leadingAnchor.constraint(equalTo: scroll.frameLayoutGuide.leadingAnchor, constant: 20),
            stack.trailingAnchor.constraint(equalTo: scroll.frameLayoutGuide.trailingAnchor, constant: -20),
        ])
        let fit = card.heightAnchor.constraint(equalTo: stack.heightAnchor, constant: 40)
        fit.priority = .defaultHigh
        fit.isActive = true
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        Task { @MainActor in await self.load() }
    }

    // MARK: - Reading what was shared

    @MainActor
    private func load() async {
        let items = (extensionContext?.inputItems as? [NSExtensionItem]) ?? []
        var read: [String] = []
        for item in items {
            if let title = item.attributedContentText?.string.trimmingCharacters(in: .whitespacesAndNewlines), !title.isEmpty { addText(title) }
            for provider in item.attachments ?? [] {
                if provider.hasItemConformingToTypeIdentifier(UTType.image.identifier) {
                    if files.count >= maxFiles { skipped += 1; continue }
                    guard let raw = await loadData(provider, type: UTType.image.identifier), let image = UIImage(data: raw), let jpeg = ShareViewController.jpeg(image) else { skipped += 1; continue }
                    kind = "image"
                    files.append(("photo-\(files.count + 1).jpg", "image/jpeg", jpeg))
                    if originalAt == nil { originalAt = ShareViewController.photoDate(raw) }
                    if let words = await ShareViewController.recognise(image), !words.isEmpty { read.append(words) }
                } else if provider.hasItemConformingToTypeIdentifier(UTType.pdf.identifier) {
                    if files.count >= maxFiles { skipped += 1; continue }
                    guard let data = await loadData(provider, type: UTType.pdf.identifier), data.count <= maxFileBytes else { skipped += 1; continue }
                    kind = "pdf"
                    files.append(("document-\(files.count + 1).pdf", "application/pdf", data))
                    if let doc = PDFDocument(data: data) {
                        if originalAt == nil { originalAt = doc.documentAttributes?[PDFDocumentAttribute.creationDateAttribute] as? Date }
                        var words = ""
                        for i in 0..<min(doc.pageCount, 4) { words += (doc.page(at: i)?.string ?? "") + "\n" }
                        let trimmed = words.trimmingCharacters(in: .whitespacesAndNewlines)
                        if !trimmed.isEmpty { read.append(String(trimmed.prefix(6000))) }
                    }
                } else if provider.hasItemConformingToTypeIdentifier(UTType.url.identifier) {
                    if let url = await loadURL(provider), !url.isFileURL { link = url.absoluteString; if kind == "text" { kind = "url" }; addText(url.absoluteString) } else { skipped += 1 }
                } else if provider.hasItemConformingToTypeIdentifier(UTType.plainText.identifier) {
                    if let text = await loadText(provider) { addText(text) }
                } else {
                    skipped += 1
                }
            }
        }
        spinner.stopAnimating()
        spinner.isHidden = true
        // Shared words come first; what was read off a photo or PDF follows.
        let all = (texts + read).joined(separator: "\n").trimmingCharacters(in: .whitespacesAndNewlines)
        if all.isEmpty && files.isEmpty {
            headline.text = "Bear can't read that"
            status.text = "Try sharing text, a link, a photo or a PDF."
            status.isHidden = false
            saveButton.isHidden = true
            cancelButton.setTitle("Close", for: .normal)
            return
        }
        textView.text = all
        editToggle.isHidden = all.isEmpty
        runPreview()
        saveButton.isEnabled = true
        saveButton.alpha = 1
    }

    // Many apps repeat the link inside the text, or the title inside the text. Keep each idea once.
    private func addText(_ value: String) {
        let v = value.trimmingCharacters(in: .whitespacesAndNewlines)
        if v.isEmpty { return }
        if texts.contains(where: { $0.contains(v) }) { return }
        texts.removeAll(where: { v.contains($0) })
        texts.append(v)
    }

    // MARK: - What Bear will do

    private func todayString() -> String {
        let f = DateFormatter()
        f.calendar = Calendar(identifier: .gregorian)
        f.locale = Locale(identifier: "en_AU_POSIX")
        f.dateFormat = "yyyy-MM-dd"
        return f.string(from: Date())
    }

    private func runPreview() {
        let routing = BearSync.routing()
        let input: [String: Any] = [
            "text": textView.text ?? "", "lists": routing.lists, "recent": routing.recent ?? NSNull(),
            "today": todayString(), "now": BearGroup.isoNow(),
            "source": kind == "url" ? "url" : kind, "readText": !(textView.text ?? "").isEmpty,
        ]
        guard let data = try? JSONSerialization.data(withJSONObject: input), let json = String(data: data, encoding: .utf8),
              let p = BearCoreJS.shared.json("preview", [json]) else {
            // The rules couldn't run (should not happen): save it as it is for the app to read.
            preview = ["headline": "Save for Bear", "lines": [], "send": files.isEmpty ? "text" : "file"]
            render()
            return
        }
        preview = p
        choices = choices.filter { k, _ in ((p["lines"] as? [[String: Any]]) ?? []).contains { ($0["group"] as? Int) == k } }
        render()
    }

    private func render() {
        headline.text = preview["headline"] as? String ?? "Save for Bear"
        lines.arrangedSubviews.forEach { $0.removeFromSuperview() }
        let ls = (preview["lines"] as? [[String: Any]]) ?? []
        let allLists = BearSync.routing().lists.filter { ($0["preference"] as? Bool) != true }
        for line in ls.prefix(8) {
            let row = UIStackView()
            row.axis = .vertical
            row.spacing = 4
            let label = UILabel()
            label.numberOfLines = 0
            label.font = .systemFont(ofSize: 16)
            label.textColor = navy
            let kindOf = line["kind"] as? String ?? ""
            let group = line["group"] as? Int
            var text = line["text"] as? String ?? ""
            if let g = group, let c = choices[g] {
                let count = line["count"] as? Int ?? 0
                var name = c.title ?? ""
                if let id = c.listId, let l = allLists.first(where: { ($0["id"] as? String) == id }), let t = l["title"] as? String { name = t }
                text = c.listId != nil ? "Add \(count) item\(count == 1 ? "" : "s") to \(name)" : "Start \(name) with \(count) item\(count == 1 ? "" : "s")"
            }
            label.text = (kindOf == "task" ? "• " : "") + text
            row.addArrangedSubview(label)
            if let g = group, ["add", "create", "choose"].contains(kindOf) {
                let pick = UIButton(type: .system)
                pick.contentHorizontalAlignment = .leading
                pick.setTitle(kindOf == "choose" && choices[g] == nil ? "Choose a list ▾" : "Change list ▾", for: .normal)
                var options = (line["options"] as? [[String: Any]]) ?? []
                for l in allLists where !options.contains(where: { ($0["id"] as? String) == (l["id"] as? String) }) { options.append(l) }
                var actions: [UIAction] = options.compactMap { o in
                    guard let id = o["id"] as? String, let title = o["title"] as? String else { return nil }
                    return UIAction(title: title) { [weak self] _ in self?.choices[g] = SharedCapture.Choice(group: g, listId: id, title: nil); self?.render() }
                }
                actions.append(UIAction(title: "New list…", image: UIImage(systemName: "plus")) { [weak self] _ in self?.askNewList(group: g, suggested: line["title"] as? String ?? "") })
                pick.menu = UIMenu(title: "Put these in", children: actions)
                pick.showsMenuAsPrimaryAction = true
                row.addArrangedSubview(pick)
            }
            lines.addArrangedSubview(row)
        }
        if ls.count > 8 {
            let more = UILabel()
            more.text = "and \(ls.count - 8) more"
            more.font = .systemFont(ofSize: 14)
            more.textColor = navy.withAlphaComponent(0.6)
            lines.addArrangedSubview(more)
        }
        let q = preview["question"] as? String
        let answered = ls.contains { ($0["kind"] as? String) == "choose" && choices[($0["group"] as? Int) ?? -1] != nil }
        question.text = q
        question.isHidden = q == nil || answered
        if skipped > 0 { status.text = "Some of what you shared couldn't be read, so it was left out."; status.isHidden = false }
    }

    private func askNewList(group: Int, suggested: String) {
        let alert = UIAlertController(title: "New list", message: "What should it be called?", preferredStyle: .alert)
        alert.addTextField { $0.text = suggested; $0.autocapitalizationType = .sentences }
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel))
        alert.addAction(UIAlertAction(title: "Use it", style: .default) { [weak self] _ in
            let name = (alert.textFields?.first?.text ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            if !name.isEmpty { self?.choices[group] = SharedCapture.Choice(group: group, listId: nil, title: String(name.prefix(40))); self?.render() }
        })
        present(alert, animated: true)
    }

    @objc private func toggleEdit() {
        textView.isHidden.toggle()
        editToggle.setTitle(textView.isHidden ? "Edit what Bear read" : "Done editing", for: .normal)
        if !textView.isHidden { textView.becomeFirstResponder() } else { textView.resignFirstResponder() }
    }

    func textViewDidChange(_ textView: UITextView) {
        previewTimer?.invalidate()
        previewTimer = Timer.scheduledTimer(withTimeInterval: 0.4, repeats: false) { [weak self] _ in self?.runPreview() }
    }

    // MARK: - Saving (before the sheet closes)

    @objc private func save() {
        saveButton.isEnabled = false
        let id = UUID().uuidString
        let send = (preview["send"] as? String) ?? (files.isEmpty ? "text" : "file")
        let text = (textView.text ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let capture = SharedCapture(
            id: id, createdAt: BearGroup.isoNow(), text: text,
            files: send == "file" ? files.map { SharedCapture.File(name: $0.name, mime: $0.mime) } : [],
            // iOS doesn't tell a share extension which app the share came from, so the app is left unknown rather than guessed.
            source: SharedCapture.Source(app: nil, url: link, sharedAt: BearGroup.isoNow(), originalAt: originalAt.map { BearGroup.iso($0) }, kind: kind),
            choices: choices.values.sorted { $0.group < $1.group }, send: send,
            headline: headline.text ?? "Saved")
        do {
            let keep: [(name: String, data: Data)] = send == "file" ? files.map { (name: $0.name, data: $0.data) } : []
            try SharedInbox.save(capture, files: keep)
        } catch {
            headline.text = "Bear couldn't save that"
            status.text = "Open Load Bear once, then try sharing again."
            status.isHidden = false
            saveButton.isEnabled = true
            return
        }
        notify(capture)
        headline.text = "Saved"
        lines.arrangedSubviews.forEach { $0.removeFromSuperview() }
        editToggle.isHidden = true
        textView.isHidden = true
        question.isHidden = true
        saveButton.isHidden = true
        cancelButton.isHidden = true
        // Honest about where it is: on the phone now, in Load Bear once the app opens (and is online).
        status.text = send == "file"
            ? "It's safe on your phone. Bear reads it when you open Load Bear. Tap the notification to open it."
            : "\(capture.headline). It's safe on your phone and goes into Load Bear when the app opens. Tap the notification to see it."
        status.isHidden = false
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.6) { self.extensionContext?.completeRequest(returningItems: nil) }
    }

    @objc private func cancel() {
        extensionContext?.completeRequest(returningItems: nil)
    }

    // Tapping it opens Load Bear on exactly what was saved (the app looks the capture id up once it has saved it).
    private func notify(_ capture: SharedCapture) {
        let content = UNMutableNotificationContent()
        content.title = "Saved to Load Bear"
        content.body = capture.send == "file" ? "Tap to open Load Bear and let Bear read it." : "\(capture.headline). Tap to see it."
        content.userInfo = ["path": "/bear/opening?capture=\(capture.id)", "kind": "share"]
        content.threadIdentifier = "share"
        content.interruptionLevel = .active
        let request = UNNotificationRequest(identifier: "share-\(capture.id)", content: content,
                                            trigger: UNTimeIntervalNotificationTrigger(timeInterval: 0.5, repeats: false))
        UNUserNotificationCenter.current().add(request, withCompletionHandler: nil)
    }

    // MARK: - Loading and reading

    private func loadData(_ provider: NSItemProvider, type: String) async -> Data? {
        await withCheckedContinuation { (cont: CheckedContinuation<Data?, Never>) in
            provider.loadItem(forTypeIdentifier: type, options: nil) { item, _ in
                if let url = item as? URL { cont.resume(returning: try? Data(contentsOf: url)) }
                else if let data = item as? Data { cont.resume(returning: data) }
                else if let img = item as? UIImage { cont.resume(returning: img.pngData()) }
                else { cont.resume(returning: nil) }
            }
        }
    }

    private func loadURL(_ provider: NSItemProvider) async -> URL? {
        await withCheckedContinuation { (cont: CheckedContinuation<URL?, Never>) in
            provider.loadItem(forTypeIdentifier: UTType.url.identifier, options: nil) { item, _ in
                if let url = item as? URL { cont.resume(returning: url) }
                else if let s = item as? String { cont.resume(returning: URL(string: s)) }
                else { cont.resume(returning: nil) }
            }
        }
    }

    private func loadText(_ provider: NSItemProvider) async -> String? {
        await withCheckedContinuation { (cont: CheckedContinuation<String?, Never>) in
            provider.loadItem(forTypeIdentifier: UTType.plainText.identifier, options: nil) { item, _ in
                if let s = item as? String { cont.resume(returning: s) }
                else if let a = item as? NSAttributedString { cont.resume(returning: a.string) }
                else if let d = item as? Data { cont.resume(returning: String(data: d, encoding: .utf8)) }
                else { cont.resume(returning: nil) }
            }
        }
    }

    /// Apple's on-device text recognition (no network). Lines top to bottom.
    private static func recognise(_ image: UIImage) async -> String? {
        guard let cg = image.cgImage else { return nil }
        return await withCheckedContinuation { (cont: CheckedContinuation<String?, Never>) in
            DispatchQueue.global(qos: .userInitiated).async {
                let request = VNRecognizeTextRequest()
                request.recognitionLevel = .accurate
                request.usesLanguageCorrection = true
                do {
                    try VNImageRequestHandler(cgImage: cg, options: [:]).perform([request])
                    let lines = (request.results ?? []).compactMap { $0.topCandidates(1).first?.string }
                    cont.resume(returning: lines.joined(separator: "\n"))
                } catch { cont.resume(returning: nil) }
            }
        }
    }

    /// When a photo was actually taken (its EXIF date, in the phone's time zone), if it says.
    private static func photoDate(_ data: Data) -> Date? {
        guard let src = CGImageSourceCreateWithData(data as CFData, nil),
              let props = CGImageSourceCopyPropertiesAtIndex(src, 0, nil) as? [CFString: Any],
              let exif = props[kCGImagePropertyExifDictionary] as? [CFString: Any],
              let s = exif[kCGImagePropertyExifDateTimeOriginal] as? String else { return nil }
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "yyyy:MM:dd HH:mm:ss"
        return f.date(from: s)
    }

    // Shrink to at most 2000 px on the long side and save as JPEG, so uploads are small and HEIC is converted.
    private nonisolated static func jpeg(_ image: UIImage) -> Data? {
        let maxImageSide: CGFloat = 2000
        let longest = max(image.size.width, image.size.height)
        var target = image
        if longest > maxImageSide {
            let scale = maxImageSide / longest
            let size = CGSize(width: image.size.width * scale, height: image.size.height * scale)
            let format = UIGraphicsImageRendererFormat.default()
            format.scale = 1
            target = UIGraphicsImageRenderer(size: size, format: format).image { _ in image.draw(in: CGRect(origin: .zero, size: size)) }
        }
        var quality: CGFloat = 0.85
        var data = target.jpegData(compressionQuality: quality)
        while let d = data, d.count > 8 * 1024 * 1024, quality > 0.4 {
            quality -= 0.15
            data = target.jpegData(compressionQuality: quality)
        }
        return data
    }
}
